import { describe, expect, it } from 'vitest';
import {
	applySolidBrush,
	computeFlowDiagnostics,
	createFluidState,
	GRID_NX,
	GRID_NY,
	injectDyeBurst,
	PRESETS,
	renderFieldToRgba,
	resetFluidPreset,
	setObstacleKind,
	stepFluid,
	updateFlowParams
} from './index';

describe('The Vortex Street Chamber — Staggered MAC 2D Navier–Stokes Solver', () => {
	it('is strictly deterministic for identical seeds and parameter sequences', () => {
		const a = createFluidState('karman-vortex-street', 12345);
		const b = createFluidState('karman-vortex-street', 12345);

		stepFluid(a, 60);
		stepFluid(b, 60);

		expect(a.stepCount).toBe(60);
		expect(b.stepCount).toBe(60);
		expect(Array.from(a.u)).toEqual(Array.from(b.u));
		expect(Array.from(a.v)).toEqual(Array.from(b.v));
		expect(Array.from(a.p)).toEqual(Array.from(b.p));
		expect(Array.from(a.tracers.x)).toEqual(Array.from(b.tracers.x));
	});

	it('enforces near-zero divergence with pressure projection ON and produces large divergence + nose pile-up when OFF', () => {
		const onState = createFluidState('karman-vortex-street');
		stepFluid(onState, 180);
		const diagOn = computeFlowDiagnostics(onState);

		const offState = createFluidState('incompressibility-off');
		stepFluid(offState, 180);
		const diagOff = computeFlowDiagnostics(offState);

		// Pressure projection keeps max|div u| tiny without checkerboarding
		expect(diagOn.maxDivergence).toBeLessThan(0.015);
		expect(diagOn.rmsDivergence).toBeLessThan(0.002);

		// Turning off incompressibility causes dramatic divergence growth & tracer compression at obstacle nose
		expect(diagOff.maxDivergence).toBeGreaterThan(0.25);
		expect(diagOff.maxDivergence).toBeGreaterThan(diagOn.maxDivergence * 25);
		expect(diagOff.noseTracerCount).toBeGreaterThan(diagOn.noseTracerCount);

		// Amplitude-gated Strouhal must report null when projection is off (never a spurious frequency)
		expect(diagOff.strouhal).toBeNull();
		expect(diagOff.sheddingFrequency).toBeNull();

		// Zero NaN/Infinity in all arrays even with projection off
		for (let i = 0; i < offState.u.length; i++) {
			expect(Number.isFinite(offState.u[i])).toBe(true);
		}
		for (let i = 0; i < offState.v.length; i++) {
			expect(Number.isFinite(offState.v[i])).toBe(true);
		}
	});

	it('enforces strict no-slip zero velocity on all solid obstacle faces', () => {
		const state = createFluidState('karman-vortex-street');
		stepFluid(state, 40);
		const uStride = GRID_NX + 1;

		let solidCount = 0;
		for (let j = 0; j < GRID_NY; j++) {
			for (let i = 0; i < GRID_NX; i++) {
				if (state.solid[j * GRID_NX + i] === 1) {
					solidCount++;
					expect(state.u[j * uStride + i]).toBe(0);
					expect(state.u[j * uStride + i + 1]).toBe(0);
					expect(state.v[j * GRID_NX + i]).toBe(0);
					expect(state.v[(j + 1) * GRID_NX + i]).toBe(0);
				}
			}
		}
		expect(solidCount).toBeGreaterThan(100);
	});

	it('separates steady laminar/twin-eddy regimes from periodic Kármán vortex shedding with physical Strouhal scaling', () => {
		// Low Re laminar stream: steady, symmetric, Strouhal gated to null
		const laminar = createFluidState('smooth-laminar');
		stepFluid(laminar, 300);
		const diagLaminar = computeFlowDiagnostics(laminar);
		expect(diagLaminar.reynolds).toBeLessThan(12);
		expect(diagLaminar.maxDivergence).toBeLessThan(0.015);
		expect(diagLaminar.strouhal).toBeNull();
		expect(diagLaminar.probeAmplitude).toBeLessThan(0.02);

		// Moderate Re twin attached eddies: still steady (below critical Hopf threshold)
		const twin = createFluidState('twin-eddies');
		stepFluid(twin, 360);
		const diagTwin = computeFlowDiagnostics(twin);
		expect(diagTwin.reynolds).toBeGreaterThan(20);
		expect(diagTwin.reynolds).toBeLessThan(35);
		expect(diagTwin.strouhal).toBeNull();
		expect(diagTwin.probeAmplitude).toBeLessThan(0.03);
		expect(diagTwin.regimeStatus).toBe('Steady attached wake');

		// Supercritical Re ~ 180: spontaneous Kármán vortex street emerges with physical St ~ 0.14 - 0.28
		const karman = createFluidState('karman-vortex-street');
		stepFluid(karman, 620);
		const diagKarman = computeFlowDiagnostics(karman);
		expect(diagKarman.reynolds).toBeGreaterThan(120);
		expect(diagKarman.maxDivergence).toBeLessThan(0.015);
		expect(diagKarman.probeAmplitude).toBeGreaterThan(0.06);
		expect(diagKarman.strouhal).not.toBeNull();
		expect(diagKarman.strouhal!).toBeGreaterThan(0.12);
		expect(diagKarman.strouhal!).toBeLessThan(0.32);
	}, 20000);

	it('disables inertial vortex shedding when momentum advection is switched off', () => {
		const state = createFluidState('karman-vortex-street');
		updateFlowParams(state, { momentumAdvection: false });
		stepFluid(state, 260);
		const diag = computeFlowDiagnostics(state);
		expect(diag.maxDivergence).toBeLessThan(0.015);
		expect(diag.strouhal).toBeNull();
		expect(diag.probeAmplitude).toBeLessThan(0.025);
	});

	it('supports obstacle switching, solid brushing, dye burst injection, and preset resets cleanly', () => {
		const state = createFluidState('karman-vortex-street');
		setObstacleKind(state, 'foil');
		stepFluid(state, 20);
		expect(state.params.obstacleKind).toBe('foil');

		setObstacleKind(state, 'dual');
		stepFluid(state, 20);
		expect(state.params.obstacleKind).toBe('dual');

		const painted = applySolidBrush(state, 100, 40, 3, 1);
		expect(painted).toBe(true);
		injectDyeBurst(state, 70, 30, 4);
		stepFluid(state, 15);

		for (const preset of PRESETS) {
			resetFluidPreset(state, preset.id, false);
			stepFluid(state, 10);
			const d = computeFlowDiagnostics(state);
			expect(Number.isFinite(d.reynolds)).toBe(true);
			expect(Number.isFinite(d.maxDivergence)).toBe(true);
		}
	});

	it('rasterizes all four fixed-scale diagnostic layers cleanly to RGBA pixels', () => {
		const state = createFluidState('karman-vortex-street');
		stepFluid(state, 40);
		const rgba = new Uint8ClampedArray(GRID_NX * GRID_NY * 4);

		for (const layer of ['dye', 'vorticity', 'velocity', 'pressure'] as const) {
			renderFieldToRgba(state, layer, 'dark', rgba);
			let nonZeroAlpha = 0;
			for (let k = 3; k < rgba.length; k += 4) {
				if (rgba[k] === 255) nonZeroAlpha++;
			}
			expect(nonZeroAlpha).toBe(GRID_NX * GRID_NY);
		}
	});
});
