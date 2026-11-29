import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Unit tests run on plain TypeScript modules; the SvelteKit plugin is not needed here.
// Run them with `npm test` (scripts/run-vitest.mjs normalizes the Windows drive letter first).
export default defineConfig({
	resolve: { alias: { $lib: fileURLToPath(new URL('./src/lib', import.meta.url)) } },
	test: { include: ['tests/unit/**/*.test.ts'], environment: 'node' }
});
