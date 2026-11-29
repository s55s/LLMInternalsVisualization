// Runs a node_modules tool from a working directory with an upper-case drive letter on Windows.
//
// When the working directory is "c:\..." (as VS Code and some shells report it) while Node resolves
// modules as "C:\...", Vite/SvelteKit and Vitest compute mismatching module ids: the build then loses its
// stylesheet links and chunk imports, and Vitest finds no tests. Normalizing the cwd avoids both.
//
// Usage: node scripts/run.mjs <vite|vitest|svelte-kit|svelte-check> [args...]
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const upper = (p) => p.replace(/^([a-z]):/, (_, d) => `${d.toUpperCase()}:`);
const root = upper(fileURLToPath(new URL('..', import.meta.url)));
const BINS = {
	vite: 'vite/bin/vite.js',
	vitest: 'vitest/vitest.mjs',
	'svelte-kit': '@sveltejs/kit/svelte-kit.js',
	'svelte-check': 'svelte-check/bin/svelte-check'
};
const [tool, ...args] = process.argv.slice(2);
if (!BINS[tool]) {
	console.error(`unknown tool ${tool}`);
	process.exit(2);
}
const bin = upper(fileURLToPath(new URL(`../node_modules/${BINS[tool]}`, import.meta.url)));
const r = spawnSync(process.execPath, [bin, ...args], { cwd: root, stdio: 'inherit', env: process.env });
process.exit(r.status ?? 1);
