import { createHash } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

const ARTICLE_PATH = '/blog/visualizations/the-golden-angle-chamber';
const POSTER_PATH = '/images/visualizations/the-golden-angle-chamber/poster.png';
const SHELL_SELECTOR = '[data-testid="golden-angle-chamber-shell"]';

interface RuntimeDiagnostics {
	pageErrors: string[];
	consoleErrors: string[];
	failedRequests: string[];
}

interface CanvasPixelStats {
	width: number;
	height: number;
	nonTransparentSamples: number;
	lumaVariance: number;
	distinctSampleColors: number;
}

function isNoiseUrl(url: string): boolean {
	return /\/_vercel\/|favicon/iu.test(url);
}

async function stubLoopbackAnalytics(page: Page): Promise<void> {
	await page.route('**/_vercel/insights/**', (route) =>
		route.fulfill({ status: 200, contentType: 'application/javascript', body: '' })
	);
	await page.route('**/_vercel/speed-insights/**', (route) =>
		route.fulfill({ status: 200, contentType: 'application/javascript', body: '' })
	);
}

function attachDiagnostics(
	page: Page,
	{ allowNoJsCsp = false }: { allowNoJsCsp?: boolean } = {}
): RuntimeDiagnostics {
	const diagnostics: RuntimeDiagnostics = {
		pageErrors: [],
		consoleErrors: [],
		failedRequests: []
	};
	page.on('pageerror', (err) => diagnostics.pageErrors.push(`pageerror: ${err.message}`));
	page.on('console', (msg) => {
		if (msg.type() !== 'error') return;
		const source = `${msg.location().url} ${msg.text()}`;
		if (isNoiseUrl(source)) return;
		diagnostics.consoleErrors.push(`console.error: ${msg.text()}`);
	});
	page.on('requestfailed', (req) => {
		const url = req.url();
		if (!url.startsWith('http://127.0.0.1') && !url.startsWith('http://localhost')) return;
		if (isNoiseUrl(url)) return;
		const reason = req.failure()?.errorText ?? 'failed';
		if (allowNoJsCsp && reason === 'csp' && new URL(url).pathname.startsWith('/_app/')) return;
		diagnostics.failedRequests.push(`${req.method()} ${url}: ${reason}`);
	});
	return diagnostics;
}

function assertCleanRuntime(diagnostics: RuntimeDiagnostics): void {
	expect(diagnostics.pageErrors).toEqual([]);
	expect(diagnostics.consoleErrors).toEqual([]);
	expect(diagnostics.failedRequests).toEqual([]);
}

async function dismissPrivacyBanner(page: Page): Promise<void> {
	for (const label of ['Keep videos paused', 'Reject optional']) {
		const button = page.getByRole('button', { name: label });
		if (await button.isVisible().catch(() => false)) {
			await button.click();
		}
	}
	const dismissNoticeBtn = page
		.locator('[data-privacy-note]')
		.getByRole('button', { name: /dismiss/i });
	if (await dismissNoticeBtn.isVisible().catch(() => false)) {
		await dismissNoticeBtn.click();
	}
}

async function waitForChamberReady(page: Page, path = ARTICLE_PATH): Promise<Locator> {
	await stubLoopbackAnalytics(page);
	const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
	expect(response).not.toBeNull();
	expect(response!.status()).toBe(200);
	const shell = page.getByTestId('golden-angle-chamber-shell');
	await expect(shell).toBeVisible();
	await expect(shell.getByTestId('gac-canvas')).toBeVisible();
	await expect(shell.getByTestId('gac-spectrum-chart')).toBeVisible();
	await expect(shell.getByTestId('gac-telemetry')).toBeVisible();
	await expect(shell.getByTestId('gac-telemetry')).not.toHaveText(/^\s*$/);
	await dismissPrivacyBanner(page);
	return shell;
}

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
	const metrics = await page.evaluate((selector) => {
		const doc = document.documentElement;
		const shell = document.querySelector(selector) as HTMLElement | null;
		return {
			docScrollW: doc.scrollWidth,
			docClientW: doc.clientWidth,
			shellScrollW: shell?.scrollWidth ?? -1,
			shellClientW: shell?.clientWidth ?? -1
		};
	}, SHELL_SELECTOR);
	expect(metrics.docScrollW).toBeLessThanOrEqual(metrics.docClientW);
	expect(metrics.shellScrollW).toBeGreaterThan(0);
	expect(metrics.shellScrollW).toBeLessThanOrEqual(metrics.shellClientW);
}

async function sha256CanvasPixels(page: Page): Promise<string> {
	const dataUrl = await page.evaluate(() => {
		const canvas = document.querySelector('[data-testid="gac-canvas"]');
		if (!(canvas instanceof HTMLCanvasElement) || canvas.width === 0 || canvas.height === 0) {
			return '';
		}
		return canvas.toDataURL('image/png');
	});
	expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);
	const payload = dataUrl.slice('data:image/png;base64,'.length);
	return createHash('sha256').update(Buffer.from(payload, 'base64')).digest('hex');
}

async function analyzeCanvasPixels(page: Page): Promise<CanvasPixelStats> {
	return await page.evaluate(() => {
		const canvas = document.querySelector('[data-testid="gac-canvas"]');
		if (!(canvas instanceof HTMLCanvasElement) || canvas.width === 0 || canvas.height === 0) {
			throw new Error('Missing or zero-sized gac-canvas');
		}
		const ctx = canvas.getContext('2d');
		if (!ctx) throw new Error('Missing 2D canvas context');
		const { width, height } = canvas;
		const data = ctx.getImageData(0, 0, width, height).data;
		let totalSamples = 0;
		let nonTransparentSamples = 0;
		let lumaSum = 0;
		let lumaSqSum = 0;
		const quantizedColors = new Set<number>();
		const step = 2;
		for (let y = 0; y < height; y += step) {
			for (let x = 0; x < width; x += step) {
				const idx = (y * width + x) * 4;
				const r = data[idx] ?? 0;
				const g = data[idx + 1] ?? 0;
				const b = data[idx + 2] ?? 0;
				const a = data[idx + 3] ?? 0;
				totalSamples += 1;
				if (a > 0) nonTransparentSamples += 1;
				const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
				lumaSum += luma;
				lumaSqSum += luma * luma;
				quantizedColors.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
			}
		}
		const mean = totalSamples > 0 ? lumaSum / totalSamples : 0;
		const lumaVariance = totalSamples > 1 ? Math.max(0, lumaSqSum / totalSamples - mean * mean) : 0;
		return {
			width,
			height,
			nonTransparentSamples,
			lumaVariance,
			distinctSampleColors: quantizedColors.size
		};
	});
}

async function readTelemetryText(shell: Locator): Promise<string> {
	return (await shell.getByTestId('gac-telemetry').innerText()).trim();
}

const NUM_REGEX = /([+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?)/iu;
const CV_REGEX = /([+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?)\s*(%?)/iu;

const PARENTHESIZED_PAIR_REGEX = /^\(\s*\d+\s*[,x×/;]\s*\d+\s*\)$/u;
const TELEMETRY_FIELD_START_REGEX =
	/^(?:(?:Divergence\s+)?Angle|Packing(?:\s+Score)?|Area\s*CV|Min\s*Gap|Parastichy|Nearest\s*Convergent|Convergent(?:\s+Angle)?)\b/iu;

function isSkippableParenthetical(value: string): boolean {
	return /^\([^)]*\)$/u.test(value) && !PARENTHESIZED_PAIR_REGEX.test(value);
}

function extractLabeledValue(text: string, labelRegex: RegExp): string {
	const rawLines = text
		.split(/\r?\n/u)
		.map((line) => line.trim())
		.filter((line) => line.length > 0);
	const segments: string[] = [];
	const inlineSplitRegex =
		/\s*(?:[|•]|\s+·\s+(?=(?:Divergence\s+)?Angle\b|Packing\b|Area\s*CV\b|Min\s*Gap\b|Parastichy\b|Nearest\s*Convergent\b|Convergent\b))\s*/iu;
	for (const line of rawLines) {
		for (const part of line.split(inlineSplitRegex)) {
			const trimmed = part.trim();
			if (trimmed.length > 0) segments.push(trimmed);
		}
	}

	for (let i = 0; i < segments.length; i += 1) {
		const seg = segments[i]!;
		const match = seg.match(labelRegex);
		if (!match) continue;
		const remainder = seg.slice(match[0].length).trim();
		if (remainder.length > 0 && !isSkippableParenthetical(remainder)) {
			return remainder;
		}
		for (let j = i + 1; j < Math.min(i + 4, segments.length); j += 1) {
			const candidate = segments[j]!;
			if (TELEMETRY_FIELD_START_REGEX.test(candidate)) break;
			if (isSkippableParenthetical(candidate)) continue;
			return candidate;
		}
	}
	return '';
}

function parseParastichyPair(raw: string): [number, number] | null {
	const cwMatch = raw.match(/(\d+)\s*CW\b/iu);
	const ccwMatch = raw.match(/(\d+)\s*CCW\b/iu);
	if (cwMatch && ccwMatch) {
		return [Number(cwMatch[1]), Number(ccwMatch[1])];
	}
	const pqMatch = raw.match(/\bp\s*=\s*(\d+)\D+\bq\s*=\s*(\d+)/iu);
	if (pqMatch) {
		return [Number(pqMatch[1]), Number(pqMatch[2])];
	}
	const pairMatch = raw.match(/(\d+)\s*[,x×/;]\s*(\d+)/u);
	if (pairMatch) {
		return [Number(pairMatch[1]), Number(pairMatch[2])];
	}
	return null;
}

function parseTelemetry(text: string): {
	angleDeg: number;
	packingScore: number;
	areaCV: number;
	minGap: number;
	parastichy: [number, number];
} {
	const angleRaw = extractLabeledValue(
		text,
		/^(?:Divergence\s+)?Angle(?:\s*\([^)]*\))?\s*[:=]?\s*/iu
	);
	const packingRaw = extractLabeledValue(
		text,
		/^Packing(?:\s+Score)?(?:\s*\([^)]*\))?\s*[:=]?\s*/iu
	);
	const cvRaw = extractLabeledValue(text, /^Area\s*CV(?:\s*\([^)]*\))?\s*[:=]?\s*/iu);
	const gapRaw = extractLabeledValue(text, /^Min\s*Gap(?:\s*\([^)]*\))?\s*[:=]?\s*/iu);
	const paraRaw = extractLabeledValue(
		text,
		/^Parastichy(?:\s*\((?!\s*\d+\s*[,x×/;]\s*\d+\s*\))[^)]*\))?\s*[:=]?\s*/iu
	);

	const angleMatch = angleRaw.match(NUM_REGEX);
	const packingMatch = packingRaw.match(NUM_REGEX);
	const cvMatch = cvRaw.match(CV_REGEX);
	const gapMatch = gapRaw.match(NUM_REGEX);
	const parastichy = parseParastichyPair(paraRaw);

	if (!angleMatch || !packingMatch || !cvMatch || !gapMatch || !parastichy) {
		throw new Error(`Incomplete telemetry fields in: ${text}`);
	}

	const rawCv = Number(cvMatch[1]);
	return {
		angleDeg: Number(angleMatch[1]),
		packingScore: Number(packingMatch[1]),
		areaCV: cvMatch[2] === '%' ? rawCv / 100 : rawCv,
		minGap: Number(gapMatch[1]),
		parastichy
	};
}

function getSpectrumSvg(shell: Locator): Locator {
	return shell
		.locator('[data-testid="gac-spectrum-chart"] svg, svg[data-testid="gac-spectrum-chart"]')
		.first();
}

interface SpectrumPrimitives {
	curveSignatures: string[];
	primaryCurveSignature: string;
	markerXs: number[];
	distinctMarkerXs: number[];
}

async function readSpectrumPrimitives(svg: Locator): Promise<SpectrumPrimitives> {
	return await svg.evaluate((el) => {
		const svgRect = el.getBoundingClientRect();
		const curves: Array<{ sig: string; priority: number }> = [];

		for (const p of el.querySelectorAll('path')) {
			const d = p.getAttribute('d')?.trim() ?? '';
			if (d.length <= 20) continue;
			const fill = (p.getAttribute('fill') ?? '').trim().toLowerCase();
			const isOpen = !/z\s*$/iu.test(d);
			const priority = (fill === 'none' || fill === '' ? 2 : 0) + (isOpen ? 1 : 0);
			curves.push({ sig: `path:${d}`, priority });
		}
		for (const pl of el.querySelectorAll('polyline')) {
			const pts = pl.getAttribute('points')?.trim() ?? '';
			if (pts.length <= 20) continue;
			curves.push({ sig: `polyline:${pts}`, priority: 3 });
		}

		const curveSignatures = curves.map((c) => c.sig);
		const primaryCurveSignature =
			curves.reduce<{ sig: string; priority: number } | null>((best, cur) => {
				if (!best) return cur;
				if (cur.priority !== best.priority) return cur.priority > best.priority ? cur : best;
				return cur.sig.length > best.sig.length ? cur : best;
			}, null)?.sig ?? '';

		const markerXs: number[] = [];
		for (const node of el.querySelectorAll('line, circle, rect, polygon, path')) {
			const tag = node.tagName.toLowerCase();
			const rect = node.getBoundingClientRect();
			if (rect.width <= 0 && rect.height <= 0) continue;

			if (tag === 'rect') {
				const isThinVerticalBar = rect.width <= 6 && rect.height >= 6;
				if (
					rect.width > svgRect.width * 0.8 ||
					(!isThinVerticalBar && rect.height > svgRect.height * 0.8) ||
					(rect.width > 24 && rect.height > 24)
				) {
					continue;
				}
			} else if (tag === 'line') {
				const isHorizontal =
					(rect.width > svgRect.width * 0.5 && rect.height <= 3) ||
					(rect.height <= 2 && rect.width > 6);
				if (isHorizontal || rect.height < 6 || rect.width > 8) {
					continue;
				}
			} else if (tag === 'path') {
				const d = node.getAttribute('d')?.trim() ?? '';
				const isCurve = curveSignatures.includes(`path:${d}`);
				const isNarrowVerticalMarker =
					rect.width <= 8 && rect.height >= 6 && (d.length <= 40 || !isCurve);
				if (
					rect.width > svgRect.width * 0.25 ||
					rect.width > 32 ||
					(!isNarrowVerticalMarker && rect.height > 32)
				) {
					continue;
				}
			} else if (rect.width > 32 || rect.height > 32) {
				continue;
			}

			markerXs.push(Math.round((rect.left + rect.width / 2) * 10) / 10);
		}

		markerXs.sort((a, b) => a - b);
		const distinctMarkerXs: number[] = [];
		for (const x of markerXs) {
			if (
				distinctMarkerXs.length === 0 ||
				Math.abs(x - distinctMarkerXs[distinctMarkerXs.length - 1]!) > 0.5
			) {
				distinctMarkerXs.push(x);
			}
		}

		return { curveSignatures, primaryCurveSignature, markerXs, distinctMarkerXs };
	});
}

function movedIndicatorShift(beforeXs: number[], afterXs: number[]): number {
	const unmatchedAfter = [...afterXs];
	const unmatchedBefore: number[] = [];
	for (const bx of beforeXs) {
		const matchIdx = unmatchedAfter.findIndex((ax) => Math.abs(ax - bx) <= 0.5);
		if (matchIdx >= 0) {
			unmatchedAfter.splice(matchIdx, 1);
		} else {
			unmatchedBefore.push(bx);
		}
	}
	if (unmatchedBefore.length === 0 || unmatchedAfter.length === 0) {
		return 0;
	}
	let maxShift = 0;
	for (const bx of unmatchedBefore) {
		for (const ax of unmatchedAfter) {
			const diff = Math.abs(ax - bx);
			if (diff > maxShift) maxShift = diff;
		}
	}
	return maxShift;
}

async function pauseIfPlaying(shell: Locator): Promise<void> {
	const playBtn = shell.getByTestId('gac-play-toggle');
	if ((await playBtn.getAttribute('aria-pressed')) === 'true') {
		await playBtn.click();
		await expect(playBtn).toHaveAttribute('aria-pressed', 'false');
	}
}

async function setSliderValue(slider: Locator, value: number): Promise<number> {
	const stepAttr = await slider.getAttribute('step');
	const parsedStep = stepAttr && stepAttr !== 'any' ? Number(stepAttr) : 0;
	const tolerance = Number.isFinite(parsedStep) && parsedStep > 0 ? parsedStep : 0.05;
	await slider.evaluate((el, val) => {
		const input = el as HTMLInputElement;
		const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
		if (setter) {
			setter.call(input, String(val));
		} else {
			input.value = String(val);
		}
		input.dispatchEvent(new Event('input', { bubbles: true }));
		input.dispatchEvent(new Event('change', { bubbles: true }));
	}, value);
	const actual = Number(await slider.inputValue());
	expect(Number.isFinite(actual)).toBe(true);
	expect(Math.abs(actual - value)).toBeLessThanOrEqual(tolerance + 1e-6);
	return actual;
}

function isFibonacciNumber(n: number): boolean {
	const fibs = new Set([1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233]);
	return fibs.has(n);
}

function isLucasNumber(n: number): boolean {
	const lucas = new Set([1, 3, 4, 7, 11, 18, 29, 47, 76, 123]);
	return lucas.has(n);
}

test.describe('The Golden Angle Chamber — E2E Verification', () => {
	test.beforeEach(async ({ context }) => {
		await context.addInitScript(() => {
			try {
				const savedAt = Date.now();
				const expiresAt = savedAt + 180 * 24 * 60 * 60 * 1000;
				window.localStorage.setItem(
					'suvroghosh:consent',
					JSON.stringify({ v: 2, media: false, savedAt, expiresAt })
				);
			} catch {
				// Ignore storage errors in restricted contexts
			}
		});
	});

	test.describe('Tier 1: Feature Coverage', () => {
		test('T1.1 initial route load, runtime hygiene, sole H1, layout & TTS exclusion', async ({
			page
		}) => {
			const diagnostics = attachDiagnostics(page);
			const shell = await waitForChamberReady(page);

			await expect(page.locator('h1')).toHaveCount(1);
			await expect(page.locator('h1')).toContainText('The Golden Angle Chamber');
			await expect(shell).toHaveClass(/article-breakout/);
			await expect(shell).toHaveClass(/not-prose/);
			await expect(shell).toHaveAttribute('data-tts-exclude', /.*/);
			const theme = await shell.getAttribute('data-gac-theme');
			expect(['dark', 'light']).toContain(theme);
			await expect(page.locator('main')).toContainText(/Golden Angle|phyllotaxis/i);
			await assertNoHorizontalOverflow(page);

			assertCleanRuntime(diagnostics);
		});

		test('T1.2 primary canvas renders visibly and is non-blank', async ({ page }) => {
			const diagnostics = attachDiagnostics(page);
			const shell = await waitForChamberReady(page);

			const canvas = shell.getByTestId('gac-canvas');
			const box = await canvas.boundingBox();
			expect(box).not.toBeNull();
			expect(box!.width).toBeGreaterThan(300);
			expect(box!.height).toBeGreaterThan(200);

			const stats = await analyzeCanvasPixels(page);
			expect(stats.nonTransparentSamples).toBeGreaterThan(100);
			expect(stats.lumaVariance).toBeGreaterThan(10);
			expect(stats.distinctSampleColors).toBeGreaterThanOrEqual(6);

			assertCleanRuntime(diagnostics);
		});

		test('T1.3 fixed-scale SVG packing-uniformity spectrum chart renders curve, markers & moving indicator', async ({
			page
		}) => {
			const diagnostics = attachDiagnostics(page);
			const shell = await waitForChamberReady(page);
			await pauseIfPlaying(shell);

			const svg = getSpectrumSvg(shell);
			await expect(svg).toBeVisible();
			const svgBox = await svg.boundingBox();
			expect(svgBox).not.toBeNull();
			expect(svgBox!.width).toBeGreaterThan(240);
			expect(svgBox!.height).toBeGreaterThan(80);

			const slider = shell.getByTestId('gac-angle-slider');
			await setSliderValue(slider, 137.508);
			const before = await readSpectrumPrimitives(svg);
			expect(before.curveSignatures.some((s) => s.length > 20)).toBe(true);
			expect(before.primaryCurveSignature.length).toBeGreaterThan(20);
			expect(before.distinctMarkerXs.length).toBeGreaterThanOrEqual(2);

			await setSliderValue(slider, 135);
			const after = await readSpectrumPrimitives(svg);
			expect(after.primaryCurveSignature).toBe(before.primaryCurveSignature);
			expect(movedIndicatorShift(before.markerXs, after.markerXs)).toBeGreaterThan(1);

			assertCleanRuntime(diagnostics);
		});

		test('T1.4 all 5 worked presets update active state, sliders, telemetry & canvas', async ({
			page
		}) => {
			const diagnostics = attachDiagnostics(page);
			const shell = await waitForChamberReady(page);
			await pauseIfPlaying(shell);

			const presetIds = [
				'golden',
				'rational-trap',
				'half-degree-drift',
				'linear-failure',
				'lucas'
			] as const;
			const hashes: string[] = [];

			for (const id of presetIds) {
				const btn = shell.getByTestId(`gac-preset-${id}`);
				await btn.click();
				await pauseIfPlaying(shell);
				await expect(btn).toHaveAttribute('aria-pressed', 'true');
				for (const other of presetIds) {
					if (other !== id) {
						await expect(shell.getByTestId(`gac-preset-${other}`)).toHaveAttribute(
							'aria-pressed',
							'false'
						);
					}
				}
				const telemetryText = await readTelemetryText(shell);
				expect(telemetryText).toMatch(/Angle/i);
				expect(telemetryText).toMatch(/Packing/i);
				expect(telemetryText).toMatch(/Area\s*CV/i);
				expect(telemetryText).toMatch(/Min\s*Gap/i);
				expect(telemetryText).toMatch(/Parastichy/i);
				expect(telemetryText).toMatch(/Convergent/i);

				const parsed = parseTelemetry(telemetryText);
				const sliderAngle = Number(await shell.getByTestId('gac-angle-slider').inputValue());
				expect(Math.abs(sliderAngle - parsed.angleDeg)).toBeLessThan(0.2);

				hashes.push(await sha256CanvasPixels(page));
			}

			expect(new Set(hashes).size).toBe(presetIds.length);
			assertCleanRuntime(diagnostics);
		});

		test('T1.5 divergence angle slider & fine nudge buttons update angle, spectrum & canvas', async ({
			page
		}) => {
			const diagnostics = attachDiagnostics(page);
			const shell = await waitForChamberReady(page);
			await pauseIfPlaying(shell);

			const slider = shell.getByTestId('gac-angle-slider');
			const accessibleName = await slider.evaluate((el) => {
				const input = el as HTMLInputElement;
				const labelText = input.labels?.[0]?.textContent?.trim() ?? '';
				return input.getAttribute('aria-label') ?? labelText;
			});
			expect(accessibleName.length).toBeGreaterThan(2);

			await setSliderValue(slider, 137.5);
			const baseText = await readTelemetryText(shell);
			const baseAngle = parseTelemetry(baseText).angleDeg;
			const baseHash = await sha256CanvasPixels(page);

			await shell.getByTestId('gac-nudge-plus').click();
			const plusAngle = parseTelemetry(await readTelemetryText(shell)).angleDeg;
			const plusDelta = plusAngle - baseAngle;
			expect(plusDelta).toBeGreaterThanOrEqual(0.005);
			expect(plusDelta).toBeLessThanOrEqual(0.1);
			const plusHash = await sha256CanvasPixels(page);
			expect(plusHash).not.toBe(baseHash);

			await shell.getByTestId('gac-nudge-minus').click();
			const minusAngle = parseTelemetry(await readTelemetryText(shell)).angleDeg;
			expect(Math.abs(minusAngle - baseAngle)).toBeLessThan(0.005);

			assertCleanRuntime(diagnostics);
		});

		test('T1.6 seed count slider has accessible label and updates canvas & telemetry', async ({
			page
		}) => {
			const diagnostics = attachDiagnostics(page);
			const shell = await waitForChamberReady(page);
			await pauseIfPlaying(shell);

			const seedSlider = shell.getByTestId('gac-seed-slider');
			const accessibleName = await seedSlider.evaluate((el) => {
				const input = el as HTMLInputElement;
				const labelText = input.labels?.[0]?.textContent?.trim() ?? '';
				return input.getAttribute('aria-label') ?? labelText;
			});
			expect(accessibleName.length).toBeGreaterThan(2);

			const lowVal = await setSliderValue(seedSlider, 80);
			const lowTelemetry = parseTelemetry(await readTelemetryText(shell));
			const lowHash = await sha256CanvasPixels(page);

			const highVal = await setSliderValue(seedSlider, 450);
			const highTelemetry = parseTelemetry(await readTelemetryText(shell));
			const highHash = await sha256CanvasPixels(page);

			expect(Math.abs(lowVal - 80)).toBeLessThanOrEqual(10);
			expect(Math.abs(highVal - 450)).toBeLessThanOrEqual(10);
			expect(highVal).toBeGreaterThan(lowVal + 200);
			expect(highHash).not.toBe(lowHash);
			expect(highTelemetry.areaCV).toBeLessThan(lowTelemetry.areaCV);
			expect(highTelemetry.packingScore).toBeGreaterThan(lowTelemetry.packingScore);
			expect(highTelemetry.parastichy).not.toEqual(lowTelemetry.parastichy);

			assertCleanRuntime(diagnostics);
		});

		test('T1.7 radial law segmented toggle switches vogel, linear & exponential laws', async ({
			page
		}) => {
			const diagnostics = attachDiagnostics(page);
			const shell = await waitForChamberReady(page);
			await pauseIfPlaying(shell);

			const radialGroup = shell.getByTestId('gac-radial-law');
			const laws = ['vogel', 'linear', 'exponential'] as const;
			const hashes: string[] = [];

			for (const law of laws) {
				const btn = radialGroup.getByRole('button', { name: new RegExp(law, 'i') });
				await btn.click();
				await expect(btn).toHaveAttribute('aria-pressed', 'true');
				for (const other of laws) {
					if (other !== law) {
						await expect(
							radialGroup.getByRole('button', { name: new RegExp(other, 'i') })
						).toHaveAttribute('aria-pressed', 'false');
					}
				}
				const telemetry = parseTelemetry(await readTelemetryText(shell));
				expect(Number.isFinite(telemetry.areaCV)).toBe(true);
				hashes.push(await sha256CanvasPixels(page));
			}

			expect(new Set(hashes).size).toBe(3);
			assertCleanRuntime(diagnostics);
		});

		test('T1.8 Voronoi and Parastichy overlay toggles flip aria-pressed and change canvas pixels', async ({
			page
		}) => {
			const diagnostics = attachDiagnostics(page);
			const shell = await waitForChamberReady(page);
			await pauseIfPlaying(shell);

			for (const id of ['gac-toggle-voronoi', 'gac-toggle-parastichy'] as const) {
				const toggle = shell.getByTestId(id);
				const initialState = await toggle.getAttribute('aria-pressed');
				expect(['true', 'false']).toContain(initialState);
				const beforeHash = await sha256CanvasPixels(page);

				await toggle.click();
				const flippedState = initialState === 'true' ? 'false' : 'true';
				await expect(toggle).toHaveAttribute('aria-pressed', flippedState);
				const afterHash = await sha256CanvasPixels(page);
				expect(afterHash).not.toBe(beforeHash);

				await toggle.click();
				await expect(toggle).toHaveAttribute('aria-pressed', initialState!);
			}

			assertCleanRuntime(diagnostics);
		});

		test('T1.9 growth playback controls toggle Play/Pause, Reset & Step deterministically', async ({
			page
		}) => {
			const diagnostics = attachDiagnostics(page);
			const shell = await waitForChamberReady(page);

			const playBtn = shell.getByTestId('gac-play-toggle');
			const initialPressed = await playBtn.getAttribute('aria-pressed');
			expect(['true', 'false']).toContain(initialPressed);
			await playBtn.click();
			await expect(playBtn).toHaveAttribute(
				'aria-pressed',
				initialPressed === 'true' ? 'false' : 'true'
			);

			await pauseIfPlaying(shell);
			await shell.getByTestId('gac-reset-btn').click();
			await pauseIfPlaying(shell);
			const resetHash = await sha256CanvasPixels(page);

			const stepBtn = shell.getByTestId('gac-step-btn');
			await expect(stepBtn).toBeEnabled();
			await stepBtn.click();
			const steppedHash = await sha256CanvasPixels(page);
			expect(steppedHash).not.toBe(resetHash);

			assertCleanRuntime(diagnostics);
		});

		test('T1.10 scoped Dark/Light theme toggle updates data-gac-theme without mutating documentElement', async ({
			page
		}) => {
			const diagnostics = attachDiagnostics(page);
			const shell = await waitForChamberReady(page);
			await pauseIfPlaying(shell);

			const readRootAttrs = async () =>
				page.evaluate(() => ({
					className: document.documentElement.className,
					dataTheme: document.documentElement.getAttribute('data-theme'),
					datasetTheme: document.documentElement.dataset.theme ?? null
				}));

			const rootBefore = await readRootAttrs();
			const initialTheme = await shell.getAttribute('data-gac-theme');
			expect(['dark', 'light']).toContain(initialTheme);
			const bgBefore = await shell.evaluate((el) => getComputedStyle(el).backgroundColor);
			const canvasBefore = await sha256CanvasPixels(page);

			await shell.getByTestId('gac-theme-toggle').click();
			const expectedNext = initialTheme === 'dark' ? 'light' : 'dark';
			await expect(shell).toHaveAttribute('data-gac-theme', expectedNext);
			expect(await readRootAttrs()).toEqual(rootBefore);

			const bgAfter = await shell.evaluate((el) => getComputedStyle(el).backgroundColor);
			const canvasAfter = await sha256CanvasPixels(page);
			expect(bgAfter).not.toBe(bgBefore);
			expect(canvasAfter).not.toBe(canvasBefore);

			await shell.getByTestId('gac-theme-toggle').click();
			await expect(shell).toHaveAttribute('data-gac-theme', initialTheme!);
			expect(await readRootAttrs()).toEqual(rootBefore);

			assertCleanRuntime(diagnostics);
		});
	});

	test.describe('Tier 2: Boundary & Corner Cases', () => {
		test('T2.1 extreme divergence angles and min/max seed bounds produce valid finite telemetry', async ({
			page
		}) => {
			const diagnostics = attachDiagnostics(page);
			const shell = await waitForChamberReady(page);
			await pauseIfPlaying(shell);

			const angleSlider = shell.getByTestId('gac-angle-slider');
			const seedSlider = shell.getByTestId('gac-seed-slider');
			const seedMin = Number((await seedSlider.getAttribute('min')) ?? '40');
			const seedMax = Number((await seedSlider.getAttribute('max')) ?? '600');

			for (const angle of [0, 90, 120, 180]) {
				await setSliderValue(angleSlider, angle);
				for (const seeds of [seedMin, seedMax]) {
					await setSliderValue(seedSlider, seeds);
					const telemetry = await readTelemetryText(shell);
					expect(telemetry).not.toMatch(/\b(?:NaN|Infinity|undefined)\b/i);
					const chartText = (await shell.getByTestId('gac-spectrum-chart').textContent()) ?? '';
					expect(chartText).not.toMatch(/\b(?:NaN|Infinity|undefined)\b/i);
					const stats = await analyzeCanvasPixels(page);
					expect(stats.nonTransparentSamples).toBeGreaterThan(50);
				}
			}

			assertCleanRuntime(diagnostics);
		});

		test('T2.2 static poster fallbacks (?canvas=off, ?webgl=off, ?fallback=1) and SSR/no-JS render cleanly', async ({
			browser,
			page,
			request
		}) => {
			for (const flag of ['canvas=off', 'webgl=off', 'fallback=1']) {
				const diagnostics = attachDiagnostics(page);
				await stubLoopbackAnalytics(page);
				const res = await page.goto(`${ARTICLE_PATH}?${flag}`, { waitUntil: 'domcontentloaded' });
				expect(res?.status()).toBe(200);

				const shell = page.getByTestId('golden-angle-chamber-shell');
				await expect(shell).toBeVisible();
				await expect(page.locator('h1')).toHaveCount(1);
				const posterImg = shell.locator('img[src*="poster.png"]');
				await expect(posterImg).toBeVisible();
				await dismissPrivacyBanner(page);
				const loaded = await posterImg.evaluate(
					(img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0
				);
				expect(loaded).toBe(true);
				assertCleanRuntime(diagnostics);
			}

			const htmlRes = await request.get(ARTICLE_PATH);
			expect(htmlRes.ok()).toBe(true);
			const html = await htmlRes.text();
			expect((html.match(/<h1\b/gu) ?? []).length).toBe(1);
			expect(html).toContain('<noscript');

			const posterRes = await request.get(POSTER_PATH);
			expect(posterRes.ok()).toBe(true);
			expect(posterRes.headers()['content-type']).toContain('image/png');

			const noJsContext = await browser.newContext({
				javaScriptEnabled: false,
				viewport: { width: 390, height: 844 },
				serviceWorkers: 'block'
			});
			try {
				const noJsPage = await noJsContext.newPage();
				const noJsDiag = attachDiagnostics(noJsPage, { allowNoJsCsp: true });
				await noJsPage.goto(ARTICLE_PATH, { waitUntil: 'domcontentloaded' });
				await expect(noJsPage.locator('h1')).toHaveCount(1);
				const shell = noJsPage.getByTestId('golden-angle-chamber-shell');
				await expect(shell).toBeVisible();
				await expect(shell.locator('noscript')).toHaveCount(1);
				await assertNoHorizontalOverflow(noJsPage);
				assertCleanRuntime(noJsDiag);
			} finally {
				await noJsContext.close();
			}
		});

		test('T2.3 reduced motion (?motion=reduce and OS prefers-reduced-motion) starts paused and stays stable', async ({
			page
		}) => {
			const queryDiag = attachDiagnostics(page);
			const queryShell = await waitForChamberReady(page, `${ARTICLE_PATH}?motion=reduce`);
			await expect(queryShell.getByTestId('gac-play-toggle')).toHaveAttribute(
				'aria-pressed',
				'false'
			);
			const queryStats = await analyzeCanvasPixels(page);
			expect(queryStats.lumaVariance).toBeGreaterThan(10);
			const queryShotA = await sha256CanvasPixels(page);
			await page.waitForTimeout(350);
			const queryShotB = await sha256CanvasPixels(page);
			expect(queryShotB).toBe(queryShotA);
			assertCleanRuntime(queryDiag);

			const mediaDiag = attachDiagnostics(page);
			await page.emulateMedia({ reducedMotion: 'reduce' });
			const mediaShell = await waitForChamberReady(page, ARTICLE_PATH);
			await expect(mediaShell.getByTestId('gac-play-toggle')).toHaveAttribute(
				'aria-pressed',
				'false'
			);
			const mediaStats = await analyzeCanvasPixels(page);
			expect(mediaStats.lumaVariance).toBeGreaterThan(10);
			const mediaShotA = await sha256CanvasPixels(page);
			await page.waitForTimeout(350);
			const mediaShotB = await sha256CanvasPixels(page);
			expect(mediaShotB).toBe(mediaShotA);
			assertCleanRuntime(mediaDiag);
		});

		test('T2.4 zero horizontal overflow at 1440x1000, 1280x800, 390x844 and >=44px mobile touch targets', async ({
			page
		}) => {
			const diagnostics = attachDiagnostics(page);
			for (const vp of [
				{ width: 1440, height: 1000 },
				{ width: 1280, height: 800 },
				{ width: 390, height: 844 }
			]) {
				await page.setViewportSize(vp);
				const shell = await waitForChamberReady(page);
				await assertNoHorizontalOverflow(page);

				if (vp.width === 390) {
					const targetCheck = await shell
						.locator('button, input[type="range"]')
						.evaluateAll((els) => {
							const visible: Array<{ tag: string; label: string; w: number; h: number }> = [];
							for (const el of els) {
								if (
									el.hasAttribute('disabled') ||
									el.getAttribute('aria-disabled') === 'true' ||
									el.closest('[aria-hidden="true"]') ||
									el.closest('details:not([open])')
								) {
									continue;
								}
								const style = getComputedStyle(el);
								if (
									style.display === 'none' ||
									style.visibility === 'hidden' ||
									Number.parseFloat(style.opacity) <= 0.05
								) {
									continue;
								}
								const r = el.getBoundingClientRect();
								if (r.width <= 0 || r.height <= 0) continue;
								visible.push({
									tag: el.tagName,
									label:
										el.getAttribute('data-testid') ??
										el.getAttribute('aria-label') ??
										el.textContent?.trim() ??
										'',
									w: r.width,
									h: r.height
								});
							}
							return {
								total: visible.length,
								undersized: visible.filter((t) => t.w < 44 || t.h < 44)
							};
						});
					expect(targetCheck.total).toBeGreaterThan(5);
					expect(targetCheck.undersized).toEqual([]);
				}
			}

			assertCleanRuntime(diagnostics);
		});

		test('T2.5 fullscreen fallback fills viewport, stays topmost, and exits on Escape from canvas & slider', async ({
			page
		}) => {
			const diagnostics = attachDiagnostics(page);
			for (const vp of [
				{ width: 1440, height: 1000 },
				{ width: 1280, height: 800 },
				{ width: 390, height: 844 }
			]) {
				await page.setViewportSize(vp);
				const shell = await waitForChamberReady(page);
				await pauseIfPlaying(shell);
				const fsBtn = shell.getByTestId('gac-fullscreen-btn');
				const initialBox = await shell.boundingBox();
				expect(initialBox).not.toBeNull();

				const assertFullscreenActive = async () => {
					await expect(async () => {
						const fsBounds = await page.evaluate((selector) => {
							const shellEl = document.querySelector(selector);
							if (!shellEl) return null;
							const candidates = [
								shellEl,
								...Array.from(shellEl.querySelectorAll('*')).filter(
									(el) =>
										el.querySelector('[data-testid="gac-canvas"]') !== null &&
										el.querySelector('[data-testid="gac-fullscreen-btn"]') !== null
								)
							];
							for (const el of candidates) {
								const r = el.getBoundingClientRect();
								if (
									Math.abs(r.x) <= 2 &&
									Math.abs(r.y) <= 2 &&
									Math.abs(r.width - window.innerWidth) <= 2 &&
									Math.abs(r.height - window.innerHeight) <= 2
								) {
									return { x: r.x, y: r.y, width: r.width, height: r.height };
								}
							}
							const r = shellEl.getBoundingClientRect();
							return { x: r.x, y: r.y, width: r.width, height: r.height };
						}, SHELL_SELECTOR);
						expect(fsBounds).not.toBeNull();
						expect(Math.abs(fsBounds!.x)).toBeLessThanOrEqual(2);
						expect(Math.abs(fsBounds!.y)).toBeLessThanOrEqual(2);
						expect(Math.abs(fsBounds!.width - vp.width)).toBeLessThanOrEqual(2);
						expect(Math.abs(fsBounds!.height - vp.height)).toBeLessThanOrEqual(2);
					}).toPass({ timeout: 5_000 });
				};

				const assertFullscreenExited = async () => {
					await expect(async () => {
						const restoredBox = await shell.boundingBox();
						expect(restoredBox).not.toBeNull();
						expect(Math.abs(restoredBox!.width - initialBox!.width)).toBeLessThanOrEqual(2);
						expect(Math.abs(restoredBox!.height - initialBox!.height)).toBeLessThanOrEqual(2);
						const stillFixedFullscreen = await shell.evaluate((el) => {
							const nodes = [el, ...Array.from(el.querySelectorAll('*'))];
							return nodes.some((node) => {
								const style = getComputedStyle(node);
								if (style.position !== 'fixed') return false;
								const r = node.getBoundingClientRect();
								return (
									Math.abs(r.width - window.innerWidth) <= 2 &&
									Math.abs(r.height - window.innerHeight) <= 2
								);
							});
						});
						expect(stillFixedFullscreen).toBe(false);
					}).toPass({ timeout: 5_000 });
				};

				await page.evaluate(() => {
					const proto = Element.prototype as Element & {
						__origRequestFullscreen?: Element['requestFullscreen'];
						__origWebkitRequestFullscreen?: (() => Promise<void>) | undefined;
						webkitRequestFullscreen?: () => Promise<void>;
					};
					if (!proto.__origRequestFullscreen) {
						proto.__origRequestFullscreen = proto.requestFullscreen;
					}
					proto.requestFullscreen = function () {
						return Promise.reject(new Error('Mocked fullscreen rejection'));
					};
					if ('webkitRequestFullscreen' in proto) {
						if (!proto.__origWebkitRequestFullscreen) {
							proto.__origWebkitRequestFullscreen = proto.webkitRequestFullscreen;
						}
						proto.webkitRequestFullscreen = function () {
							return Promise.reject(new Error('Mocked webkit fullscreen rejection'));
						};
					}
				});

				try {
					await fsBtn.click();
					await assertFullscreenActive();
					await assertNoHorizontalOverflow(page);

					const exitTopmost = await fsBtn.evaluate((el) => {
						const r = el.getBoundingClientRect();
						const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
						return hit === el || el.contains(hit);
					});
					expect(exitTopmost).toBe(true);

					await shell.getByTestId('gac-canvas').focus();
					await page.keyboard.press('Escape');
					await assertFullscreenExited();

					await fsBtn.click();
					await assertFullscreenActive();
					await shell.getByTestId('gac-angle-slider').focus();
					await page.keyboard.press('Escape');
					await assertFullscreenExited();
					await assertNoHorizontalOverflow(page);
				} finally {
					await page
						.evaluate(() => {
							const proto = Element.prototype as Element & {
								__origRequestFullscreen?: Element['requestFullscreen'];
								__origWebkitRequestFullscreen?: (() => Promise<void>) | undefined;
								webkitRequestFullscreen?: () => Promise<void>;
							};
							if (proto.__origRequestFullscreen) {
								proto.requestFullscreen = proto.__origRequestFullscreen;
								delete proto.__origRequestFullscreen;
							}
							if (proto.__origWebkitRequestFullscreen) {
								proto.webkitRequestFullscreen = proto.__origWebkitRequestFullscreen;
								delete proto.__origWebkitRequestFullscreen;
							}
						})
						.catch(() => {});
				}
			}

			assertCleanRuntime(diagnostics);
		});

		test('T2.6 FAQ section renders clean typography without raw ASCII/LaTeX markers', async ({
			page
		}) => {
			const diagnostics = attachDiagnostics(page);
			await waitForChamberReady(page);

			const faq = page.locator('[data-article-faq]');
			await expect(faq).toBeVisible();
			const faqItems = faq.locator('[data-faq-item]');
			expect(await faqItems.count()).toBeGreaterThanOrEqual(3);
			const faqText = ((await faq.textContent()) ?? '').trim();
			expect(faqText.length).toBeGreaterThan(100);
			expect(faqText).not.toMatch(/\^|_|\\frac|\\sqrt|->/);

			assertCleanRuntime(diagnostics);
		});
	});

	test.describe('Tier 3: Cross-Feature Combinations', () => {
		test('T3.1 AxeBuilder reports zero critical or serious violations in Dark and Light themes', async ({
			page
		}) => {
			const diagnostics = attachDiagnostics(page);
			const shell = await waitForChamberReady(page);
			await pauseIfPlaying(shell);

			const firstTheme = await shell.getAttribute('data-gac-theme');
			const firstResults = await new AxeBuilder({ page }).include(SHELL_SELECTOR).analyze();
			const firstViolations = firstResults.violations.filter(
				(v) => v.impact === 'critical' || v.impact === 'serious'
			);
			expect(firstViolations).toEqual([]);

			await shell.getByTestId('gac-theme-toggle').click();
			const secondTheme = firstTheme === 'dark' ? 'light' : 'dark';
			await expect(shell).toHaveAttribute('data-gac-theme', secondTheme);

			const secondResults = await new AxeBuilder({ page }).include(SHELL_SELECTOR).analyze();
			const secondViolations = secondResults.violations.filter(
				(v) => v.impact === 'critical' || v.impact === 'serious'
			);
			expect(secondViolations).toEqual([]);

			assertCleanRuntime(diagnostics);
		});

		test('T3.2 radial law + Voronoi/Parastichy overlays + fine angle nudges remain synchronized', async ({
			page
		}) => {
			const diagnostics = attachDiagnostics(page);
			const shell = await waitForChamberReady(page);
			await pauseIfPlaying(shell);

			const expBtn = shell
				.getByTestId('gac-radial-law')
				.getByRole('button', { name: /exponential/i });
			await expBtn.click();
			await expect(expBtn).toHaveAttribute('aria-pressed', 'true');

			for (const toggleId of ['gac-toggle-voronoi', 'gac-toggle-parastichy'] as const) {
				const btn = shell.getByTestId(toggleId);
				if ((await btn.getAttribute('aria-pressed')) !== 'true') {
					await btn.click();
				}
				await expect(btn).toHaveAttribute('aria-pressed', 'true');
			}

			let prevAngle = parseTelemetry(await readTelemetryText(shell)).angleDeg;
			let prevHash = await sha256CanvasPixels(page);

			for (let i = 0; i < 3; i += 1) {
				await shell.getByTestId('gac-nudge-plus').click();
				const telemetry = parseTelemetry(await readTelemetryText(shell));
				const hash = await sha256CanvasPixels(page);
				expect(telemetry.angleDeg).toBeGreaterThan(prevAngle);
				expect(Number.isFinite(telemetry.areaCV)).toBe(true);
				expect(hash).not.toBe(prevHash);
				await expect(expBtn).toHaveAttribute('aria-pressed', 'true');
				await expect(shell.getByTestId('gac-toggle-voronoi')).toHaveAttribute(
					'aria-pressed',
					'true'
				);
				await expect(shell.getByTestId('gac-toggle-parastichy')).toHaveAttribute(
					'aria-pressed',
					'true'
				);
				prevAngle = telemetry.angleDeg;
				prevHash = hash;
			}

			assertCleanRuntime(diagnostics);
		});

		test('T3.3 reduced motion + preset switching + reset/step stays paused and responsive', async ({
			page
		}) => {
			const diagnostics = attachDiagnostics(page);
			await page.emulateMedia({ reducedMotion: 'reduce' });
			const shell = await waitForChamberReady(page);
			const playBtn = shell.getByTestId('gac-play-toggle');
			await expect(playBtn).toHaveAttribute('aria-pressed', 'false');

			const hashes: string[] = [];
			for (const presetId of ['lucas', 'rational-trap', 'golden'] as const) {
				await shell.getByTestId(`gac-preset-${presetId}`).click();
				await expect(playBtn).toHaveAttribute('aria-pressed', 'false');
				hashes.push(await sha256CanvasPixels(page));
			}
			expect(new Set(hashes).size).toBe(3);

			await shell.getByTestId('gac-reset-btn').click();
			await expect(playBtn).toHaveAttribute('aria-pressed', 'false');
			const resetHash = await sha256CanvasPixels(page);
			const stepBtn = shell.getByTestId('gac-step-btn');
			await expect(stepBtn).toBeEnabled();
			await stepBtn.click();
			await expect(playBtn).toHaveAttribute('aria-pressed', 'false');
			const stepHash = await sha256CanvasPixels(page);
			expect(stepHash).not.toBe(resetHash);

			assertCleanRuntime(diagnostics);
		});
	});

	test.describe('Tier 4: Real-World Educational Inquiry Scenarios', () => {
		test('T4.1 Golden Angle (137.508 deg) outperforms half-degree drift and rational trap with Fibonacci parastichy', async ({
			page
		}) => {
			const diagnostics = attachDiagnostics(page);
			const shell = await waitForChamberReady(page);
			await pauseIfPlaying(shell);

			await shell.getByTestId('gac-preset-golden').click();
			await pauseIfPlaying(shell);
			const golden = parseTelemetry(await readTelemetryText(shell));
			expect(golden.angleDeg).toBeGreaterThan(137.4);
			expect(golden.angleDeg).toBeLessThan(137.6);
			expect(isFibonacciNumber(golden.parastichy[0])).toBe(true);
			expect(isFibonacciNumber(golden.parastichy[1])).toBe(true);
			const goldenSvg = await readSpectrumPrimitives(getSpectrumSvg(shell));

			await shell.getByTestId('gac-preset-half-degree-drift').click();
			await pauseIfPlaying(shell);
			const drift = parseTelemetry(await readTelemetryText(shell));
			const driftSvg = await readSpectrumPrimitives(getSpectrumSvg(shell));
			expect(golden.packingScore).toBeGreaterThan(drift.packingScore);
			expect(golden.areaCV).toBeLessThan(drift.areaCV);
			expect(golden.minGap).toBeGreaterThan(drift.minGap);

			await shell.getByTestId('gac-preset-rational-trap').click();
			await pauseIfPlaying(shell);
			const rational = parseTelemetry(await readTelemetryText(shell));
			expect(golden.packingScore).toBeGreaterThan(rational.packingScore);
			expect(golden.areaCV).toBeLessThan(rational.areaCV);
			expect(golden.minGap).toBeGreaterThan(rational.minGap);
			const rationalSvg = await readSpectrumPrimitives(getSpectrumSvg(shell));
			const shiftVsDrift = movedIndicatorShift(goldenSvg.markerXs, driftSvg.markerXs);
			const shiftVsRational = movedIndicatorShift(goldenSvg.markerXs, rationalSvg.markerXs);
			expect(Math.max(shiftVsDrift, shiftVsRational)).toBeGreaterThan(1);

			assertCleanRuntime(diagnostics);
		});

		test('T4.2 Vogel equal-area law eliminates linear core crowding', async ({ page }) => {
			const diagnostics = attachDiagnostics(page);
			const shell = await waitForChamberReady(page);
			await pauseIfPlaying(shell);

			await shell.getByTestId('gac-preset-golden').click();
			await pauseIfPlaying(shell);
			const vogel = parseTelemetry(await readTelemetryText(shell));
			const vogelHash = await sha256CanvasPixels(page);

			await shell.getByTestId('gac-preset-linear-failure').click();
			await pauseIfPlaying(shell);
			const linear = parseTelemetry(await readTelemetryText(shell));
			const linearHash = await sha256CanvasPixels(page);

			expect(linear.areaCV).toBeGreaterThan(vogel.areaCV);
			expect(linear.packingScore).toBeLessThan(vogel.packingScore);
			expect(linearHash).not.toBe(vogelHash);

			assertCleanRuntime(diagnostics);
		});

		test('T4.3 Lucas Angle (99.50 deg) reveals Lucas parastichy secondary optimum', async ({
			page
		}) => {
			const diagnostics = attachDiagnostics(page);
			const shell = await waitForChamberReady(page);
			await pauseIfPlaying(shell);

			await shell.getByTestId('gac-preset-rational-trap').click();
			await pauseIfPlaying(shell);
			const rational = parseTelemetry(await readTelemetryText(shell));

			await shell.getByTestId('gac-preset-lucas').click();
			await pauseIfPlaying(shell);
			const lucas = parseTelemetry(await readTelemetryText(shell));
			const lucasSvg = await readSpectrumPrimitives(getSpectrumSvg(shell));

			expect(lucas.angleDeg).toBeGreaterThan(99.0);
			expect(lucas.angleDeg).toBeLessThan(100.0);
			expect(isLucasNumber(lucas.parastichy[0])).toBe(true);
			expect(isLucasNumber(lucas.parastichy[1])).toBe(true);
			expect(lucas.packingScore).toBeGreaterThan(rational.packingScore);
			expect(lucas.areaCV).toBeLessThan(rational.areaCV);
			expect(lucasSvg.curveSignatures.some((s) => s.length > 20)).toBe(true);
			expect(lucasSvg.distinctMarkerXs.length).toBeGreaterThanOrEqual(2);

			assertCleanRuntime(diagnostics);
		});
	});

	test.describe('Tier 5: Adversarial & Hardening Coverage', () => {
		test('T5.1 tablet viewports (641px-1023px) prevent canvas collapse and keep positive disk clearance under exponential law', async ({
			page
		}) => {
			const diagnostics = attachDiagnostics(page);
			const tabletViewports = [
				{ width: 641, height: 900 },
				{ width: 680, height: 900 },
				{ width: 768, height: 1024 },
				{ width: 962, height: 900 },
				{ width: 1023, height: 900 }
			];

			for (const vp of tabletViewports) {
				await page.setViewportSize(vp);
				const shell = await waitForChamberReady(page, `${ARTICLE_PATH}?motion=reduce`);
				await shell
					.getByTestId('gac-radial-law')
					.getByRole('button', { name: /exponential/i })
					.click();
				await expect(shell.locator('.gac-canvas-badge')).toContainText(/exponential/i);

				await assertNoHorizontalOverflow(page);

				const canvasBox = await shell.getByTestId('gac-canvas').boundingBox();
				expect(canvasBox).not.toBeNull();
				expect(canvasBox!.width).toBeGreaterThanOrEqual(400);

				const clearance = await shell.evaluate((el) => {
					const frame = el.querySelector('.gac-canvas-frame');
					const badge = el.querySelector('.gac-canvas-badge');
					const legend = el.querySelector('.gac-canvas-legend');
					if (!frame || !badge || !legend) return null;
					const fr = frame.getBoundingClientRect();
					const br = badge.getBoundingClientRect();
					const lr = legend.getBoundingClientRect();
					const minDim = Math.min(fr.width, fr.height);
					const diskRadius = 0.43 * minDim;
					const centerY = fr.top + fr.height / 2;
					const diskTop = centerY - diskRadius;
					const diskBottom = centerY + diskRadius;
					return {
						frameW: fr.width,
						frameH: fr.height,
						topClearance: diskTop - br.bottom,
						bottomClearance: lr.top - diskBottom
					};
				});

				expect(clearance).not.toBeNull();
				expect(clearance!.topClearance).toBeGreaterThan(0);
				expect(clearance!.bottomClearance).toBeGreaterThan(0);

				const tabletTargets = await shell
					.locator('button, input[type="range"]')
					.evaluateAll((els) => {
						const undersized: Array<{ label: string; w: number; h: number }> = [];
						for (const el of els) {
							if (
								el.hasAttribute('disabled') ||
								el.getAttribute('aria-disabled') === 'true' ||
								el.closest('[aria-hidden="true"]') ||
								el.closest('details:not([open])')
							) {
								continue;
							}
							const style = getComputedStyle(el);
							if (
								style.display === 'none' ||
								style.visibility === 'hidden' ||
								Number.parseFloat(style.opacity) <= 0.05
							) {
								continue;
							}
							const r = el.getBoundingClientRect();
							if (r.width <= 0 || r.height <= 0) continue;
							if (r.width < 44 || r.height < 44) {
								undersized.push({
									label:
										el.getAttribute('data-testid') ??
										el.getAttribute('aria-label') ??
										el.textContent?.trim() ??
										el.tagName,
									w: r.width,
									h: r.height
								});
							}
						}
						return undersized;
					});
				expect(tabletTargets).toEqual([]);
			}

			assertCleanRuntime(diagnostics);
		});

		test('T5.2 live playback progression, tuning-while-playing sync, IntersectionObserver & visibilitychange pause/resume', async ({
			page
		}) => {
			const diagnostics = attachDiagnostics(page);
			await page.setViewportSize({ width: 1280, height: 800 });
			const shell = await waitForChamberReady(page);
			const playBtn = shell.getByTestId('gac-play-toggle');
			await expect(playBtn).toHaveAttribute('aria-pressed', 'true');

			const readBadgeCounts = async (): Promise<{ drawn: number; total: number }> => {
				const text = (await shell.locator('.gac-canvas-badge').textContent()) ?? '';
				const match = text.match(/N\s*=\s*(\d+)\s*\/\s*(\d+)/u);
				if (!match) throw new Error(`Missing N = X/Y in badge: ${text}`);
				return { drawn: Number(match[1]), total: Number(match[2]) };
			};

			// 1. Live playback advances seed count and mutates canvas pixels
			const initialCounts = await readBadgeCounts();
			const initialHash = await sha256CanvasPixels(page);
			await expect
				.poll(
					async () => {
						const cur = await readBadgeCounts();
						const hash = await sha256CanvasPixels(page);
						return cur.drawn !== initialCounts.drawn && hash !== initialHash;
					},
					{ timeout: 3000 }
				)
				.toBe(true);

			// 2. Tuning a detent while playing pauses playback and preserves full N without snapping back to 28
			await shell.locator('.gac-detent-btn', { hasText: '135°' }).click();
			await expect(playBtn).toHaveAttribute('aria-pressed', 'false');
			await page.waitForTimeout(250);
			const afterDetent = await readBadgeCounts();
			expect(afterDetent.drawn).toBe(afterDetent.total);
			const detentTelemetry = parseTelemetry(await readTelemetryText(shell));
			expect(Math.abs(detentTelemetry.angleDeg - 135)).toBeLessThan(0.05);

			// 3. Clicking spectrum SVG while playing pauses playback and preserves full N
			await playBtn.click();
			await expect(playBtn).toHaveAttribute('aria-pressed', 'true');
			await expect
				.poll(async () => (await readBadgeCounts()).drawn, { timeout: 2000 })
				.toBeLessThan(300);

			const svg = getSpectrumSvg(shell);
			await svg.scrollIntoViewIfNeeded();
			const svgBox = await svg.boundingBox();
			expect(svgBox).not.toBeNull();
			await page.mouse.click(svgBox!.x + svgBox!.width * 0.5, svgBox!.y + svgBox!.height * 0.5);
			await expect(playBtn).toHaveAttribute('aria-pressed', 'false');
			await page.waitForTimeout(250);
			const afterSvg = await readBadgeCounts();
			expect(afterSvg.drawn).toBe(afterSvg.total);

			// 4. Fine nudge while playing also pauses playback and preserves full N
			await playBtn.click();
			await expect(playBtn).toHaveAttribute('aria-pressed', 'true');
			await expect
				.poll(async () => (await readBadgeCounts()).drawn, { timeout: 2000 })
				.toBeLessThan(300);
			await shell.getByTestId('gac-nudge-plus').click();
			await expect(playBtn).toHaveAttribute('aria-pressed', 'false');
			await page.waitForTimeout(250);
			const afterNudge = await readBadgeCounts();
			expect(afterNudge.drawn).toBe(afterNudge.total);

			// 5. IntersectionObserver pauses animation offscreen and resumes when scrolled back
			await playBtn.click();
			await expect(playBtn).toHaveAttribute('aria-pressed', 'true');
			await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
			await page.waitForTimeout(160);
			const offscreenCounts = await readBadgeCounts();
			const offscreenHash = await sha256CanvasPixels(page);
			await page.waitForTimeout(320);
			expect(await readBadgeCounts()).toEqual(offscreenCounts);
			expect(await sha256CanvasPixels(page)).toBe(offscreenHash);

			await shell.getByTestId('gac-canvas').scrollIntoViewIfNeeded();
			await expect
				.poll(async () => (await sha256CanvasPixels(page)) !== offscreenHash, { timeout: 3000 })
				.toBe(true);

			// 6. visibilitychange pauses animation when document.hidden=true and resumes when restored
			await page.evaluate(() => {
				Object.defineProperty(document, 'hidden', {
					configurable: true,
					get: () => true
				});
				document.dispatchEvent(new Event('visibilitychange'));
			});
			await page.waitForTimeout(140);
			const hiddenCounts = await readBadgeCounts();
			const hiddenHash = await sha256CanvasPixels(page);
			await page.waitForTimeout(320);
			expect(await readBadgeCounts()).toEqual(hiddenCounts);
			expect(await sha256CanvasPixels(page)).toBe(hiddenHash);

			await page.evaluate(() => {
				delete (document as unknown as { hidden?: boolean }).hidden;
				document.dispatchEvent(new Event('visibilitychange'));
			});
			await expect
				.poll(async () => (await sha256CanvasPixels(page)) !== hiddenHash, { timeout: 3000 })
				.toBe(true);

			assertCleanRuntime(diagnostics);
		});

		test('T5.3 spectrum window switchers, SVG pointer selection, all 6 convergent detents & <details> disclosure', async ({
			page
		}) => {
			const diagnostics = attachDiagnostics(page);
			await page.setViewportSize({ width: 1280, height: 800 });
			const shell = await waitForChamberReady(page, `${ARTICLE_PATH}?motion=reduce`);

			const windows = [
				{ label: '134°–141°', metaMatch: /134°–141°/u },
				{ label: '96°–103°', metaMatch: /96°–103°/u },
				{ label: '0°–180°', metaMatch: /0°–180°/u }
			] as const;

			const windowGroup = shell.locator('.gac-spectrum-windows');
			for (const win of windows) {
				const btn = windowGroup.getByRole('button', { name: win.label });
				await btn.click();
				await expect(btn).toHaveAttribute('aria-pressed', 'true');
				for (const other of windows) {
					if (other.label !== win.label) {
						await expect(windowGroup.getByRole('button', { name: other.label })).toHaveAttribute(
							'aria-pressed',
							'false'
						);
					}
				}
				await expect(shell.locator('.gac-spectrum-card__meta')).toContainText(win.metaMatch);
			}

			// Click spectrum SVG in 0-180 wide window near midpoint (~90 deg)
			const beforeSvgHash = await sha256CanvasPixels(page);
			const svg = getSpectrumSvg(shell);
			await svg.scrollIntoViewIfNeeded();
			const svgBox = await svg.boundingBox();
			expect(svgBox).not.toBeNull();
			await page.mouse.click(svgBox!.x + svgBox!.width * 0.52, svgBox!.y + svgBox!.height * 0.5);
			const svgTelemetry = parseTelemetry(await readTelemetryText(shell));
			expect(svgTelemetry.angleDeg).toBeGreaterThan(70);
			expect(svgTelemetry.angleDeg).toBeLessThan(110);
			expect(await sha256CanvasPixels(page)).not.toBe(beforeSvgHash);

			// Click all 6 convergent detents
			const detents = [
				{ label: '144°', expectedDeg: 144 },
				{ label: '135°', expectedDeg: 135 },
				{ label: '137.508°', expectedDeg: 137.508 },
				{ label: '137.14°', expectedDeg: 137.143 },
				{ label: '138°', expectedDeg: 138 },
				{ label: '99.50°', expectedDeg: 99.502 }
			] as const;

			const detentHashes: string[] = [];
			for (const d of detents) {
				await shell.locator('.gac-detent-btn').filter({ hasText: d.label }).first().click();
				const tel = parseTelemetry(await readTelemetryText(shell));
				expect(Math.abs(tel.angleDeg - d.expectedDeg)).toBeLessThan(0.05);
				detentHashes.push(await sha256CanvasPixels(page));
			}
			expect(new Set(detentHashes).size).toBe(detents.length);

			// Open <details> ("Equations & Mathematical Notes") and check Axe + mobile overflow
			const details = shell.locator('details.gac-details');
			await details.locator('summary').click();
			await expect(details).toHaveAttribute('open', '');
			await expect(details.locator('.gac-details__body')).toBeVisible();
			await expect(details.locator('.gac-details__body')).toContainText(/Vogel equal-area law/i);

			const axeWhileOpen = await new AxeBuilder({ page }).include(SHELL_SELECTOR).analyze();
			const seriousViolations = axeWhileOpen.violations.filter(
				(v) => v.impact === 'critical' || v.impact === 'serious'
			);
			expect(seriousViolations).toEqual([]);

			await page.setViewportSize({ width: 390, height: 844 });
			await assertNoHorizontalOverflow(page);

			assertCleanRuntime(diagnostics);
		});

		test('T5.4 KaTeX error-free rendering & mobile containment plus /blog/visualizations gallery card & subject filters', async ({
			page
		}) => {
			const diagnostics = attachDiagnostics(page);
			await page.setViewportSize({ width: 390, height: 844 });
			await waitForChamberReady(page, `${ARTICLE_PATH}?motion=reduce`);

			const katexStats = await page.evaluate(() => {
				const katexCount = document.querySelectorAll('.katex').length;
				const katexErrorCount = document.querySelectorAll('.katex-error').length;
				const mathDisplays = Array.from(document.querySelectorAll('.math-display'));
				const overflowingMath = mathDisplays.filter((el) => {
					const r = el.getBoundingClientRect();
					return r.left < -1 || r.right > window.innerWidth + 1;
				}).length;
				return {
					katexCount,
					katexErrorCount,
					mathDisplayCount: mathDisplays.length,
					overflowingMath
				};
			});

			expect(katexStats.katexCount).toBeGreaterThan(20);
			expect(katexStats.katexErrorCount).toBe(0);
			expect(katexStats.mathDisplayCount).toBeGreaterThan(0);
			expect(katexStats.overflowingMath).toBe(0);
			await assertNoHorizontalOverflow(page);

			// Verify /blog/visualizations gallery card and subject filtering
			await page.setViewportSize({ width: 1280, height: 800 });
			await stubLoopbackAnalytics(page);
			const galleryRes = await page.goto('/blog/visualizations', {
				waitUntil: 'domcontentloaded'
			});
			expect(galleryRes?.status()).toBe(200);
			await dismissPrivacyBanner(page);

			const card = page.locator('a[href="/blog/visualizations/the-golden-angle-chamber"]');
			await expect(card).toHaveCount(1);
			await card.scrollIntoViewIfNeeded();
			await expect(card).toBeVisible();

			const cardImg = card.locator('img[src*="the-golden-angle-chamber/social.png"]');
			await expect(cardImg).toBeVisible();
			await expect
				.poll(
					async () =>
						await cardImg.evaluate(
							(img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0
						),
					{ timeout: 5000 }
				)
				.toBe(true);

			const filterGroup = page.locator('[aria-label="Filter experiments by subject"]');
			for (const matchingSubject of [
				'Biology',
				'Mathematics',
				'Scientific Computing',
				'Generative Art'
			]) {
				const btn = filterGroup.getByRole('button', { name: matchingSubject, exact: true });
				await btn.click();
				await expect(btn).toHaveAttribute('aria-pressed', 'true');
				await expect(card).toHaveCount(1);
				await expect(card).toBeVisible();
			}

			for (const nonMatchingSubject of ['Physics', 'Chemistry']) {
				const btn = filterGroup.getByRole('button', { name: nonMatchingSubject, exact: true });
				await btn.click();
				await expect(btn).toHaveAttribute('aria-pressed', 'true');
				await expect(card).toHaveCount(0);
			}

			await filterGroup.getByRole('button', { name: 'All', exact: true }).click();
			await expect(card).toHaveCount(1);

			assertCleanRuntime(diagnostics);
		});
	});
});
