import { sveltekit } from '@sveltejs/kit/vite';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { katexPlugin } from './vite-plugins/katex';

export default defineConfig({
	plugins: [katexPlugin(fileURLToPath(new URL('./src', import.meta.url))), sveltekit()],
	server: { port: 5173, strictPort: true },
	build: { target: 'es2022', cssCodeSplit: true }
});
