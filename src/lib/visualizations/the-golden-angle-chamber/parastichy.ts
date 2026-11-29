import type { ParastichyResult, SeedPlacement, VoronoiEdge } from './types.ts';

const FIBONACCI_SEQUENCE = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377];
const LUCAS_SEQUENCE = [1, 3, 4, 7, 11, 18, 29, 47, 76, 123, 199, 322];
const RADIAL_THETA_TOL_RAD = 1e-3;

interface BucketStat {
	count: number;
	totalLength: number;
}

function addBucket(hist: Map<number, BucketStat>, diff: number, length: number): void {
	const existing = hist.get(diff);
	if (existing) {
		existing.count += 1;
		existing.totalLength += length;
	} else {
		hist.set(diff, { count: 1, totalLength: length });
	}
}

function pickDominantDiff(hist: Map<number, BucketStat>): { diff: number; count: number } {
	let bestDiff = 0;
	let bestCount = 0;
	let bestLen = -1;

	for (const [diff, stat] of hist.entries()) {
		if (
			stat.count > bestCount ||
			(stat.count === bestCount && stat.totalLength > bestLen + 1e-12) ||
			(stat.count === bestCount && Math.abs(stat.totalLength - bestLen) <= 1e-12 && diff < bestDiff)
		) {
			bestDiff = diff;
			bestCount = stat.count;
			bestLen = stat.totalLength;
		}
	}

	return { diff: bestDiff, count: bestCount };
}

function buildChains(step: number, seedCount: number): number[][] {
	if (step <= 0 || seedCount < 2) return [];
	const chains: number[][] = [];
	for (let start = 0; start < step; start++) {
		const chain: number[] = [];
		for (let idx = start; idx < seedCount; idx += step) {
			chain.push(idx);
		}
		if (chain.length >= 2) {
			chains.push(chain);
		}
	}
	return chains;
}

function isAdjacentInSequence(a: number, b: number, seq: readonly number[]): boolean {
	if (a <= 0 || b <= 0 || a === b) return false;
	const lo = Math.min(a, b);
	const hi = Math.max(a, b);
	for (let k = 0; k < seq.length - 1; k++) {
		if (seq[k] === lo && seq[k + 1] === hi) {
			return true;
		}
	}
	return false;
}

export function detectParastichies(
	seeds: readonly SeedPlacement[],
	edges: readonly VoronoiEdge[]
): ParastichyResult {
	const n = seeds.length;
	if (n < 2 || edges.length === 0) {
		return {
			cwCount: 0,
			ccwCount: 0,
			cwChains: [],
			ccwChains: [],
			classification: 'Degenerate Radial Alignment'
		};
	}

	const minIdx = n < 30 ? 0 : Math.floor(0.45 * n);
	const cwHist = new Map<number, BucketStat>();
	const ccwHist = new Map<number, BucketStat>();
	const radHist = new Map<number, BucketStat>();

	for (let k = 0; k < edges.length; k++) {
		const edge = edges[k];
		if (edge.i < minIdx || edge.j <= edge.i) continue;

		const diff = edge.j - edge.i;
		const dThetaRaw = seeds[edge.j].theta - seeds[edge.i].theta;
		const dTheta = Math.atan2(Math.sin(dThetaRaw), Math.cos(dThetaRaw));

		if (Math.abs(dTheta) < RADIAL_THETA_TOL_RAD) {
			addBucket(radHist, diff, edge.length);
		} else if (dTheta >= RADIAL_THETA_TOL_RAD) {
			addBucket(ccwHist, diff, edge.length);
		} else {
			addBucket(cwHist, diff, edge.length);
		}
	}

	const cwBest = pickDominantDiff(cwHist);
	const ccwBest = pickDominantDiff(ccwHist);
	const radBest = pickDominantDiff(radHist);

	const cwCount = cwBest.diff;
	const ccwCount = ccwBest.diff;
	const radCount = radBest.diff;

	const cwChains = buildChains(cwCount, n);
	const ccwChains = buildChains(ccwCount, n);

	let classification: string;
	if (radCount > 0 && radBest.count >= 0.35 * Math.max(cwBest.count, ccwBest.count, 1)) {
		classification = `Rational Spoke Trap (${radCount} spokes; ${cwCount} CW / ${ccwCount} CCW)`;
	} else if (isAdjacentInSequence(cwCount, ccwCount, FIBONACCI_SEQUENCE)) {
		const lo = Math.min(cwCount, ccwCount);
		const hi = Math.max(cwCount, ccwCount);
		classification = `Fibonacci (${lo}, ${hi})`;
	} else if (isAdjacentInSequence(cwCount, ccwCount, LUCAS_SEQUENCE)) {
		const lo = Math.min(cwCount, ccwCount);
		const hi = Math.max(cwCount, ccwCount);
		classification = `Lucas (${lo}, ${hi})`;
	} else if (cwCount === 0 && ccwCount === 0) {
		classification = 'Degenerate Radial Alignment';
	} else {
		classification = `Mixed Spiral (${cwCount} CW / ${ccwCount} CCW)`;
	}

	return {
		cwCount,
		ccwCount,
		cwChains,
		ccwChains,
		classification
	};
}
