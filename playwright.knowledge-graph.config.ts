import { defineConfig } from '@playwright/test';

const port = Number(process.env.PLAYWRIGHT_PORT ?? 4329);
const baseURL = process.env.KNOWLEDGE_GRAPH_BASE_URL || `http://127.0.0.1:${port}`;

export default defineConfig({
	testDir: './tests/browser',
	testMatch: 'knowledge-graph.spec.ts',
	fullyParallel: false,
	workers: 1,
	timeout: 90_000,
	expect: { timeout: 20_000 },
	reporter: [['list']],
	outputDir: 'test-results/knowledge-graph',
	projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
	use: {
		baseURL,
		serviceWorkers: 'block',
		headless: true,
		viewport: { width: 1440, height: 960 },
		deviceScaleFactor: 1,
		locale: 'en-GB',
		acceptDownloads: true,
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure'
	},
	webServer:
		process.env.PLAYWRIGHT_REUSE_SERVER === '1'
			? undefined
			: {
					command: `npx vite preview --host 127.0.0.1 --port ${port} --strictPort`,
					url: `${baseURL}/tools/knowledge-graph`,
					reuseExistingServer: false,
					timeout: 120_000
				}
});
