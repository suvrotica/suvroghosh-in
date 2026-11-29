import { OBSTACLE_CENTER_X, OBSTACLE_CENTER_Y } from './obstacles';
import type { FlowDiagnostics, FluidState } from './types';

/**
 * Compute quantitative flow diagnostics, including Reynolds number,
 * divergence residual max|div u|, peak vorticity, nose tracer compression count,
 * and amplitude-gated Strouhal shedding frequency St = f * D / U.
 */
export function computeFlowDiagnostics(state: FluidState): FlowDiagnostics {
	const { nx, ny, u, v, div, vorticity, solid, params, probeHistory, tracers } = state;
	const uStride = nx + 1;

	const reynolds =
		(params.inflowSpeed * params.obstacleDiameter) / Math.max(1e-6, params.viscosity);

	let maxDivergence = 0;
	let sumSqDiv = 0;
	let fluidCells = 0;
	let maxVorticity = 0;
	let maxSpeed = 0;

	for (let j = 0; j < ny; j++) {
		const cRow = j * nx;
		const uRow = j * uStride;
		const vNext = (j + 1) * nx;
		for (let i = 0; i < nx - 1; i++) {
			const idx = cRow + i;
			if (solid[idx] === 1) continue;
			fluidCells++;
			const d = Math.abs(div[idx]);
			if (d > maxDivergence) maxDivergence = d;
			sumSqDiv += d * d;

			const w = Math.abs(vorticity[idx]);
			if (w > maxVorticity) maxVorticity = w;

			const uc = 0.5 * (u[uRow + i] + u[uRow + i + 1]);
			const vc = 0.5 * (v[idx] + v[vNext + i]);
			const spd = Math.hypot(uc, vc);
			if (spd > maxSpeed) maxSpeed = spd;
		}
	}

	const rmsDivergence = fluidCells > 0 ? Math.sqrt(sumSqDiv / fluidCells) : 0;

	// Count tracers compressed inside a windward nose box directly ahead of obstacle center
	let noseTracerCount = 0;
	const noseXMin = OBSTACLE_CENTER_X - params.obstacleDiameter * 0.85;
	const noseXMax = OBSTACLE_CENTER_X;
	const noseYMin = OBSTACLE_CENTER_Y - params.obstacleDiameter * 0.55;
	const noseYMax = OBSTACLE_CENTER_Y + params.obstacleDiameter * 0.55;
	for (let k = 0; k < tracers.count; k++) {
		const x = tracers.x[k];
		const y = tracers.y[k];
		if (x >= noseXMin && x <= noseXMax && y >= noseYMin && y <= noseYMax) {
			noseTracerCount++;
		}
	}

	// Amplitude-gated shedding frequency & Strouhal analysis on recent wake probe samples
	const windowLen = Math.min(probeHistory.length, 220);
	const recent = probeHistory.slice(probeHistory.length - windowLen);

	let minV = Infinity;
	let maxV = -Infinity;
	let meanV = 0;
	for (let k = 0; k < recent.length; k++) {
		const val = recent[k].v;
		if (val < minV) minV = val;
		if (val > maxV) maxV = val;
		meanV += val;
	}
	const probeAmplitude = recent.length > 0 ? maxV - minV : 0;
	meanV = recent.length > 0 ? meanV / recent.length : 0;

	// Amplitude gate: require real oscillation clearly above startup decay & floating-point noise
	const minAmplitudeGate = Math.max(0.035, 0.07 * params.inflowSpeed);

	let sheddingFrequency: number | null = null;
	let strouhal: number | null = null;
	let regimeStatus: string;

	if (!params.pressureProjection) {
		regimeStatus = 'Incompressibility off (∇·u ≠ 0)';
	} else if (!params.momentumAdvection) {
		regimeStatus = 'Stokes diffusion (no inertia)';
	} else if (recent.length < 36) {
		regimeStatus = 'Measuring wake…';
	} else if (probeAmplitude < minAmplitudeGate) {
		regimeStatus = reynolds < 16 ? 'Steady laminar stream' : 'Steady attached wake';
	} else {
		// Detect upward crossings of meanV with sub-sample linear interpolation
		const crossings: number[] = [];
		for (let k = 1; k < recent.length; k++) {
			const prev = recent[k - 1].v - meanV;
			const curr = recent[k].v - meanV;
			if (prev <= 0 && curr > 0) {
				const frac = -prev / Math.max(1e-9, curr - prev);
				const tCross = recent[k - 1].time + frac * (recent[k].time - recent[k - 1].time);
				crossings.push(tCross);
			}
		}

		if (crossings.length >= 2) {
			const periods: number[] = [];
			for (let k = 1; k < crossings.length; k++) {
				const period = crossings[k] - crossings[k - 1];
				if (period > 4 && period < 300) {
					periods.push(period);
				}
			}
			if (periods.length >= 1) {
				// Use median period for robustness against transient start-up drift
				const sorted = [...periods].sort((a, b) => a - b);
				const medianPeriod = sorted[Math.floor(sorted.length / 2)];
				const freq = 1 / medianPeriod;
				const st = (freq * params.obstacleDiameter) / Math.max(1e-6, params.inflowSpeed);
				if (Number.isFinite(st) && st >= 0.05 && st <= 0.65) {
					sheddingFrequency = freq;
					strouhal = st;
					regimeStatus = 'Periodic Kármán shedding';
				} else {
					regimeStatus = 'Unsteady wake';
				}
			} else {
				regimeStatus = 'Unsteady wake';
			}
		} else {
			regimeStatus = 'Growing wake oscillation';
		}
	}

	return {
		reynolds,
		maxDivergence,
		rmsDivergence,
		maxVorticity,
		maxSpeed,
		probeAmplitude,
		sheddingFrequency,
		strouhal,
		regimeStatus,
		noseTracerCount
	};
}
