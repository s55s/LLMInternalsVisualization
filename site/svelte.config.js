import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

// GitHub Pages serves the site from /<repo>; CI sets BASE_PATH accordingly (Specification §12).
const base = process.env.BASE_PATH ?? '';

// One build id per build. The config can be loaded more than once during `vite build` (client, server,
// prerender); a per-load Date.now() would give the prerendered HTML and the client bundle different
// version hashes and break hydration. The env var is inherited by every later load in the build.
process.env.LLMVIS_BUILD_ID ??= String(Date.now());

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),
	kit: {
		adapter: adapter({
			pages: 'build',
			assets: 'build',
			fallback: '404.html',
			precompress: false,
			strict: true
		}),
		paths: { base, relative: false },
		version: { name: process.env.LLMVIS_BUILD_ID },
		prerender: {
			handleHttpError: process.env.STRICT_PRERENDER === '0' ? 'warn' : 'fail',
			handleMissingId: 'warn'
		}
	}
};

export default config;
