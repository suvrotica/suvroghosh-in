import { detectParastichies } from './parastichy.ts';
import { generateSeeds, normalizeParams } from './phyllotaxis.ts';
import { DEFAULT_CHAMBER_PARAMS, type ChamberParams } from './types.ts';
import { computeVoronoiTessellation } from './voronoi.ts';

function clamp01(v: number): number {
	return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clampByte(v: number): number {
	return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
	const t = clamp01((x - edge0) / (edge1 - edge0));
	return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
	return a + (b - a) * t;
}

function blendPixel(
	rgba: Uint8ClampedArray,
	width: number,
	height: number,
	px: number,
	py: number,
	r: number,
	g: number,
	b: number,
	alpha: number
): void {
	if (px < 0 || px >= width || py < 0 || py >= height || alpha <= 0) return;
	const a = alpha > 1 ? 1 : alpha;
	const inv = 1 - a;
	const idx = (py * width + px) * 4;
	rgba[idx] = clampByte(rgba[idx] * inv + r * a);
	rgba[idx + 1] = clampByte(rgba[idx + 1] * inv + g * a);
	rgba[idx + 2] = clampByte(rgba[idx + 2] * inv + b * a);
	rgba[idx + 3] = 255;
}

function distanceToSegmentSq(
	px: number,
	py: number,
	ax: number,
	ay: number,
	bx: number,
	by: number
): number {
	const abx = bx - ax;
	const aby = by - ay;
	const apx = px - ax;
	const apy = py - ay;
	const abLenSq = abx * abx + aby * aby;
	if (abLenSq <= 1e-12) {
		return apx * apx + apy * apy;
	}
	const t = clamp01((apx * abx + apy * aby) / abLenSq);
	const dx = apx - t * abx;
	const dy = apy - t * aby;
	return dx * dx + dy * dy;
}

function drawAntiAliasedSegment(
	rgba: Uint8ClampedArray,
	width: number,
	height: number,
	ax: number,
	ay: number,
	bx: number,
	by: number,
	halfWidth: number,
	r: number,
	g: number,
	b: number,
	alpha: number
): void {
	const pad = Math.ceil(halfWidth + 1.5);
	const minX = Math.max(0, Math.floor(Math.min(ax, bx)) - pad);
	const maxX = Math.min(width - 1, Math.ceil(Math.max(ax, bx)) + pad);
	const minY = Math.max(0, Math.floor(Math.min(ay, by)) - pad);
	const maxY = Math.min(height - 1, Math.ceil(Math.max(ay, by)) + pad);
	const maxDist = halfWidth + 0.85;
	const maxDistSq = maxDist * maxDist;

	for (let py = minY; py <= maxY; py++) {
		const cy = py + 0.5;
		for (let px = minX; px <= maxX; px++) {
			const cx = px + 0.5;
			const d2 = distanceToSegmentSq(cx, cy, ax, ay, bx, by);
			if (d2 >= maxDistSq) continue;
			const d = Math.sqrt(d2);
			const cov = 1 - smoothstep(Math.max(0, halfWidth - 0.5), maxDist, d);
			if (cov > 0) {
				blendPixel(rgba, width, height, px, py, r, g, b, alpha * cov);
			}
		}
	}
}

export function renderPosterRGBA(
	width: number,
	height: number,
	params: Partial<ChamberParams> = {}
): Uint8ClampedArray {
	const w = Math.max(1, Math.round(Number.isFinite(width) ? width : 1200));
	const h = Math.max(1, Math.round(Number.isFinite(height) ? height : 630));
	const out = new Uint8ClampedArray(w * h * 4);

	const norm = normalizeParams({
		...DEFAULT_CHAMBER_PARAMS,
		...params,
		diskRadius: 1
	});
	const placements = generateSeeds(norm);
	const vor = computeVoronoiTessellation(placements, norm.diskRadius, {
		includePolygons: true,
		includeEdges: true
	});
	const parastichy = detectParastichies(placements, vor.edges);

	const cx = w * 0.5;
	const cy = h * 0.5;
	const diskRadiusPx = 0.41 * Math.min(w, h);
	const cornerMaxDist = Math.hypot(cx, cy) || 1;

	// Layer 1: Dark observatory radial gradient + concentric guide rings + crosshairs
	for (let py = 0; py < h; py++) {
		const dy = py + 0.5 - cy;
		const onHLine = Math.abs(dy) < 0.75;
		for (let px = 0; px < w; px++) {
			const dx = px + 0.5 - cx;
			const dist = Math.hypot(dx, dy);
			const bgT = clamp01(dist / cornerMaxDist);
			let r = lerp(13, 5, bgT);
			let g = lerp(21, 8, bgT);
			let b = lerp(33, 14, bgT);

			if (dist <= diskRadiusPx) {
				const diskLift = (1 - (dist / diskRadiusPx) * 0.45) * 6;
				r += diskLift * 0.8;
				g += diskLift * 0.9;
				b += diskLift * 1.1;

				if (onHLine || Math.abs(dx) < 0.75) {
					r = lerp(r, 42, 0.14);
					g = lerp(g, 56, 0.14);
					b = lerp(b, 74, 0.14);
				}

				for (const frac of [0.25, 0.5, 0.75]) {
					const ringDist = Math.abs(dist - frac * diskRadiusPx);
					if (ringDist < 1.0) {
						const ringAlpha = (1 - ringDist) * 0.18;
						r = lerp(r, 74, ringAlpha);
						g = lerp(g, 96, ringAlpha);
						b = lerp(b, 122, ringAlpha);
					}
				}
			}

			const idx = (py * w + px) * 4;
			out[idx] = clampByte(r);
			out[idx + 1] = clampByte(g);
			out[idx + 2] = clampByte(b);
			out[idx + 3] = 255;
		}
	}

	// Layer 2: Voronoi cells and anti-aliased borders
	if (norm.showVoronoi && vor.cells.length > 0) {
		const meanArea = vor.meanCellArea > 0 ? vor.meanCellArea : 1;
		for (let i = 0; i < vor.cells.length; i++) {
			const cell = vor.cells[i];
			const poly = cell.polygon;
			const len = poly.length;
			if (len < 3) continue;

			const sx = new Float64Array(len);
			const sy = new Float64Array(len);
			let minX = w - 1;
			let maxX = 0;
			let minY = h - 1;
			let maxY = 0;

			for (let k = 0; k < len; k++) {
				const vx = cx + poly[k].x * diskRadiusPx;
				const vy = cy - poly[k].y * diskRadiusPx;
				sx[k] = vx;
				sy[k] = vy;
				if (vx < minX) minX = vx;
				if (vx > maxX) maxX = vx;
				if (vy < minY) minY = vy;
				if (vy > maxY) maxY = vy;
			}

			const x0 = Math.max(0, Math.floor(minX) - 1);
			const x1 = Math.min(w - 1, Math.ceil(maxX) + 1);
			const y0 = Math.max(0, Math.floor(minY) - 1);
			const y1 = Math.min(h - 1, Math.ceil(maxY) + 1);

			const ex = new Float64Array(len);
			const ey = new Float64Array(len);
			const eLen = new Float64Array(len);
			for (let k = 0; k < len; k++) {
				const nk = k + 1 < len ? k + 1 : 0;
				const dx = sx[nk] - sx[k];
				const dy = sy[nk] - sy[k];
				ex[k] = dx;
				ey[k] = dy;
				eLen[k] = Math.hypot(dx, dy) || 1;
			}

			const ratio = cell.area / meanArea;
			let fillR: number;
			let fillG: number;
			let fillB: number;
			if (ratio < 0.85) {
				const t = clamp01((0.85 - ratio) / 0.55);
				fillR = lerp(44, 78, t);
				fillG = lerp(56, 36, t);
				fillB = lerp(46, 54, t);
			} else if (ratio > 1.15) {
				const t = clamp01((ratio - 1.15) / 0.65);
				fillR = lerp(44, 28, t);
				fillG = lerp(56, 42, t);
				fillB = lerp(46, 76, t);
			} else {
				const t = 1 - Math.abs(ratio - 1) / 0.15;
				fillR = lerp(44, 58, t);
				fillG = lerp(56, 68, t);
				fillB = lerp(46, 48, t);
			}

			for (let py = y0; py <= y1; py++) {
				const ppy = py + 0.5;
				for (let px = x0; px <= x1; px++) {
					const ppx = px + 0.5;
					let maxSigned = -Infinity;
					let clippedOut = false;

					for (let k = 0; k < len; k++) {
						const cross = ex[k] * (ppy - sy[k]) - ey[k] * (ppx - sx[k]);
						const sd = cross / eLen[k];
						if (sd > 0.75) {
							clippedOut = true;
							break;
						}
						if (sd > maxSigned) {
							maxSigned = sd;
						}
					}

					if (clippedOut) continue;

					if (maxSigned <= 0) {
						blendPixel(out, w, h, px, py, fillR, fillG, fillB, 0.42);
					}

					const borderDist = Math.abs(maxSigned);
					if (borderDist < 0.95) {
						const borderAlpha = (1 - smoothstep(0.1, 0.95, borderDist)) * 0.58;
						blendPixel(out, w, h, px, py, 108, 134, 162, borderAlpha);
					}
				}
			}
		}
	}

	// Layer 3: Parastichy contact spiral chains
	if (norm.showParastichy && placements.length > 1) {
		const drawChainSet = (
			chains: number[][],
			r: number,
			g: number,
			b: number,
			alpha: number
		): void => {
			for (let c = 0; c < chains.length; c++) {
				const chain = chains[c];
				for (let k = 0; k < chain.length - 1; k++) {
					const aSeed = placements[chain[k]];
					const bSeed = placements[chain[k + 1]];
					if (!aSeed || !bSeed) continue;
					drawAntiAliasedSegment(
						out,
						w,
						h,
						cx + aSeed.x * diskRadiusPx,
						cy - aSeed.y * diskRadiusPx,
						cx + bSeed.x * diskRadiusPx,
						cy - bSeed.y * diskRadiusPx,
						0.85,
						r,
						g,
						b,
						alpha
					);
				}
			}
		};

		drawChainSet(parastichy.ccwChains, 76, 201, 176, 0.46);
		drawChainSet(parastichy.cwChains, 232, 178, 74, 0.52);
	}

	// Layer 4: Outer chamber rim + seed dots
	const rimMinY = Math.max(0, Math.floor(cy - diskRadiusPx - 3));
	const rimMaxY = Math.min(h - 1, Math.ceil(cy + diskRadiusPx + 3));
	const rimMinX = Math.max(0, Math.floor(cx - diskRadiusPx - 3));
	const rimMaxX = Math.min(w - 1, Math.ceil(cx + diskRadiusPx + 3));
	for (let py = rimMinY; py <= rimMaxY; py++) {
		const dy = py + 0.5 - cy;
		for (let px = rimMinX; px <= rimMaxX; px++) {
			const dx = px + 0.5 - cx;
			const ringDist = Math.abs(Math.hypot(dx, dy) - diskRadiusPx);
			if (ringDist < 1.8) {
				const rimAlpha = (1 - smoothstep(0.4, 1.8, ringDist)) * 0.65;
				blendPixel(out, w, h, px, py, 130, 156, 184, rimAlpha);
			}
		}
	}

	const rawDot = (0.42 * diskRadiusPx) / Math.sqrt(Math.max(1, placements.length));
	const rDot = rawDot < 2.2 ? 2.2 : rawDot > 6.5 ? 6.5 : rawDot;
	const dotPad = Math.ceil(rDot + 2);

	for (let i = 0; i < placements.length; i++) {
		const seed = placements[i];
		const sx = cx + seed.x * diskRadiusPx;
		const sy = cy - seed.y * diskRadiusPx;
		const x0 = Math.max(0, Math.floor(sx - dotPad));
		const x1 = Math.min(w - 1, Math.ceil(sx + dotPad));
		const y0 = Math.max(0, Math.floor(sy - dotPad));
		const y1 = Math.min(h - 1, Math.ceil(sy + dotPad));

		for (let py = y0; py <= y1; py++) {
			const dy = py + 0.5 - sy;
			for (let px = x0; px <= x1; px++) {
				const dx = px + 0.5 - sx;
				const d = Math.hypot(dx, dy);
				if (d > rDot + 1.2) continue;

				if (d > rDot - 0.35) {
					const haloAlpha = (1 - smoothstep(rDot - 0.35, rDot + 1.2, d)) * 0.8;
					blendPixel(out, w, h, px, py, 10, 14, 22, haloAlpha);
				}
				if (d <= rDot) {
					const radialT = clamp01(d / rDot);
					const sr = lerp(246, 217, radialT);
					const sg = lerp(223, 146, radialT);
					const sb = lerp(154, 50, radialT);
					const fillAlpha = 1 - smoothstep(Math.max(0, rDot - 0.75), rDot + 0.3, d);
					blendPixel(out, w, h, px, py, sr, sg, sb, fillAlpha);
				}
			}
		}
	}

	return out;
}
