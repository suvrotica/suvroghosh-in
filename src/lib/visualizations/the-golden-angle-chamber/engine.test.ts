import { describe, expect, it } from 'vitest';
import {
	analyzeChamber,
	CHAMBER_PRESETS,
	computeContinuedFraction,
	computePackingSpectrum,
	findNearestConvergent,
	getConvergentMarkers,
	getPresetById,
	GOLDEN_ANGLE_DEG,
	LUCAS_ANGLE_DEG,
	normalizeParams,
	renderPosterRGBA,
	type ChamberAnalysis,
	type RadialLaw
} from './index.ts';

function assertFiniteAnalysis(analysis: ChamberAnalysis): void {
	expect(Number.isFinite(analysis.totalVoronoiArea)).toBe(true);
	expect(Number.isFinite(analysis.diskArea)).toBe(true);
	expect(Number.isFinite(analysis.areaErrorRel)).toBe(true);
	expect(Number.isFinite(analysis.meanCellArea)).toBe(true);
	expect(Number.isFinite(analysis.areaCV)).toBe(true);
	expect(Number.isFinite(analysis.areaMinMaxRatio)).toBe(true);
	expect(Number.isFinite(analysis.minNearestNorm)).toBe(true);
	expect(Number.isFinite(analysis.packingEfficiency)).toBe(true);
	expect(Number.isFinite(analysis.nearestConvergent.angleDeg)).toBe(true);
	expect(Number.isFinite(analysis.nearestConvergent.errorDeg)).toBe(true);

	for (const cell of analysis.seeds) {
		expect(Number.isFinite(cell.x)).toBe(true);
		expect(Number.isFinite(cell.y)).toBe(true);
		expect(Number.isFinite(cell.r)).toBe(true);
		expect(Number.isFinite(cell.theta)).toBe(true);
		expect(Number.isFinite(cell.area)).toBe(true);
		expect(cell.area).toBeGreaterThan(0);
		expect(Number.isFinite(cell.nearestDist)).toBe(true);
		expect(cell.nearestDist).toBeGreaterThan(0);
		expect(cell.polygon.length).toBeGreaterThanOrEqual(3);
	}
}

function isAdjacentPair(a: number, b: number, sequence: readonly number[]): boolean {
	const lo = Math.min(a, b);
	const hi = Math.max(a, b);
	for (let k = 0; k < sequence.length - 1; k++) {
		if (sequence[k] === lo && sequence[k + 1] === hi) {
			return true;
		}
	}
	return false;
}

describe('The Golden Angle Chamber — Pure Engine', () => {
	it('exports exact noble angles and 5 valid presets', () => {
		expect(GOLDEN_ANGLE_DEG).toBeCloseTo(137.50776405003785, 10);
		expect(LUCAS_ANGLE_DEG).toBeCloseTo(99.50155281000757, 10);
		expect(CHAMBER_PRESETS).toHaveLength(5);

		const ids = CHAMBER_PRESETS.map((p) => p.id);
		expect(ids).toEqual([
			'golden',
			'rational-trap',
			'half-degree-drift',
			'linear-failure',
			'lucas'
		]);

		for (const preset of CHAMBER_PRESETS) {
			expect(getPresetById(preset.id)).toEqual(preset);
			expect(preset.takeaway.length).toBeGreaterThan(20);
		}
	});

	it('conserves total bounded-disk Voronoi area (areaErrorRel < 1e-3) with zero NaN and strict determinism', () => {
		for (const preset of CHAMBER_PRESETS) {
			const a1 = analyzeChamber(preset);
			const a2 = analyzeChamber(preset);
			assertFiniteAnalysis(a1);
			expect(a1.areaErrorRel).toBeLessThan(1e-3);
			expect(a1.seeds).toHaveLength(preset.seedCount);
			expect(a1).toEqual(a2);
		}

		const seedCounts = [40, 150, 300, 600];
		const laws: RadialLaw[] = ['vogel', 'linear', 'exponential'];
		for (const seedCount of seedCounts) {
			for (const radialLaw of laws) {
				const analysis = analyzeChamber({
					angleDeg: GOLDEN_ANGLE_DEG,
					seedCount,
					radialLaw,
					diskRadius: 100
				});
				assertFiniteAnalysis(analysis);
				expect(analysis.areaErrorRel).toBeLessThan(1e-3);
				expect(analysis.diskArea).toBeCloseTo(Math.PI * 10000, 6);
			}
		}
	});

	it('enforces the causal radial-law invariant: Vogel keeps annulus cell area uniform while linear and exponential distort core vs rim', () => {
		const vogel = analyzeChamber({
			angleDeg: GOLDEN_ANGLE_DEG,
			seedCount: 300,
			radialLaw: 'vogel'
		});
		const linear = analyzeChamber({
			angleDeg: GOLDEN_ANGLE_DEG,
			seedCount: 300,
			radialLaw: 'linear'
		});
		const exponential = analyzeChamber({
			angleDeg: GOLDEN_ANGLE_DEG,
			seedCount: 300,
			radialLaw: 'exponential'
		});

		const annulusRatio = (a: ChamberAnalysis): number => {
			const q = Math.floor(a.seeds.length * 0.25);
			const innerMean = a.seeds.slice(0, q).reduce((acc, s) => acc + s.area, 0) / q;
			const outerMean = a.seeds.slice(a.seeds.length - q).reduce((acc, s) => acc + s.area, 0) / q;
			return outerMean / innerMean;
		};

		const vogelRatio = annulusRatio(vogel);
		const linearRatio = annulusRatio(linear);
		const expRatio = annulusRatio(exponential);

		expect(vogelRatio).toBeGreaterThan(0.8);
		expect(vogelRatio).toBeLessThan(1.25);
		expect(linearRatio).toBeGreaterThan(3.5);
		expect(expRatio).toBeGreaterThan(8);

		expect(vogel.areaCV).toBeLessThan(0.12);
		expect(linear.areaCV).toBeGreaterThan(0.5);
		expect(exponential.areaCV).toBeGreaterThan(1.1);
		expect(vogel.packingEfficiency).toBeGreaterThan(75);
		expect(linear.packingEfficiency).toBeLessThan(10);
		expect(exponential.packingEfficiency).toBeLessThan(2);
	});

	it('demonstrates Golden Angle packing optimality over rational traps and half-degree drift at N >= 250', () => {
		const eightOverTwentyOne = (360 * 8) / 21;
		for (const seedCount of [250, 300]) {
			const golden = analyzeChamber({
				angleDeg: GOLDEN_ANGLE_DEG,
				seedCount,
				radialLaw: 'vogel'
			});
			const trap135 = analyzeChamber({ angleDeg: 135, seedCount, radialLaw: 'vogel' });
			const trap821 = analyzeChamber({
				angleDeg: eightOverTwentyOne,
				seedCount,
				radialLaw: 'vogel'
			});
			const trap144 = analyzeChamber({ angleDeg: 144, seedCount, radialLaw: 'vogel' });
			const drift138 = analyzeChamber({ angleDeg: 138, seedCount, radialLaw: 'vogel' });

			expect(golden.areaCV).toBeLessThan(trap135.areaCV);
			expect(golden.areaCV).toBeLessThan(trap144.areaCV);
			expect(golden.areaCV).toBeLessThan(drift138.areaCV);

			for (const competitor of [trap135, trap821, trap144, drift138]) {
				expect(golden.minNearestNorm).toBeGreaterThan(competitor.minNearestNorm);
				expect(golden.packingEfficiency).toBeGreaterThan(competitor.packingEfficiency);
			}
		}
	});

	it('detects Fibonacci parastichies at Golden Angle, Lucas parastichies at Lucas Angle, and Rational Spoke Traps', () => {
		const fib = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144];
		const luc = [1, 3, 4, 7, 11, 18, 29, 47, 76, 123];

		for (const seedCount of [40, 80, 120, 180, 250, 300, 450, 600]) {
			const golden = analyzeChamber({
				angleDeg: GOLDEN_ANGLE_DEG,
				seedCount,
				radialLaw: 'vogel'
			});
			expect(isAdjacentPair(golden.parastichy.cwCount, golden.parastichy.ccwCount, fib)).toBe(true);
			expect(golden.parastichy.classification.startsWith('Fibonacci')).toBe(true);
			expect(golden.parastichy.cwChains.length).toBeGreaterThan(0);
			expect(golden.parastichy.ccwChains.length).toBeGreaterThan(0);

			const lucas = analyzeChamber({
				angleDeg: LUCAS_ANGLE_DEG,
				seedCount,
				radialLaw: 'vogel'
			});
			expect(isAdjacentPair(lucas.parastichy.cwCount, lucas.parastichy.ccwCount, luc)).toBe(true);
			expect(lucas.parastichy.classification.startsWith('Lucas')).toBe(true);
		}

		for (const rationalAngle of [135, (360 * 8) / 21, 144]) {
			const trapped = analyzeChamber({
				angleDeg: rationalAngle,
				seedCount: 300,
				radialLaw: 'vogel'
			});
			expect(trapped.parastichy.classification).toContain('Rational Spoke Trap');
			expect(trapped.regimeLabel).toBe('Rational Spoke Trap');
		}
	});

	it('computes continued fractions, packing spectra, and convergent markers accurately', () => {
		const cfGolden = computeContinuedFraction(GOLDEN_ANGLE_DEG);
		expect(cfGolden.continuedFraction).toContain('[0; 2, 1, 1, 1');
		const convGolden = findNearestConvergent(GOLDEN_ANGLE_DEG);
		expect(convGolden.num).toBe(34);
		expect(convGolden.den).toBe(89);
		expect(convGolden.errorDeg).toBeLessThan(0.03);

		const conv135 = findNearestConvergent(135);
		expect(conv135.num).toBe(3);
		expect(conv135.den).toBe(8);
		expect(conv135.errorDeg).toBe(0);
		expect(conv135.continuedFraction).toBe('[0; 2, 1, 2]');

		const convLucas = findNearestConvergent(LUCAS_ANGLE_DEG);
		expect(convLucas.num).toBe(21);
		expect(convLucas.den).toBe(76);
		expect(convLucas.errorDeg).toBeLessThan(0.03);

		const spectrum = computePackingSpectrum(134, 141, 0.25, 300, 'vogel');
		expect(spectrum.length).toBe(29);
		expect(spectrum[0].angleDeg).toBe(134);
		expect(spectrum[spectrum.length - 1].angleDeg).toBe(141);

		const peak = spectrum.reduce((best, s) =>
			s.packingEfficiency > best.packingEfficiency ? s : best
		);
		expect(Math.abs(peak.angleDeg - GOLDEN_ANGLE_DEG)).toBeLessThan(0.3);
		expect(peak.packingEfficiency).toBeGreaterThan(75);

		const at135 = spectrum.find((s) => Math.abs(s.angleDeg - 135) < 1e-6);
		expect(at135).toBeDefined();
		expect(at135!.packingEfficiency).toBeLessThan(15);

		const markers = getConvergentMarkers(134, 141, 21);
		const labels = markers.map((m) => m.label);
		expect(labels).toContain('3/8');
		expect(labels).toContain('8/21');
		expect(labels).toContain('5/13');
	});

	it('renders deterministic RGBA buffers across all 5 presets with alpha=255 and visible contrast', () => {
		const width = 240;
		const height = 135;

		for (const preset of CHAMBER_PRESETS) {
			const buf1 = renderPosterRGBA(width, height, preset);
			const buf2 = renderPosterRGBA(width, height, preset);

			expect(buf1).toBeInstanceOf(Uint8ClampedArray);
			expect(buf1.length).toBe(width * height * 4);

			let minLum = 255;
			let maxLum = 0;
			let hasInvalidChannel = false;
			let hasNonOpaqueAlpha = false;
			let byteMismatchCount = 0;

			for (let i = 0; i < buf1.length; i += 4) {
				const r = buf1[i];
				const g = buf1[i + 1];
				const b = buf1[i + 2];
				const a = buf1[i + 3];
				if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) {
					hasInvalidChannel = true;
				}
				if (a !== 255) {
					hasNonOpaqueAlpha = true;
				}
				if (r !== buf2[i] || g !== buf2[i + 1] || b !== buf2[i + 2] || a !== buf2[i + 3]) {
					byteMismatchCount++;
				}
				const lum = 0.299 * r + 0.587 * g + 0.114 * b;
				if (lum < minLum) minLum = lum;
				if (lum > maxLum) maxLum = lum;
			}

			expect(hasInvalidChannel).toBe(false);
			expect(hasNonOpaqueAlpha).toBe(false);
			expect(byteMismatchCount).toBe(0);
			expect(maxLum - minLum).toBeGreaterThan(120);
		}
	});

	it('avoids float64 drift in continued fractions, finds semiconvergents, classifies small-N noble regimes, and caps extreme spectrum sweeps', () => {
		const cf1361 = computeContinuedFraction(136.1);
		expect(cf1361.continuedFraction).toBe('[0; 2, 1, 1, 1, 4, 2, 21, 2]');
		expect(cf1361.terms.every((t) => t <= 1000)).toBe(true);

		const cf205 = computeContinuedFraction(2.05);
		expect(cf205.continuedFraction).toBe('[0; 175, 1, 1, 1, 1, 3, 2]');
		expect(cf205.terms.every((t) => t <= 1000)).toBe(true);

		expect(computeContinuedFraction(0.5).continuedFraction).toBe('[0; 720]');
		expect(computeContinuedFraction(137.507764).continuedFraction).toBe(
			'[0; 2, 1, 1, 1, 1, 1, 1, 1, 1, …]'
		);
		expect(computeContinuedFraction(99.501553).continuedFraction).toBe(
			'[0; 3, 1, 1, 1, 1, 1, 1, 1, 1, …]'
		);

		const conv1375 = findNearestConvergent(137.5);
		expect(conv1375.num).toBe(34);
		expect(conv1375.den).toBe(89);
		expect(conv1375.errorDeg).toBeLessThan(0.03);

		const conv399 = findNearestConvergent(3.99);
		expect(conv399.num).toBe(1);
		expect(conv399.den).toBe(89);

		expect(findNearestConvergent(138)).toMatchObject({ num: 23, den: 60 });
		expect(findNearestConvergent(144)).toMatchObject({ num: 2, den: 5 });
		expect(findNearestConvergent(137.1429)).toMatchObject({ num: 8, den: 21 });

		for (const seedCount of [40, 60, 100, 300, 600]) {
			expect(
				analyzeChamber({ angleDeg: GOLDEN_ANGLE_DEG, seedCount, radialLaw: 'vogel' }).regimeLabel
			).toBe('Optimal Noble Packing');
			expect(
				analyzeChamber({ angleDeg: LUCAS_ANGLE_DEG, seedCount, radialLaw: 'vogel' }).regimeLabel
			).toBe('Optimal Noble Packing');
		}

		expect(analyzeChamber({ angleDeg: 138, seedCount: 40, radialLaw: 'vogel' }).regimeLabel).toBe(
			'Drifted Quasi-Spiral'
		);
		expect(analyzeChamber({ angleDeg: 138, seedCount: 300, radialLaw: 'vogel' }).regimeLabel).toBe(
			'Rational Spoke Trap'
		);
		expect(analyzeChamber({ angleDeg: 137.8, seedCount: 40, radialLaw: 'vogel' }).regimeLabel).toBe(
			'Drifted Quasi-Spiral'
		);
		expect(analyzeChamber({ angleDeg: 111.1, seedCount: 40, radialLaw: 'vogel' }).regimeLabel).toBe(
			'Drifted Quasi-Spiral'
		);

		const capped = computePackingSpectrum(0, 1e6, 0.01, 40, 'vogel');
		expect(capped.length).toBeLessThanOrEqual(4001);
		expect(capped[0].angleDeg).toBe(0);
		expect(capped[capped.length - 1].angleDeg).toBe(1e6);
	});

	it('Tier 5: sanitizes non-finite, wraparound, out-of-range seedCount, and extreme diskRadius inputs in normalizeParams & analyzeChamber', () => {
		const nonFinite = normalizeParams({
			angleDeg: Number.NaN,
			seedCount: Number.POSITIVE_INFINITY,
			diskRadius: Number.NEGATIVE_INFINITY,
			radialLaw: 'invalid' as unknown as RadialLaw
		});
		expect(nonFinite.angleDeg).toBeCloseTo(GOLDEN_ANGLE_DEG, 10);
		expect(nonFinite.seedCount).toBe(300);
		expect(nonFinite.diskRadius).toBe(1);
		expect(nonFinite.radialLaw).toBe('vogel');

		const nonFiniteAnalysis = analyzeChamber({
			angleDeg: Number.POSITIVE_INFINITY,
			seedCount: Number.NaN,
			diskRadius: -10
		});
		assertFiniteAnalysis(nonFiniteAnalysis);
		expect(nonFiniteAnalysis.areaErrorRel).toBeLessThan(1e-3);

		const negGolden = analyzeChamber({
			angleDeg: -GOLDEN_ANGLE_DEG,
			seedCount: 150,
			radialLaw: 'vogel'
		});
		const mirrorGolden = analyzeChamber({
			angleDeg: 360 - GOLDEN_ANGLE_DEG,
			seedCount: 150,
			radialLaw: 'vogel'
		});
		assertFiniteAnalysis(negGolden);
		assertFiniteAnalysis(mirrorGolden);
		expect(negGolden.params.angleDeg).toBeCloseTo(360 - GOLDEN_ANGLE_DEG, 10);
		expect(negGolden.areaErrorRel).toBeLessThan(1e-3);
		expect(negGolden.areaCV).toBeCloseTo(mirrorGolden.areaCV, 10);
		expect(negGolden.packingEfficiency).toBeCloseTo(mirrorGolden.packingEfficiency, 10);

		for (const boundaryAngle of [0, 180, 360, 720 + GOLDEN_ANGLE_DEG]) {
			const res = analyzeChamber({
				angleDeg: boundaryAngle,
				seedCount: 80,
				radialLaw: 'vogel'
			});
			assertFiniteAnalysis(res);
			expect(res.areaErrorRel).toBeLessThan(1e-3);
		}

		const minSeeds = analyzeChamber({ angleDeg: GOLDEN_ANGLE_DEG, seedCount: 1 });
		expect(minSeeds.seeds).toHaveLength(4);
		assertFiniteAnalysis(minSeeds);
		expect(minSeeds.areaErrorRel).toBeLessThan(1e-3);

		const clampedLow = analyzeChamber({ angleDeg: GOLDEN_ANGLE_DEG, seedCount: 4 });
		expect(clampedLow.seeds).toHaveLength(4);
		assertFiniteAnalysis(clampedLow);
		expect(clampedLow.areaErrorRel).toBeLessThan(1e-3);

		const maxSeeds = analyzeChamber({ angleDeg: GOLDEN_ANGLE_DEG, seedCount: 1500 });
		expect(maxSeeds.seeds).toHaveLength(1000);
		assertFiniteAnalysis(maxSeeds);
		expect(maxSeeds.areaErrorRel).toBeLessThan(1e-3);

		const exactMax = analyzeChamber({ angleDeg: GOLDEN_ANGLE_DEG, seedCount: 1000 });
		expect(exactMax.seeds).toHaveLength(1000);
		assertFiniteAnalysis(exactMax);
		expect(exactMax.areaErrorRel).toBeLessThan(1e-3);

		for (const radius of [1e-4, 1e4]) {
			const extremeR = analyzeChamber({
				angleDeg: GOLDEN_ANGLE_DEG,
				seedCount: 120,
				diskRadius: radius
			});
			assertFiniteAnalysis(extremeR);
			expect(extremeR.diskArea).toBeCloseTo(Math.PI * radius * radius, radius > 1 ? 0 : 12);
			expect(extremeR.areaErrorRel).toBeLessThan(1e-3);
		}
	});

	it('Tier 5: handles computePackingSpectrum degenerate bounds and renderPosterRGBA minimal/disabled-overlay inputs', () => {
		const single = computePackingSpectrum(137.5, 137.5, 0.1, 60, 'vogel');
		expect(single).toHaveLength(1);
		expect(single[0].angleDeg).toBe(137.5);
		expect(Number.isFinite(single[0].areaCV)).toBe(true);
		expect(Number.isFinite(single[0].packingEfficiency)).toBe(true);

		const reversed = computePackingSpectrum(141, 134, 1, 60, 'vogel');
		expect(reversed.length).toBe(8);
		expect(reversed[0].angleDeg).toBe(134);
		expect(reversed[reversed.length - 1].angleDeg).toBe(141);
		for (const s of reversed) {
			expect(Number.isFinite(s.areaCV)).toBe(true);
			expect(Number.isFinite(s.minNearestNorm)).toBe(true);
			expect(Number.isFinite(s.packingEfficiency)).toBe(true);
		}

		const nanBounds = computePackingSpectrum(
			Number.NaN,
			Number.NaN,
			Number.NaN,
			Number.NaN,
			'vogel'
		);
		expect(nanBounds.length).toBeGreaterThan(100);
		expect(nanBounds[0].angleDeg).toBe(134);
		expect(nanBounds[nanBounds.length - 1].angleDeg).toBe(141);
		for (const s of nanBounds) {
			expect(Number.isFinite(s.packingEfficiency)).toBe(true);
		}

		const weirdCases: Array<{ w: number; h: number; expectedLen: number }> = [
			{ w: 1, h: 1, expectedLen: 4 },
			{ w: 0, h: 0, expectedLen: 4 },
			{ w: -10, h: 50, expectedLen: 1 * 50 * 4 },
			{ w: Number.NaN, h: 20, expectedLen: 1200 * 20 * 4 },
			{ w: 20, h: Number.NaN, expectedLen: 20 * 630 * 4 }
		];
		for (const tc of weirdCases) {
			const buf = renderPosterRGBA(tc.w, tc.h, { angleDeg: GOLDEN_ANGLE_DEG, seedCount: 80 });
			expect(buf.length).toBe(tc.expectedLen);
			for (let i = 0; i < buf.length; i += 4) {
				expect(Number.isFinite(buf[i])).toBe(true);
				expect(Number.isFinite(buf[i + 1])).toBe(true);
				expect(Number.isFinite(buf[i + 2])).toBe(true);
				expect(buf[i + 3]).toBe(255);
			}
		}

		const noOverlays = renderPosterRGBA(120, 80, {
			angleDeg: GOLDEN_ANGLE_DEG,
			seedCount: 120,
			showVoronoi: false,
			showParastichy: false
		});
		expect(noOverlays.length).toBe(120 * 80 * 4);
		let minLum = 255;
		let maxLum = 0;
		for (let i = 0; i < noOverlays.length; i += 4) {
			expect(noOverlays[i + 3]).toBe(255);
			const lum = 0.299 * noOverlays[i] + 0.587 * noOverlays[i + 1] + 0.114 * noOverlays[i + 2];
			if (lum < minLum) minLum = lum;
			if (lum > maxLum) maxLum = lum;
		}
		expect(maxLum - minLum).toBeGreaterThan(80);
	});

	it('Tier 5: brute-force Farey optimality check across 0°–360° (0.05° step) for findNearestConvergent and computeContinuedFraction', () => {
		const maxDen = 89;
		const fareyAngles: Array<{ num: number; den: number; deg: number }> = [
			{ num: 0, den: 1, deg: 0 }
		];
		const gcd = (a: number, b: number): number => {
			let x = a;
			let y = b;
			while (y !== 0) {
				const t = x % y;
				x = y;
				y = t;
			}
			return x;
		};
		for (let den = 1; den <= maxDen; den++) {
			for (let num = 1; num <= den; num++) {
				if (gcd(num, den) === 1) {
					fareyAngles.push({ num, den, deg: (num / den) * 360 });
				}
			}
		}

		for (let step = 0; step <= 7200; step++) {
			const deg = Number((step * 0.05).toFixed(2));
			const conv = findNearestConvergent(deg, maxDen);
			expect(conv.den).toBeGreaterThanOrEqual(1);
			expect(conv.den).toBeLessThanOrEqual(maxDen);
			expect(Number.isFinite(conv.errorDeg)).toBe(true);

			const normDeg = deg >= 360 - 1e-9 || deg < 1e-9 ? 0 : deg;
			let bruteMinErr = Infinity;
			let bruteBestDen = maxDen + 1;
			for (let i = 0; i < fareyAngles.length; i++) {
				const f = fareyAngles[i];
				const err = Math.abs(normDeg - f.deg);
				if (
					err < bruteMinErr - 1e-12 ||
					(Math.abs(err - bruteMinErr) <= 1e-12 && f.den < bruteBestDen)
				) {
					bruteMinErr = err;
					bruteBestDen = f.den;
				}
			}

			expect(Math.abs(conv.errorDeg - bruteMinErr)).toBeLessThan(1e-9);
			expect(conv.den).toBe(bruteBestDen);

			if (step % 20 === 0) {
				const cf = computeContinuedFraction(deg);
				expect(cf.terms.length).toBeGreaterThanOrEqual(1);
				expect(cf.terms[0]).toBe(0);
				expect(cf.continuedFraction.startsWith('[0')).toBe(true);
				expect(cf.terms.every((t) => Number.isFinite(t) && t >= 0)).toBe(true);
			}
		}
	});
});
