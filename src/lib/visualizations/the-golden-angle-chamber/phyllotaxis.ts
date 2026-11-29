import {
	DEFAULT_CHAMBER_PARAMS,
	type ChamberParams,
	type ConvergentInfo,
	type RadialLaw,
	type SeedPlacement
} from './types.ts';

const EXP_BETA = 2.8;
const EXP_DENOM = Math.exp(EXP_BETA) - 1;
const TWO_PI = 2 * Math.PI;

function isValidRadialLaw(value: unknown): value is RadialLaw {
	return value === 'vogel' || value === 'linear' || value === 'exponential';
}

export function normalizeParams(params: Partial<ChamberParams> = {}): ChamberParams {
	const rawAngle = params.angleDeg;
	const wrappedAngle =
		typeof rawAngle === 'number' && Number.isFinite(rawAngle)
			? ((rawAngle % 360) + 360) % 360
			: DEFAULT_CHAMBER_PARAMS.angleDeg;

	const rawCount = params.seedCount;
	const seedCount =
		typeof rawCount === 'number' && Number.isFinite(rawCount)
			? Math.max(4, Math.min(1000, Math.round(rawCount)))
			: DEFAULT_CHAMBER_PARAMS.seedCount;

	const radialLaw = isValidRadialLaw(params.radialLaw)
		? params.radialLaw
		: DEFAULT_CHAMBER_PARAMS.radialLaw;

	const showVoronoi =
		typeof params.showVoronoi === 'boolean'
			? params.showVoronoi
			: DEFAULT_CHAMBER_PARAMS.showVoronoi;

	const showParastichy =
		typeof params.showParastichy === 'boolean'
			? params.showParastichy
			: DEFAULT_CHAMBER_PARAMS.showParastichy;

	const rawRadius = params.diskRadius;
	const diskRadius =
		typeof rawRadius === 'number' && Number.isFinite(rawRadius) && rawRadius > 0
			? rawRadius
			: DEFAULT_CHAMBER_PARAMS.diskRadius;

	return {
		angleDeg: wrappedAngle,
		seedCount,
		radialLaw,
		showVoronoi,
		showParastichy,
		diskRadius
	};
}

export function generateSeeds(params: ChamberParams): SeedPlacement[] {
	const { angleDeg, seedCount, radialLaw, diskRadius } = params;
	const angleRad = (angleDeg * Math.PI) / 180;
	const seeds: SeedPlacement[] = new Array(seedCount);

	for (let n = 0; n < seedCount; n++) {
		const u = (n + 0.5) / seedCount;
		let r: number;
		if (radialLaw === 'vogel') {
			r = diskRadius * Math.sqrt(u);
		} else if (radialLaw === 'linear') {
			r = diskRadius * u;
		} else {
			r = diskRadius * ((Math.exp(EXP_BETA * u) - 1) / EXP_DENOM);
		}

		const thetaRaw = n * angleRad;
		const theta = ((thetaRaw % TWO_PI) + TWO_PI) % TWO_PI;
		seeds[n] = {
			index: n,
			x: r * Math.cos(thetaRaw),
			y: r * Math.sin(thetaRaw),
			r,
			theta
		};
	}

	return seeds;
}

export interface ContinuedFractionExpansion {
	terms: number[];
	convergents: Array<{ num: number; den: number }>;
	continuedFraction: string;
}

export function computeContinuedFraction(
	angleDeg: number,
	maxTerms = 12
): ContinuedFractionExpansion {
	const normDeg = Number.isFinite(angleDeg) ? ((angleDeg % 360) + 360) % 360 : 0;

	if (normDeg < 1e-9 || 360 - normDeg < 1e-9) {
		return {
			terms: [0],
			convergents: [{ num: 0, den: 1 }],
			continuedFraction: '[0]'
		};
	}

	const x = normDeg / 360;
	const terms: number[] = [0];
	const convergents: Array<{ num: number; den: number }> = [{ num: 0, den: 1 }];

	let pPrev2 = 1;
	let pPrev = 0;
	let qPrev2 = 0;
	let qPrev = 1;
	let rem = x;
	let terminated = false;

	for (let step = 0; step < maxTerms; step++) {
		if (rem < 1e-10) {
			terminated = true;
			break;
		}
		const inv = 1 / rem;
		const nearestInt = Math.round(inv);
		if (Math.abs(inv - nearestInt) < 1e-9) {
			const a = nearestInt;
			if (a > 10000 && Math.abs(x - pPrev / qPrev) < 1e-10) {
				terminated = true;
				break;
			}
			const p = a * pPrev + pPrev2;
			const q = a * qPrev + qPrev2;
			terms.push(a);
			convergents.push({ num: p, den: q });
			terminated = true;
			break;
		}

		const a = Math.floor(inv);
		if (a > 10000 && Math.abs(x - pPrev / qPrev) < 1e-10) {
			terminated = true;
			break;
		}

		const p = a * pPrev + pPrev2;
		const q = a * qPrev + qPrev2;
		terms.push(a);
		convergents.push({ num: p, den: q });

		if (Math.abs(x - p / q) < 1e-11) {
			terminated = true;
			break;
		}

		pPrev2 = pPrev;
		pPrev = p;
		qPrev2 = qPrev;
		qPrev = q;
		rem = inv - a;

		if (q > 10000 || rem < 1e-10) {
			if (rem < 1e-10) {
				terminated = true;
			}
			break;
		}
	}

	if (terminated && terms.length > 2 && terms[terms.length - 1] === 1) {
		terms[terms.length - 2] += 1;
		terms.pop();
		if (convergents.length >= 2) {
			convergents.splice(convergents.length - 2, 1);
		}
	}

	const displayTerms = terms.slice(1, 10);
	const truncated = !terminated || terms.length > 10;
	const suffix = truncated ? ', …' : '';
	const continuedFraction =
		displayTerms.length > 0 ? `[0; ${displayTerms.join(', ')}${suffix}]` : '[0]';

	return {
		terms,
		convergents,
		continuedFraction
	};
}

export function findNearestConvergent(angleDeg: number, maxDen = 89): ConvergentInfo {
	const normDeg = Number.isFinite(angleDeg) ? ((angleDeg % 360) + 360) % 360 : 0;

	if (normDeg < 1e-9 || 360 - normDeg < 1e-9) {
		return {
			num: 0,
			den: 1,
			angleDeg: 0,
			errorDeg: 0,
			continuedFraction: '[0]'
		};
	}

	const denLimit = Math.max(1, Math.floor(maxDen));
	const { terms, continuedFraction } = computeContinuedFraction(normDeg, 20);
	const candidates: Array<{ num: number; den: number }> = [{ num: 0, den: 1 }];

	let pPrev2 = 1;
	let pPrev = 0;
	let qPrev2 = 0;
	let qPrev = 1;

	for (let i = 1; i < terms.length; i++) {
		const a = terms[i];
		for (let k = 1; k < a; k++) {
			const semiP = k * pPrev + pPrev2;
			const semiQ = k * qPrev + qPrev2;
			if (semiQ > denLimit) {
				break;
			}
			candidates.push({ num: semiP, den: semiQ });
		}

		const p = a * pPrev + pPrev2;
		const q = a * qPrev + qPrev2;
		if (q > denLimit) {
			break;
		}
		candidates.push({ num: p, den: q });

		pPrev2 = pPrev;
		pPrev = p;
		qPrev2 = qPrev;
		qPrev = q;
	}

	if (normDeg > 180) {
		candidates.push({ num: 1, den: 1 });
	}

	let best = candidates[0];
	let bestError = Math.abs(normDeg - (best.num / best.den) * 360);

	for (let i = 1; i < candidates.length; i++) {
		const cand = candidates[i];
		const candAngle = (cand.num / cand.den) * 360;
		const err = Math.abs(normDeg - candAngle);
		if (err < bestError - 1e-12 || (Math.abs(err - bestError) <= 1e-12 && cand.den < best.den)) {
			best = cand;
			bestError = err;
		}
	}

	return {
		num: best.num,
		den: best.den,
		angleDeg: (best.num / best.den) * 360,
		errorDeg: bestError,
		continuedFraction
	};
}
