/**
 * Build-time KaTeX (Specification §7): scans content for $…$ (TS/Svelte strings) and tex="…" (Svelte)
 * and exposes `virtual:math` = { [tex]: html }. No KaTeX JavaScript ships to the browser.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import katex from 'katex';
import type { Plugin } from 'vite';

const VIRTUAL = 'virtual:math';
const RESOLVED = '\0' + VIRTUAL;

function walk(dir: string, out: string[] = []): string[] {
	for (const name of readdirSync(dir)) {
		const p = join(dir, name);
		if (statSync(p).isDirectory()) walk(p, out);
		else if (/\.(ts|svelte)$/.test(name) && !name.endsWith('.d.ts')) out.push(p);
	}
	return out;
}

/** Returns tex strings as their runtime values: in .ts sources a doubled backslash is one backslash. */
export function collectTex(src: string, isTs = true): string[] {
	const found = new Set<string>();
	for (const m of src.matchAll(/\$([^$\n`]{1,300}?)\$/g)) {
		const raw = m[1].trim();
		const tex = isTs ? raw.replace(/\\\\/g, '\\') : raw;
		// Skip template-literal interpolations like ${x} and plain prices.
		if (tex && !tex.startsWith('{') && !/^\d+([.,]\d+)?$/.test(tex)) found.add(tex);
	}
	for (const m of src.matchAll(/tex=["']([^"']+)["']/g)) found.add(m[1].trim());
	return [...found];
}

export function renderAll(texs: Iterable<string>): Record<string, string> {
	const out: Record<string, string> = {};
	for (const tex of texs) {
		try {
			out[tex] = katex.renderToString(tex, { throwOnError: false, output: 'html' });
		} catch {
			out[tex] = tex;
		}
	}
	return out;
}

export function katexPlugin(srcDir: string): Plugin {
	return {
		name: 'llmvis-katex',
		resolveId(id) {
			return id === VIRTUAL ? RESOLVED : null;
		},
		load(id) {
			if (id !== RESOLVED) return null;
			const texs = new Set<string>();
			for (const f of walk(srcDir)) {
				if (f.includes('vite-plugins')) continue;
				for (const t of collectTex(readFileSync(f, 'utf8'), f.endsWith('.ts'))) texs.add(t);
			}
			return `export default ${JSON.stringify(renderAll(texs))};`;
		},
		handleHotUpdate({ file, server }) {
			if (/\.(ts|svelte)$/.test(file)) {
				const mod = server.moduleGraph.getModuleById(RESOLVED);
				if (mod) server.moduleGraph.invalidateModule(mod);
			}
		}
	};
}
