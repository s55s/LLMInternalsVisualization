/**
 * Color-vision-deficiency check (Specification §10.2): every categorical pair that is used together must stay
 * distinguishable (CIEDE2000 ΔE ≥ 15) for normal vision and simulated protanopia, deuteranopia and tritanopia
 * (Machado et al. 2009, severity 1.0), in both themes.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../../src/lib/styles/tokens.css', import.meta.url), 'utf8');

function block(selector: RegExp): Record<string, string> {
	const m = css.match(selector);
	if (!m) throw new Error('block not found');
	const out: Record<string, string> = {};
	for (const d of m[1].matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)) out[d[1]] = d[2];
	return out;
}
const light = block(/^:root \{([\s\S]*?)\n\}/m);
const dark = { ...light, ...block(/:root\[data-theme='dark'\] \{([\s\S]*?)\n\}/) };

const MACHADO: Record<string, number[][]> = {
	protan: [
		[0.152286, 1.052583, -0.204868],
		[0.114503, 0.786281, 0.099216],
		[-0.003882, -0.048116, 1.051998]
	],
	deutan: [
		[0.367322, 0.860646, -0.227968],
		[0.280085, 0.672501, 0.047413],
		[-0.01182, 0.04294, 0.968881]
	],
	tritan: [
		[1.255528, -0.076749, -0.178779],
		[-0.078411, 0.930809, 0.147602],
		[0.004733, 0.691367, 0.3039]
	]
};

const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function hexLin(h: string): number[] {
	return [1, 3, 5].map((i) => toLin(parseInt(h.slice(i, i + 2), 16) / 255));
}
function simulate(rgb: number[], kind: string): number[] {
	if (kind === 'normal') return rgb;
	const m = MACHADO[kind];
	return m.map((row) => Math.min(1, Math.max(0, row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2])));
}
function lab(rgb: number[]): number[] {
	const [r, g, b] = rgb;
	const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
	const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
	const Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
	const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
	return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
function de2000([L1, a1, b1]: number[], [L2, a2, b2]: number[]): number {
	const rad = Math.PI / 180;
	const C1 = Math.hypot(a1, b1);
	const C2 = Math.hypot(a2, b2);
	const Cb = (C1 + C2) / 2;
	const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
	const a1p = (1 + G) * a1;
	const a2p = (1 + G) * a2;
	const C1p = Math.hypot(a1p, b1);
	const C2p = Math.hypot(a2p, b2);
	const h = (a: number, b: number) => (Math.atan2(b, a) / rad + 360) % 360;
	const h1 = h(a1p, b1);
	const h2 = h(a2p, b2);
	const dL = L2 - L1;
	const dC = C2p - C1p;
	let dh = h2 - h1;
	if (C1p * C2p === 0) dh = 0;
	else if (dh > 180) dh -= 360;
	else if (dh < -180) dh += 360;
	const dH = 2 * Math.sqrt(C1p * C2p) * Math.sin((dh / 2) * rad);
	const Lb = (L1 + L2) / 2;
	const Cbp = (C1p + C2p) / 2;
	let hb = (h1 + h2) / 2;
	if (C1p * C2p !== 0 && Math.abs(h1 - h2) > 180) hb += h1 + h2 < 360 ? 180 : -180;
	const T =
		1 -
		0.17 * Math.cos((hb - 30) * rad) +
		0.24 * Math.cos(2 * hb * rad) +
		0.32 * Math.cos((3 * hb + 6) * rad) -
		0.2 * Math.cos((4 * hb - 63) * rad);
	const SL = 1 + (0.015 * (Lb - 50) ** 2) / Math.sqrt(20 + (Lb - 50) ** 2);
	const SC = 1 + 0.045 * Cbp;
	const SH = 1 + 0.015 * Cbp * T;
	const RT =
		-2 *
		Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7)) *
		Math.sin(60 * Math.exp(-(((hb - 275) / 25) ** 2)) * rad);
	return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
}

/** Color groups that appear together in one visualization. */
const GROUPS: Record<string, string[]> = {
	'accept / reject': ['c-blue', 'c-vermillion'],
	'draft / target, CPU / GPU': ['c-orange', 'c-blue'],
	'query / key / value': ['c-orange', 'c-blue', 'c-green'],
	'weight formats': ['c-gray', 'c-blue', 'c-green'],
	'batching techniques': ['c-vermillion', 'c-orange', 'c-purple', 'c-blue'],
	'speculative categories': ['c-blue', 'c-purple', 'c-orange'],
	'hybrid aside': ['c-orange', 'c-purple', 'c-green'],
	'reference models': ['c-orange', 'c-gray', 'c-vermillion'],
	provenance: ['c-green', 'c-purple']
};
const MIN_DE = 15;

describe.each([
	['light', light],
	['dark', dark]
])('%s theme', (_name, pal) => {
	for (const [group, keys] of Object.entries(GROUPS)) {
		it(`${group} stays distinguishable under CVD simulation`, () => {
			for (const kind of ['normal', 'protan', 'deutan', 'tritan']) {
				for (let i = 0; i < keys.length; i++) {
					for (let j = i + 1; j < keys.length; j++) {
						const a = lab(simulate(hexLin(pal[keys[i]]), kind));
						const b = lab(simulate(hexLin(pal[keys[j]]), kind));
						const d = de2000(a, b);
						expect(d, `${keys[i]} vs ${keys[j]} (${kind}) ΔE=${d.toFixed(1)}`).toBeGreaterThanOrEqual(MIN_DE);
					}
				}
			}
		});
	}
});
