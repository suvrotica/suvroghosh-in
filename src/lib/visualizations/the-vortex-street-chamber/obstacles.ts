import type { ObstacleKind } from './types';

export const OBSTACLE_CENTER_X = 38;
export const OBSTACLE_CENTER_Y = 34;
export const DEFAULT_CYLINDER_DIAMETER = 12;

/**
 * Populate the solid mask with one of the built-in obstacle geometries
 * and return its effective cross-stream characteristic diameter D (in cells).
 */
export function buildObstacleMask(
	solid: Uint8Array,
	nx: number,
	ny: number,
	kind: ObstacleKind
): number {
	solid.fill(0);
	const cx = OBSTACLE_CENTER_X;
	const cy = Math.floor(ny / 2);

	if (kind === 'cylinder') {
		const radius = DEFAULT_CYLINDER_DIAMETER / 2;
		const r2 = radius * radius;
		for (let j = 1; j < ny - 1; j++) {
			const dy = j + 0.5 - cy;
			for (let i = 4; i < nx - 4; i++) {
				const dx = i + 0.5 - cx;
				if (dx * dx + dy * dy <= r2) {
					solid[j * nx + i] = 1;
				}
			}
		}
		return DEFAULT_CYLINDER_DIAMETER;
	}

	if (kind === 'foil') {
		// Symmetric airfoil tilted at 18 degrees angle of attack
		const chord = 20;
		const angle = (18 * Math.PI) / 180;
		const cosA = Math.cos(angle);
		const sinA = Math.sin(angle);
		let minY = ny;
		let maxY = 0;

		for (let j = 1; j < ny - 1; j++) {
			const wy = j + 0.5 - cy;
			for (let i = 4; i < nx - 4; i++) {
				const wx = i + 0.5 - (cx + 2);
				const bx = wx * cosA + wy * sinA;
				const by = -wx * sinA + wy * cosA;
				const s = (bx + chord * 0.4) / chord;
				if (s >= 0 && s <= 1) {
					const halfT =
						0.28 *
						chord *
						(1.4845 * Math.sqrt(Math.max(0, s)) -
							0.63 * s -
							1.758 * s * s +
							1.4215 * s * s * s -
							0.5075 * s * s * s * s);
					if (Math.abs(by) <= halfT) {
						solid[j * nx + i] = 1;
						if (j < minY) minY = j;
						if (j > maxY) maxY = j;
					}
				}
			}
		}
		return Math.max(8, maxY - minY + 1);
	}

	if (kind === 'dual') {
		// Twin stacked circular cylinders separated across the stream
		const r = 4.5;
		const r2 = r * r;
		const offset = 9.5;
		for (let j = 1; j < ny - 1; j++) {
			const y = j + 0.5;
			for (let i = 4; i < nx - 4; i++) {
				const x = i + 0.5;
				const d1 = (x - cx) * (x - cx) + (y - (cy - offset)) * (y - (cy - offset));
				const d2 = (x - cx) * (x - cx) + (y - (cy + offset)) * (y - (cy + offset));
				if (d1 <= r2 || d2 <= r2) {
					solid[j * nx + i] = 1;
				}
			}
		}
		return 9;
	}

	// 'flat-plate': vertical bluff plate facing the oncoming stream
	const halfHeight = 7;
	const halfThick = 1.5;
	for (let j = 1; j < ny - 1; j++) {
		const dy = Math.abs(j + 0.5 - cy);
		for (let i = 4; i < nx - 4; i++) {
			const dx = Math.abs(i + 0.5 - cx);
			if (dy <= halfHeight && dx <= halfThick) {
				solid[j * nx + i] = 1;
			}
		}
	}
	return halfHeight * 2;
}

/**
 * Compute projected vertical span of solid cells so Re = U * D / nu stays
 * honest even after a reader sketches or erases custom obstacles.
 */
export function measureSolidCrossStreamSpan(
	solid: Uint8Array,
	nx: number,
	ny: number,
	fallbackD: number = DEFAULT_CYLINDER_DIAMETER
): number {
	let minJ = ny;
	let maxJ = -1;
	for (let j = 1; j < ny - 1; j++) {
		const row = j * nx;
		for (let i = 2; i < nx - 2; i++) {
			if (solid[row + i] === 1) {
				if (j < minJ) minJ = j;
				if (j > maxJ) maxJ = j;
				break;
			}
		}
	}
	if (maxJ < minJ) return fallbackD;
	return Math.max(4, maxJ - minJ + 1);
}

/**
 * Paint or erase a circular brush of solid cells while preserving safe inlet,
 * outlet, and top/bottom channel clearances.
 */
export function stampSolidBrush(
	solid: Uint8Array,
	nx: number,
	ny: number,
	cellX: number,
	cellY: number,
	radius: number,
	value: 0 | 1
): boolean {
	const r2 = radius * radius;
	const iMin = Math.max(8, Math.floor(cellX - radius));
	const iMax = Math.min(nx - 8, Math.ceil(cellX + radius));
	const jMin = Math.max(2, Math.floor(cellY - radius));
	const jMax = Math.min(ny - 3, Math.ceil(cellY + radius));
	let changed = false;

	for (let j = jMin; j <= jMax; j++) {
		const dy = j + 0.5 - cellY;
		const row = j * nx;
		for (let i = iMin; i <= iMax; i++) {
			const dx = i + 0.5 - cellX;
			if (dx * dx + dy * dy <= r2) {
				if (solid[row + i] !== value) {
					solid[row + i] = value;
					changed = true;
				}
			}
		}
	}
	return changed;
}
