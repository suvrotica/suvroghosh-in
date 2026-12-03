import { expect, test } from '@playwright/test';
import path from 'node:path';

test.describe('SelfGraph Studio (/tools/knowledge-graph)', () => {
	test('renders live knowledge graph from sample TXT with zero external API calls', async ({
		page
	}) => {
		const externalRequests: string[] = [];
		const pageErrors: string[] = [];

		page.on('pageerror', (err) => pageErrors.push(err.message));
		page.on('request', (req) => {
			const url = req.url();
			if (
				!url.startsWith('http://127.0.0.1') &&
				!url.startsWith('http://localhost') &&
				!url.startsWith('data:') &&
				!url.startsWith('blob:')
			) {
				externalRequests.push(url);
			}
		});

		await page.goto('/tools/knowledge-graph');
		await expect(page.getByRole('heading', { name: 'SelfGraph Studio' })).toBeVisible();

		// Wait for live Web Worker generation of the default sample document
		const nodes = page.locator('.skg-node-group');
		await expect(nodes.first()).toBeVisible();
		const nodeCount = await nodes.count();
		expect(nodeCount).toBeGreaterThanOrEqual(12);

		// Verify default dark theme and theme toggle
		const root = page.locator('.skg-root');
		await expect(root).toHaveAttribute('data-skg-theme', 'dark');
		await page.getByRole('button', { name: 'Switch to light theme' }).click();
		await expect(root).toHaveAttribute('data-skg-theme', 'light');
		await page.getByRole('button', { name: 'Switch to dark theme' }).click();
		await expect(root).toHaveAttribute('data-skg-theme', 'dark');

		// Click a node and inspect entity details, canonical ID, and source excerpts
		const selfGraphNode = page.locator('.skg-node-group', { hasText: 'SelfGraph' }).first();
		await selfGraphNode.click();
		const inspector = page.getByLabel('Node details panel');
		await expect(inspector.getByRole('heading', { name: 'SelfGraph' })).toBeVisible();
		await expect(inspector.locator('.skg-id-code')).toContainText('technology:selfgraph');
		await expect(inspector.locator('.skg-excerpt').first()).toBeVisible();

		// Navigate to a connected entity via the details panel
		const connectedButton = inspector.locator('.skg-rel-btn').first();
		const connectedName = (await connectedButton.textContent())?.trim() ?? '';
		expect(connectedName.length).toBeGreaterThan(1);
		await connectedButton.click();
		await expect(inspector.locator('.skg-entity-title')).toHaveText(connectedName);

		// Test layout switching (Clusters, Concentric, Hierarchy, Force)
		for (const layoutName of ['Clusters', 'Concentric', 'Hierarchy', 'Force']) {
			await page.getByRole('button', { name: layoutName, exact: true }).click();
			await expect(nodes.first()).toBeVisible();
		}

		// Test search filtering
		const searchInput = page.getByLabel('Search nodes by name');
		await searchInput.fill('Tim Berners-Lee');
		await expect(page.locator('.skg-search-hit').first()).toContainText('Tim Berners-Lee');
		await searchInput.fill('');

		// Test uploading a real .txt file
		const sampleFilePath = path.resolve(process.cwd(), 'static/samples/knowledge-graph-sample.txt');
		await page.locator('input[type="file"]').setInputFiles(sampleFilePath);
		await expect(page.locator('.skg-file-name')).toContainText('knowledge-graph-sample.txt');
		await expect(page.locator('.skg-node-group', { hasText: 'Louvain' }).first()).toBeVisible();

		// Test pasting brand-new custom text (proves real processing, not fake static graph)
		const editor = page.getByLabel('Paste or edit text');
		await editor.fill(
			'Marie Curie discovered Polonium and Radium in Paris. Marie Curie founded the Radium Institute in Paris, which advanced Nuclear Physics.'
		);
		await page.getByRole('button', { name: 'Generate Knowledge Graph' }).click();
		await expect(page.locator('.skg-node-group', { hasText: 'Marie Curie' }).first()).toBeVisible();
		await expect(
			page.locator('.skg-node-group', { hasText: 'Radium Institute' }).first()
		).toBeVisible();

		// Test GraphML export download
		await page.getByRole('button', { name: 'Export' }).click();
		const [download] = await Promise.all([
			page.waitForEvent('download'),
			page.getByRole('menuitem', { name: /GraphML XML/ }).click()
		]);
		expect(download.suggestedFilename()).toMatch(/\.graphml$/);

		// Test Embed modal opens with iframe, JS, and Svelte snippets
		await page.getByRole('button', { name: 'Embed' }).click();
		await expect(page.getByRole('dialog', { name: 'Embed Knowledge Graph Studio' })).toBeVisible();
		await expect(page.locator('.skg-code-block').first()).toContainText(
			'/tools/knowledge-graph/embed'
		);
		await page.getByRole('button', { name: 'Close' }).click();

		expect(pageErrors).toEqual([]);
		expect(externalRequests).toEqual([]);
	});

	test('exposes /tools/knowledge-graph/embed with scoped SAMEORIGIN framing headers', async ({
		page
	}) => {
		const res = await page.goto('/tools/knowledge-graph/embed?theme=light&panel=collapsed');
		expect(res?.status()).toBe(200);
		const headers = res?.headers() ?? {};
		expect(headers['x-frame-options']?.toUpperCase()).toBe('SAMEORIGIN');
		expect(headers['x-robots-tag']).toContain('noindex');
		if (headers['content-security-policy']) {
			expect(headers['content-security-policy']).toContain("frame-ancestors 'self'");
		}
		await expect(page.locator('.skg-root')).toHaveAttribute('data-skg-embed', 'true');
		await expect(page.locator('.skg-root')).toHaveAttribute('data-skg-theme', 'light');
		await expect(page.locator('.skg-node-group').first()).toBeVisible();
	});
});
