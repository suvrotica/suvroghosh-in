import { generateSeeds, normalizeParams } from './phyllotaxis.ts';
import type { RadialLaw, RationalMarker, SpectrumSample } from './types.ts';
import { computeVoronoiTessellation } from './voronoi.ts';

function gcd(a: number, b: number): number {
	let x = Math.abs(a);
	let y = Math.abs(b);
	while (y !== 0) {
		const t = x % y;
		x = y;
		y = t;
	}
	return x;
}

const MAX_SPECTRUM_STEPS = 4000;

export function computePackingSpectrum(
	minDeg: number,
	maxDeg: number,
	stepDeg: number,
	seedCount: number,
	radialLaw: RadialLaw
): SpectrumSample[] {
	let lo = Number.isFinite(minDeg) ? minDeg : 134;
	let hi = Number.isFinite(maxDeg) ? maxDeg : 141;
	if (hi < lo) {
		const tmp = lo;
		lo = hi;
		hi = tmp;
	}

	const baseStep = Number.isFinite(stepDeg) && stepDeg >= 0.01 ? stepDeg : 0.01;
	const span = hi - lo;
	const step = span / baseStep > MAX_SPECTRUM_STEPS ? span / MAX_SPECTRUM_STEPS : baseStep;
	const stepsCount = Math.min(MAX_SPECTRUM_STEPS, Math.floor(span / step + 1e-9));
	const samples: SpectrumSample[] = new Array(stepsCount + 1);

	for (let k = 0; k <= stepsCount; k++) {
		const rawAngle = lo + k * step;
		const angleDeg =
			k === stepsCount && Math.abs(rawAngle - hi) <= 1e-6 * Math.max(1, Math.abs(hi))
				? hi
				: Math.min(hi, Number(rawAngle.toFixed(6)));

		const params = normalizeParams({
			angleDeg,
			seedCount,
			radialLaw,
			diskRadius: 1
		});
		const seeds = generateSeeds(params);
		const vor = computeVoronoiTessellation(seeds, params.diskRadius, {
			includePolygons: false,
			includeEdges: false
		});

		samples[k] = {
			angleDeg,
			areaCV: vor.areaCV,
			minNearestNorm: vor.minNearestNorm,
			packingEfficiency: vor.packingEfficiency
		};
	}

	return samples;
}

export function getConvergentMarkers(
	minDeg: number,
	maxDeg: number,
	maxDen = 34
): RationalMarker[] {
	let lo = Number.isFinite(minDeg) ? minDeg : 0;
	let hi = Number.isFinite(maxDeg) ? maxDeg : 180;
	if (hi < lo) {
		const tmp = lo;
		lo = hi;
		hi = tmp;
	}

	const denLimit = Math.max(1, Math.floor(maxDen));
	const markers: RationalMarker[] = [];

	for (let den = 1; den <= denLimit; den++) {
		const numStart = Math.max(0, Math.ceil((lo / 360) * den - 1e-9));
		const numEnd = Math.min(den, Math.floor((hi / 360) * den + 1e-9));
		for (let num = numStart; num <= numEnd; num++) {
			if (num === 0 && den !== 1) continue;
			if (num === den && den !== 1) continue;
			if (gcd(num, den) !== 1) continue;
			const angleDeg = (num / den) * 360;
			if (angleDeg >= lo - 1e-9 && angleDeg <= hi + 1e-9) {
				markers.push({
					num,
					den,
					angleDeg,
					label: `${num}/${den}`
				});
			}
		}
	}

	markers.sort((a, b) => a.angleDeg - b.angleDeg || a.den - b.den);
	return markers;
}
