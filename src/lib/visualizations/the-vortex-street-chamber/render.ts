import type { FluidState, LabTheme, LayerView } from './types';

export interface ScaleLegend {
	label: string;
	unit: string;
	minLabel: string;
	midLabel: string;
	maxLabel: string;
	gradientCss: string;
}

export const FIXED_VORTICITY_MAX = 0.24;
export const FIXED_PRESSURE_MAX = 0.28;
export const FIXED_SPEED_MAX = 1.15;

export function getScaleLegend(layer: LayerView, theme: LabTheme): ScaleLegend {
	if (layer === 'vorticity') {
		const mid = theme === 'dark' ? '#0f1622' : '#f4f2ec';
		return {
			label: 'Signed vorticity ω = ∂v/∂x − ∂u/∂y (fixed scale)',
			unit: 't⁻¹',
			minLabel: `−${FIXED_VORTICITY_MAX.toFixed(2)} (CW)`,
			midLabel: '0.00',
			maxLabel: `+${FIXED_VORTICITY_MAX.toFixed(2)} (CCW)`,
			gradientCss: `linear-gradient(90deg, #f97316 0%, #c2410c 24%, ${mid} 50%, #0284c7 76%, #22d3ee 100%)`
		};
	}

	if (layer === 'pressure') {
		const mid = theme === 'dark' ? '#111827' : '#f4f2ec';
		return {
			label: 'Dynamic pressure p (fixed scale, p = 0 at outlet)',
			unit: 'cell²/t²',
			minLabel: `−${FIXED_PRESSURE_MAX.toFixed(2)} (vortex core)`,
			midLabel: '0.00',
			maxLabel: `+${FIXED_PRESSURE_MAX.toFixed(2)} (stagnation)`,
			gradientCss: `linear-gradient(90deg, #2563eb 0%, #3b82f6 24%, ${mid} 50%, #d97706 76%, #facc15 100%)`
		};
	}

	if (layer === 'velocity') {
		return {
			label: 'Flow speed |u| (fixed scale) + vector arrows',
			unit: 'cells/t',
			minLabel: '0.00',
			midLabel: (FIXED_SPEED_MAX * 0.5).toFixed(2),
			maxLabel: `${FIXED_SPEED_MAX.toFixed(2)}+`,
			gradientCss: 'linear-gradient(90deg, #0b1120 0%, #1d4ed8 32%, #06b6d4 66%, #facc15 100%)'
		};
	}

	return {
		label: 'Dual-band passive dye streaks + Lagrangian tracer particles (fixed [0, 1])',
		unit: 'norm',
		minLabel: 'Upper shear (cyan)',
		midLabel: 'Clear stream',
		maxLabel: 'Lower shear (amber)',
		gradientCss:
			theme === 'dark'
				? 'linear-gradient(90deg, #38bdf8 0%, #0e7490 25%, #0c121b 50%, #b45309 75%, #f59e0b 100%)'
				: 'linear-gradient(90deg, #0284c7 0%, #38bdf8 25%, #f3efe6 50%, #f59e0b 75%, #c2410c 100%)'
	};
}

function clamp01(v: number): number {
	return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
	return a + (b - a) * t;
}

/**
 * Rasterize the chosen fixed-scale diagnostic layer directly from FluidState into
 * an nx * ny * 4 RGBA buffer (pure deterministic TypeScript, zero DOM/Svelte deps).
 */
export function renderFieldToRgba(
	state: FluidState,
	layer: LayerView,
	theme: LabTheme,
	rgba: Uint8ClampedArray
): void {
	const { nx, ny, dt, u, v, p, vorticity, dyeUpper, dyeLower, solid } = state;
	const uStride = nx + 1;
	const dark = theme === 'dark';

	// Background base colors
	const bgR = dark ? 11 : 244;
	const bgG = dark ? 16 : 240;
	const bgB = dark ? 25 : 232;

	// Solid stone base & rim colors
	const solidR = dark ? 44 : 58;
	const solidG = dark ? 54 : 66;
	const solidB = dark ? 68 : 78;
	const rimR = dark ? 148 : 30;
	const rimG = dark ? 163 : 41;
	const rimB = dark ? 184 : 59;

	const invDt = 1 / Math.max(1e-6, dt);

	for (let j = 0; j < ny; j++) {
		const cRow = j * nx;
		const uRow = j * uStride;
		const vNext = cRow + nx;

		for (let i = 0; i < nx; i++) {
			const idx = cRow + i;
			const out = idx * 4;

			if (solid[idx] === 1) {
				// Subtle bevel highlight on solid boundary cells
				const isEdge =
					(i > 0 && solid[idx - 1] === 0) ||
					(i < nx - 1 && solid[idx + 1] === 0) ||
					(j > 0 && solid[idx - nx] === 0) ||
					(j < ny - 1 && solid[idx + nx] === 0);
				if (isEdge) {
					rgba[out] = rimR;
					rgba[out + 1] = rimG;
					rgba[out + 2] = rimB;
				} else {
					rgba[out] = solidR;
					rgba[out + 1] = solidG;
					rgba[out + 2] = solidB;
				}
				rgba[out + 3] = 255;
				continue;
			}

			let r: number;
			let g: number;
			let b: number;

			if (layer === 'dye') {
				const up = clamp01(dyeUpper[idx]);
				const lo = clamp01(dyeLower[idx]);
				// Subtle speed shading in background so streamlines remain readable even between bands
				const uc = 0.5 * (u[uRow + i] + u[uRow + i + 1]);
				const vc = 0.5 * (v[idx] + v[vNext + i]);
				const spd = clamp01(Math.hypot(uc, vc) / FIXED_SPEED_MAX);

				if (dark) {
					const baseR = bgR + spd * 10;
					const baseG = bgG + spd * 15;
					const baseB = bgB + spd * 24;
					// Luminous cyan (56, 189, 248) + warm amber (245, 158, 11)
					const mix = clamp01(up + lo);
					const cyanW = mix > 1e-4 ? up / mix : 0;
					const amberW = mix > 1e-4 ? lo / mix : 0;
					const dyeR = 46 * cyanW + 248 * amberW;
					const dyeG = 196 * cyanW + 162 * amberW;
					const dyeB = 250 * cyanW + 34 * amberW;
					const alpha = Math.pow(mix, 0.78);
					r = lerp(baseR, dyeR, alpha);
					g = lerp(baseG, dyeG, alpha);
					b = lerp(baseB, dyeB, alpha);
				} else {
					const baseR = bgR - spd * 8;
					const baseG = bgG - spd * 8;
					const baseB = bgB - spd * 4;
					const mix = clamp01(up + lo);
					const cyanW = mix > 1e-4 ? up / mix : 0;
					const amberW = mix > 1e-4 ? lo / mix : 0;
					const dyeR = 2 * cyanW + 194 * amberW;
					const dyeG = 118 * cyanW + 85 * amberW;
					const dyeB = 186 * cyanW + 12 * amberW;
					const alpha = Math.pow(mix, 0.75) * 0.92;
					r = lerp(baseR, dyeR, alpha);
					g = lerp(baseG, dyeG, alpha);
					b = lerp(baseB, dyeB, alpha);
				}
			} else if (layer === 'vorticity') {
				const wNorm = Math.max(-1, Math.min(1, vorticity[idx] / FIXED_VORTICITY_MAX));
				const mag = Math.pow(Math.abs(wNorm), 0.72);
				if (wNorm >= 0) {
					// Counter-clockwise: deep sky -> vivid cyan
					const tR = dark ? 34 : 2;
					const tG = dark ? 211 : 122;
					const tB = dark ? 238 : 184;
					r = lerp(bgR, tR, mag);
					g = lerp(bgG, tG, mag);
					b = lerp(bgB, tB, mag);
				} else {
					// Clockwise: warm vermilion-orange
					const tR = dark ? 249 : 212;
					const tG = dark ? 115 : 68;
					const tB = dark ? 22 : 14;
					r = lerp(bgR, tR, mag);
					g = lerp(bgG, tG, mag);
					b = lerp(bgB, tB, mag);
				}
			} else if (layer === 'pressure') {
				const pPhys = p[idx] * invDt;
				const pNorm = Math.max(-1, Math.min(1, pPhys / FIXED_PRESSURE_MAX));
				const mag = Math.pow(Math.abs(pNorm), 0.75);
				if (pNorm >= 0) {
					// High stagnation pressure: sunlit amber-gold
					const tR = dark ? 250 : 202;
					const tG = dark ? 204 : 138;
					const tB = dark ? 21 : 4;
					r = lerp(bgR, tR, mag);
					g = lerp(bgG, tG, mag);
					b = lerp(bgB, tB, mag);
				} else {
					// Low pressure vortex cores: cobalt blue
					const tR = dark ? 59 : 29;
					const tG = dark ? 130 : 78;
					const tB = dark ? 246 : 216;
					r = lerp(bgR, tR, mag);
					g = lerp(bgG, tG, mag);
					b = lerp(bgB, tB, mag);
				}
			} else {
				// 'velocity': fixed speed magnitude ramp [0, FIXED_SPEED_MAX]
				const uc = 0.5 * (u[uRow + i] + u[uRow + i + 1]);
				const vc = 0.5 * (v[idx] + v[vNext + i]);
				const t = clamp01(Math.hypot(uc, vc) / FIXED_SPEED_MAX);
				if (t < 0.35) {
					const k = t / 0.35;
					r = lerp(11, 29, k);
					g = lerp(17, 78, k);
					b = lerp(32, 216, k);
				} else if (t < 0.7) {
					const k = (t - 0.35) / 0.35;
					r = lerp(29, 6, k);
					g = lerp(78, 182, k);
					b = lerp(216, 212, k);
				} else {
					const k = (t - 0.7) / 0.3;
					r = lerp(6, 250, k);
					g = lerp(182, 204, k);
					b = lerp(212, 21, k);
				}
			}

			rgba[out] = r | 0;
			rgba[out + 1] = g | 0;
			rgba[out + 2] = b | 0;
			rgba[out + 3] = 255;
		}
	}
}
