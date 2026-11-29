import type { Point2D, SeedCell, SeedPlacement, VoronoiEdge } from './types.ts';

interface PolyVertex {
	x: number;
	y: number;
	edgeId: number;
}

export interface VoronoiOptions {
	includePolygons?: boolean;
	includeEdges?: boolean;
}

export interface VoronoiTessellation {
	cells: SeedCell[];
	edges: VoronoiEdge[];
	totalVoronoiArea: number;
	diskArea: number;
	areaErrorRel: number;
	meanCellArea: number;
	areaCV: number;
	areaMinMaxRatio: number;
	minNearestNorm: number;
	packingEfficiency: number;
}

const DISK_POLYGON_SIDES = 96;

function buildBaseDiskPolygon(radius: number): PolyVertex[] {
	const poly: PolyVertex[] = new Array(DISK_POLYGON_SIDES);
	for (let k = 0; k < DISK_POLYGON_SIDES; k++) {
		const angle = (2 * Math.PI * k) / DISK_POLYGON_SIDES;
		poly[k] = {
			x: radius * Math.cos(angle),
			y: radius * Math.sin(angle),
			edgeId: -1
		};
	}
	return poly;
}

function clipPolygonHalfPlane(
	poly: PolyVertex[],
	px: number,
	py: number,
	qx: number,
	qy: number,
	qIdx: number,
	epsDistSq: number,
	dedupDistSq: number,
	minLenSq: number
): PolyVertex[] {
	const len = poly.length;
	if (len < 3) return poly;

	const nx = qx - px;
	const ny = qy - py;
	const nn = nx * nx + ny * ny;
	if (nn < minLenSq) return poly;

	const halfLenSq = 0.5 * nn;
	const dists = new Array<number>(len);
	let anyOutside = false;

	for (let k = 0; k < len; k++) {
		const v = poly[k];
		const d = (v.x - px) * nx + (v.y - py) * ny - halfLenSq;
		dists[k] = d;
		if (d > epsDistSq) {
			anyOutside = true;
		}
	}

	if (!anyOutside) {
		return poly;
	}

	const out: PolyVertex[] = [];
	for (let k = 0; k < len; k++) {
		const nextIdx = k + 1 < len ? k + 1 : 0;
		const a = poly[k];
		const b = poly[nextIdx];
		const da = dists[k];
		const db = dists[nextIdx];
		const inA = da <= epsDistSq;
		const inB = db <= epsDistSq;

		if (inA && inB) {
			out.push(a);
		} else if (inA && !inB) {
			out.push(a);
			const denom = da - db;
			const rawT = denom !== 0 ? da / denom : 0;
			const t = rawT < 0 ? 0 : rawT > 1 ? 1 : rawT;
			out.push({
				x: a.x + t * (b.x - a.x),
				y: a.y + t * (b.y - a.y),
				edgeId: qIdx
			});
		} else if (!inA && inB) {
			const denom = da - db;
			const rawT = denom !== 0 ? da / denom : 0;
			const t = rawT < 0 ? 0 : rawT > 1 ? 1 : rawT;
			out.push({
				x: a.x + t * (b.x - a.x),
				y: a.y + t * (b.y - a.y),
				edgeId: a.edgeId
			});
		}
	}

	if (out.length < 3) {
		return out;
	}

	const cleaned: PolyVertex[] = [];
	for (let k = 0; k < out.length; k++) {
		const curr = out[k];
		const next = out[k + 1 < out.length ? k + 1 : 0];
		const dx = next.x - curr.x;
		const dy = next.y - curr.y;
		if (dx * dx + dy * dy >= dedupDistSq) {
			cleaned.push(curr);
		}
	}

	return cleaned;
}

function computePolygonMaxDistSq(poly: PolyVertex[], px: number, py: number): number {
	let rMaxSq = 0;
	for (let k = 0; k < poly.length; k++) {
		const dx = poly[k].x - px;
		const dy = poly[k].y - py;
		const d2 = dx * dx + dy * dy;
		if (d2 > rMaxSq) {
			rMaxSq = d2;
		}
	}
	return rMaxSq;
}

function computeShoelaceArea(poly: PolyVertex[]): number {
	const len = poly.length;
	if (len < 3) return 0;
	let sum2 = 0;
	for (let k = 0; k < len; k++) {
		const a = poly[k];
		const b = poly[k + 1 < len ? k + 1 : 0];
		sum2 += a.x * b.y - b.x * a.y;
	}
	return 0.5 * Math.abs(sum2);
}

export function computeVoronoiTessellation(
	seeds: readonly SeedPlacement[],
	diskRadius: number,
	options: VoronoiOptions = {}
): VoronoiTessellation {
	const includePolygons = options.includePolygons ?? true;
	const includeEdges = options.includeEdges ?? true;
	const n = seeds.length;
	const diskArea = Math.PI * diskRadius * diskRadius;

	if (n === 0) {
		return {
			cells: [],
			edges: [],
			totalVoronoiArea: 0,
			diskArea,
			areaErrorRel: 1,
			meanCellArea: 0,
			areaCV: 0,
			areaMinMaxRatio: 0,
			minNearestNorm: 0,
			packingEfficiency: 0
		};
	}

	const rSq = diskRadius * diskRadius;
	const epsDistSq = 1e-11 * rSq;
	const dedupDistSq = 1e-18 * rSq;
	const minEdgeLen = 1e-6 * diskRadius;
	const baseDiskPoly = buildBaseDiskPolygon(diskRadius);

	const gridDim = Math.max(4, Math.ceil(Math.sqrt(n / 2)));
	const cellSize = (2 * diskRadius) / gridDim;
	const buckets: number[][] = new Array(gridDim * gridDim);
	for (let b = 0; b < buckets.length; b++) {
		buckets[b] = [];
	}

	const seedGx = new Int32Array(n);
	const seedGy = new Int32Array(n);

	for (let i = 0; i < n; i++) {
		const gx = Math.max(0, Math.min(gridDim - 1, Math.floor((seeds[i].x + diskRadius) / cellSize)));
		const gy = Math.max(0, Math.min(gridDim - 1, Math.floor((seeds[i].y + diskRadius) / cellSize)));
		seedGx[i] = gx;
		seedGy[i] = gy;
		buckets[gy * gridDim + gx].push(i);
	}

	const cells: SeedCell[] = new Array(n);
	const edges: VoronoiEdge[] = [];
	const areas = new Float64Array(n);

	let totalVoronoiArea = 0;
	let minArea = Infinity;
	let maxArea = 0;
	let globalMinNearestDist = Infinity;

	for (let i = 0; i < n; i++) {
		const seed = seeds[i];
		const px = seed.x;
		const py = seed.y;
		let poly = baseDiskPoly;
		let rMaxSq = computePolygonMaxDistSq(poly, px, py);
		let nearestDistSq = Infinity;

		const cx = seedGx[i];
		const cy = seedGy[i];
		const maxRing = Math.max(cx, gridDim - 1 - cx, cy, gridDim - 1 - cy);

		for (let ring = 0; ring <= maxRing; ring++) {
			if (ring >= 2) {
				const minPossibleDist = (ring - 1) * cellSize;
				const boundSq = Math.max(4 * rMaxSq, nearestDistSq) + 1e-6 * rSq;
				if (minPossibleDist * minPossibleDist > boundSq) {
					break;
				}
			}

			const cands: Array<{ idx: number; d2: number }> = [];
			const xMin = Math.max(0, cx - ring);
			const xMax = Math.min(gridDim - 1, cx + ring);
			const yMin = Math.max(0, cy - ring);
			const yMax = Math.min(gridDim - 1, cy + ring);

			for (let gy = yMin; gy <= yMax; gy++) {
				for (let gx = xMin; gx <= xMax; gx++) {
					if (ring > 0 && Math.max(Math.abs(gx - cx), Math.abs(gy - cy)) !== ring) {
						continue;
					}
					const bucket = buckets[gy * gridDim + gx];
					for (let b = 0; b < bucket.length; b++) {
						const j = bucket[b];
						if (j === i) continue;
						const dx = seeds[j].x - px;
						const dy = seeds[j].y - py;
						const d2 = dx * dx + dy * dy;
						if (d2 < nearestDistSq) {
							nearestDistSq = d2;
						}
						cands.push({ idx: j, d2 });
					}
				}
			}

			if (cands.length === 0) continue;
			cands.sort((a, b) => a.d2 - b.d2);

			for (let c = 0; c < cands.length; c++) {
				const cand = cands[c];
				if (cand.d2 > 4 * rMaxSq + 1e-9 * rSq) {
					break;
				}
				const q = seeds[cand.idx];
				const nextPoly = clipPolygonHalfPlane(
					poly,
					px,
					py,
					q.x,
					q.y,
					cand.idx,
					epsDistSq,
					dedupDistSq,
					dedupDistSq
				);
				if (nextPoly !== poly) {
					poly = nextPoly;
					rMaxSq = poly.length >= 3 ? computePolygonMaxDistSq(poly, px, py) : 0;
				}
			}
		}

		const area = computeShoelaceArea(poly);
		areas[i] = area;
		totalVoronoiArea += area;
		if (area < minArea) minArea = area;
		if (area > maxArea) maxArea = area;

		const nearestDist = Number.isFinite(nearestDistSq) ? Math.sqrt(nearestDistSq) : 0;
		if (nearestDist < globalMinNearestDist) {
			globalMinNearestDist = nearestDist;
		}

		let neighborCount = 0;
		if (includeEdges || includePolygons) {
			const seenNeighbors = new Set<number>();
			for (let k = 0; k < poly.length; k++) {
				const a = poly[k];
				if (a.edgeId < 0) continue;
				const b = poly[k + 1 < poly.length ? k + 1 : 0];
				const edgeLen = Math.hypot(b.x - a.x, b.y - a.y);
				if (edgeLen > minEdgeLen) {
					seenNeighbors.add(a.edgeId);
					if (includeEdges) {
						edges.push({ i, j: a.edgeId, length: edgeLen });
					}
				}
			}
			neighborCount = seenNeighbors.size;
		}

		const polygon: Point2D[] = includePolygons ? poly.map((v) => ({ x: v.x, y: v.y })) : [];

		cells[i] = {
			index: seed.index,
			x: seed.x,
			y: seed.y,
			r: seed.r,
			theta: seed.theta,
			area,
			polygon,
			nearestDist,
			neighborCount
		};
	}

	const areaErrorRel = diskArea > 0 ? Math.abs(totalVoronoiArea - diskArea) / diskArea : 0;
	const meanCellArea = n > 0 ? totalVoronoiArea / n : 0;

	let varSum = 0;
	for (let i = 0; i < n; i++) {
		const diff = areas[i] - meanCellArea;
		varSum += diff * diff;
	}
	const stdArea = Math.sqrt(varSum / n);
	const areaCV = meanCellArea > 0 ? stdArea / meanCellArea : 0;
	const areaMinMaxRatio = maxArea > 0 && Number.isFinite(minArea) ? minArea / maxArea : 0;

	const idealSpacing = Math.sqrt(diskArea / n);
	const minNearestNorm =
		idealSpacing > 0 && Number.isFinite(globalMinNearestDist)
			? globalMinNearestDist / idealSpacing
			: 0;

	const rawPacking = 100 * Math.exp(-1.5 * areaCV) * Math.min(1, minNearestNorm / 0.9);
	const packingEfficiency = Math.max(0, Math.min(100, rawPacking));

	return {
		cells,
		edges,
		totalVoronoiArea,
		diskArea,
		areaErrorRel,
		meanCellArea,
		areaCV,
		areaMinMaxRatio,
		minNearestNorm,
		packingEfficiency
	};
}
