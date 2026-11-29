// Checks the initial-route budgets of Specification §7 against the production build:
// JS ≤ 120 KB gzip, CSS ≤ 30 KB gzip for the landing page (everything it loads eagerly).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUILD = new URL('../build/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const BUDGET = { js: 120 * 1024, css: 30 * 1024 };

if (!existsSync(join(BUILD, 'index.html'))) {
	console.error('build/index.html not found; run `npm run build` first');
	process.exit(2);
}
const html = readFileSync(join(BUILD, 'index.html'), 'utf8');
const base = process.env.BASE_PATH ?? '';
const strip = (u) => u.replace(base, '').replace(/^\//, '');

const js = new Set([...html.matchAll(/(?:href=|import\()\s*["']([^"']+\.js)["']/g)].map((m) => strip(m[1])));
const css = new Set([...html.matchAll(/href="([^"]+\.css)"/g)].map((m) => strip(m[1])));

// Follow static imports of the eagerly loaded modules (Vite emits them as `from"./x.js"`).
const queue = [...js];
while (queue.length) {
	const f = queue.pop();
	const p = join(BUILD, f);
	if (!existsSync(p)) continue;
	const src = readFileSync(p, 'utf8');
	for (const m of src.matchAll(/(?:from|import)\s*["'](\.{1,2}\/[^"']+\.js)["']/g)) {
		const rel = new URL(m[1], `file:///${f}`).pathname.slice(1);
		if (!js.has(rel)) {
			js.add(rel);
			queue.push(rel);
		}
	}
}

const gz = (files) =>
	[...files].reduce(
		(sum, f) => (existsSync(join(BUILD, f)) ? sum + gzipSync(readFileSync(join(BUILD, f))).length : sum),
		0
	);
const jsSize = gz(js);
const cssSize = gz(css);
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
console.log(`initial JS:  ${kb(jsSize)} gzip (${js.size} files, budget ${kb(BUDGET.js)})`);
console.log(`initial CSS: ${kb(cssSize)} gzip (${css.size} files, budget ${kb(BUDGET.css)})`);
const over = jsSize > BUDGET.js || cssSize > BUDGET.css;
if (over) console.error('Budget exceeded (Specification §7).');
process.exit(over ? 1 : 0);
