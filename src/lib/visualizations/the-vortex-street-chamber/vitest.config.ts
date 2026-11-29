import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		include: ['src/lib/visualizations/the-vortex-street-chamber/**/*.test.ts'],
		environment: 'node'
	}
});
