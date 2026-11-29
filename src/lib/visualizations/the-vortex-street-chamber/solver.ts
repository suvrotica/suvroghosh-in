import {
	buildObstacleMask,
	DEFAULT_CYLINDER_DIAMETER,
	measureSolidCrossStreamSpan,
	OBSTACLE_CENTER_X,
	OBSTACLE_CENTER_Y,
	stampSolidBrush
} from './obstacles';
import { getPresetById } from './presets';
import { nextRand } from './prng';
import type { FlowParams, FluidState, ObstacleKind, PresetId, TracerParticles } from './types';

export const GRID_NX = 160;
export const GRID_NY = 68;
export const SIM_DT = 0.75;
export const DEFAULT_SEED = 20261129;
export const TRACER_COUNT = 780;
export const MAX_PROBE_HISTORY = 240;

const POISSON_ITERATIONS = 52;
const POISSON_OMEGA = 1.82;
const DIFFUSION_ITERATIONS = 10;
const MAX_VEL_MAG = 2.6;

export function defaultProbePosition(nx: number = GRID_NX, ny: number = GRID_NY) {
	return {
		x: Math.min(nx - 16, OBSTACLE_CENTER_X + Math.round(DEFAULT_CYLINDER_DIAMETER * 3.0)),
		y: Math.floor(ny / 2)
	};
}

function createTracers(nx: number, ny: number, rng: { rngState: number }): TracerParticles {
	const x = new Float32Array(TRACER_COUNT);
	const y = new Float32Array(TRACER_COUNT);
	const band = new Uint8Array(TRACER_COUNT);
	const age = new Float32Array(TRACER_COUNT);

	for (let k = 0; k < TRACER_COUNT; k++) {
		const px = 2 + nextRand(rng) * (nx - 6);
		const py = 5 + nextRand(rng) * (ny - 10);
		x[k] = px;
		y[k] = py;
		band[k] = py < ny * 0.5 ? 0 : 1;
		age[k] = nextRand(rng) * 40;
	}

	return { count: TRACER_COUNT, x, y, band, age };
}

export function createFluidState(
	presetId: PresetId = 'karman-vortex-street',
	seed: number = DEFAULT_SEED
): FluidState {
	const preset = getPresetById(presetId);
	const nx = GRID_NX;
	const ny = GRID_NY;
	const uLen = (nx + 1) * ny;
	const vLen = nx * (ny + 1);
	const cLen = nx * ny;

	const solid = new Uint8Array(cLen);
	const measuredD = buildObstacleMask(solid, nx, ny, preset.params.obstacleKind);

	const rngBox = { rngState: seed >>> 0 };
	const tracers = createTracers(nx, ny, rngBox);

	const state: FluidState = {
		nx,
		ny,
		dt: SIM_DT,
		stepCount: 0,
		simTime: 0,
		seed: seed >>> 0,
		rngState: rngBox.rngState,
		params: {
			...preset.params,
			obstacleDiameter: measuredD
		},
		u: new Float32Array(uLen),
		v: new Float32Array(vLen),
		uTmp: new Float32Array(uLen),
		vTmp: new Float32Array(vLen),
		uAux: new Float32Array(uLen),
		vAux: new Float32Array(vLen),
		p: new Float32Array(cLen),
		div: new Float32Array(cLen),
		vorticity: new Float32Array(cLen),
		dyeUpper: new Float32Array(cLen),
		dyeLower: new Float32Array(cLen),
		dyeTmp: new Float32Array(cLen),
		dyeAux: new Float32Array(cLen),
		solid,
		tracers,
		probe: defaultProbePosition(nx, ny),
		probeHistory: []
	};

	initializeFlowFields(state);
	return state;
}

function initializeFlowFields(state: FluidState): void {
	const { nx, ny, u, v, p, div, vorticity, dyeUpper, dyeLower, solid, params } = state;

	u.fill(params.inflowSpeed);
	v.fill(0);
	p.fill(0);
	div.fill(0);
	vorticity.fill(0);
	dyeUpper.fill(0);
	dyeLower.fill(0);
	state.stepCount = 0;
	state.simTime = 0;
	state.probeHistory = [];
	state.rngState = state.seed >>> 0;

	// Seed clean initial tracers outside solid obstacle
	for (let k = 0; k < state.tracers.count; k++) {
		let px = 2 + nextRand(state) * (nx - 6);
		let py = 5 + nextRand(state) * (ny - 10);
		const ci = Math.max(0, Math.min(nx - 1, Math.floor(px)));
		const cj = Math.max(0, Math.min(ny - 1, Math.floor(py)));
		if (solid[cj * nx + ci] === 1) {
			px = 2 + nextRand(state) * 16;
			py = 6 + nextRand(state) * (ny - 12);
		}
		state.tracers.x[k] = px;
		state.tracers.y[k] = py;
		state.tracers.band[k] = py < ny * 0.5 ? 0 : 1;
		state.tracers.age[k] = 20;
	}

	enforceBoundaryConditions(state);
	if (params.pressureProjection) {
		projectVelocity(state);
	} else {
		computeDivergenceField(state);
	}
	computeVorticityField(state);
}

export function resetFluidPreset(
	state: FluidState,
	presetId: PresetId,
	warmup: boolean = false
): void {
	const preset = getPresetById(presetId);
	const measuredD = buildObstacleMask(state.solid, state.nx, state.ny, preset.params.obstacleKind);
	state.params = {
		...preset.params,
		obstacleDiameter: measuredD
	};
	state.probe = defaultProbePosition(state.nx, state.ny);
	initializeFlowFields(state);
	if (warmup && preset.warmupSteps > 0) {
		stepFluid(state, preset.warmupSteps);
	}
}

export function resetFluidCurrentParams(state: FluidState, warmupSteps: number = 0): void {
	const measuredD = measureSolidCrossStreamSpan(
		state.solid,
		state.nx,
		state.ny,
		DEFAULT_CYLINDER_DIAMETER
	);
	state.params.obstacleDiameter = measuredD;
	initializeFlowFields(state);
	if (warmupSteps > 0) {
		stepFluid(state, warmupSteps);
	}
}

export function setObstacleKind(state: FluidState, kind: ObstacleKind): void {
	const measuredD = buildObstacleMask(state.solid, state.nx, state.ny, kind);
	state.params.obstacleKind = kind;
	state.params.obstacleDiameter = measuredD;
	enforceBoundaryConditions(state);
	if (state.solid[state.probe.y * state.nx + state.probe.x] === 1) {
		state.probe = defaultProbePosition(state.nx, state.ny);
	}
}

export function applySolidBrush(
	state: FluidState,
	cellX: number,
	cellY: number,
	radius: number,
	value: 0 | 1
): boolean {
	const changed = stampSolidBrush(state.solid, state.nx, state.ny, cellX, cellY, radius, value);
	if (changed) {
		state.params.obstacleDiameter = measureSolidCrossStreamSpan(
			state.solid,
			state.nx,
			state.ny,
			DEFAULT_CYLINDER_DIAMETER
		);
		enforceBoundaryConditions(state);
	}
	return changed;
}

export function injectDyeBurst(
	state: FluidState,
	cellX: number,
	cellY: number,
	radius: number = 3.5
): void {
	const { nx, ny, solid, dyeUpper, dyeLower } = state;
	const r2 = radius * radius;
	const iMin = Math.max(1, Math.floor(cellX - radius));
	const iMax = Math.min(nx - 2, Math.ceil(cellX + radius));
	const jMin = Math.max(1, Math.floor(cellY - radius));
	const jMax = Math.min(ny - 2, Math.ceil(cellY + radius));
	const isUpper = cellY < ny * 0.5;

	for (let j = jMin; j <= jMax; j++) {
		const dy = j + 0.5 - cellY;
		const row = j * nx;
		for (let i = iMin; i <= iMax; i++) {
			if (solid[row + i] === 1) continue;
			const dx = i + 0.5 - cellX;
			const d2 = dx * dx + dy * dy;
			if (d2 <= r2) {
				const falloff = Math.exp(-d2 / (0.45 * r2));
				if (isUpper) {
					dyeUpper[row + i] = Math.min(1, dyeUpper[row + i] + 0.9 * falloff);
				} else {
					dyeLower[row + i] = Math.min(1, dyeLower[row + i] + 0.9 * falloff);
				}
			}
		}
	}
}

export function updateFlowParams(state: FluidState, patch: Partial<FlowParams>): void {
	Object.assign(state.params, patch);
	if (patch.inflowSpeed !== undefined) {
		state.params.inflowSpeed = Math.max(0.15, Math.min(0.85, patch.inflowSpeed));
	}
	if (patch.viscosity !== undefined) {
		state.params.viscosity = Math.max(0.02, Math.min(1.2, patch.viscosity));
	}
}

export function setProbePosition(state: FluidState, cellX: number, cellY: number): void {
	const i = Math.max(6, Math.min(state.nx - 6, Math.round(cellX)));
	const j = Math.max(4, Math.min(state.ny - 5, Math.round(cellY)));
	if (state.solid[j * state.nx + i] === 1) return;
	state.probe = { x: i, y: j };
	state.probeHistory = [];
}

function clamp(val: number, min: number, max: number): number {
	return val < min ? min : val > max ? max : val;
}

/**
 * Sample horizontal velocity u(x, y) from staggered vertical faces (i, j + 0.5).
 */
export function sampleU(u: Float32Array, nx: number, ny: number, x: number, y: number): number {
	const uStride = nx + 1;
	const gx = x < 0 ? 0 : x > nx ? nx : x;
	const gy0 = y - 0.5;
	const gy = gy0 < 0 ? 0 : gy0 > ny - 1 ? ny - 1 : gy0;
	let i0 = gx | 0;
	if (i0 >= nx) i0 = nx - 1;
	let j0 = gy | 0;
	if (j0 >= ny - 1) j0 = ny - 2;
	const sx = gx - i0;
	const sy = gy - j0;
	const row0 = j0 * uStride + i0;
	const row1 = row0 + uStride;
	const top = u[row0] + (u[row0 + 1] - u[row0]) * sx;
	const bot = u[row1] + (u[row1 + 1] - u[row1]) * sx;
	return top + (bot - top) * sy;
}

/**
 * Sample vertical velocity v(x, y) from staggered horizontal faces (i + 0.5, j).
 */
export function sampleV(v: Float32Array, nx: number, ny: number, x: number, y: number): number {
	const gx0 = x - 0.5;
	const gx = gx0 < 0 ? 0 : gx0 > nx - 1 ? nx - 1 : gx0;
	const gy = y < 0 ? 0 : y > ny ? ny : y;
	let i0 = gx | 0;
	if (i0 >= nx - 1) i0 = nx - 2;
	let j0 = gy | 0;
	if (j0 >= ny) j0 = ny - 1;
	const sx = gx - i0;
	const sy = gy - j0;
	const row0 = j0 * nx + i0;
	const row1 = row0 + nx;
	const top = v[row0] + (v[row0 + 1] - v[row0]) * sx;
	const bot = v[row1] + (v[row1 + 1] - v[row1]) * sx;
	return top + (bot - top) * sy;
}

function sampleCell(f: Float32Array, nx: number, ny: number, x: number, y: number): number {
	const gx0 = x - 0.5;
	const gy0 = y - 0.5;
	const gx = gx0 < 0 ? 0 : gx0 > nx - 1 ? nx - 1 : gx0;
	const gy = gy0 < 0 ? 0 : gy0 > ny - 1 ? ny - 1 : gy0;
	let i0 = gx | 0;
	if (i0 >= nx - 1) i0 = nx - 2;
	let j0 = gy | 0;
	if (j0 >= ny - 1) j0 = ny - 2;
	const sx = gx - i0;
	const sy = gy - j0;
	const row0 = j0 * nx + i0;
	const row1 = row0 + nx;
	const top = f[row0] + (f[row0 + 1] - f[row0]) * sx;
	const bot = f[row1] + (f[row1 + 1] - f[row1]) * sx;
	return top + (bot - top) * sy;
}

/**
 * Enforce inlet, zero-gradient outlet, free-slip channel walls, and
 * no-slip/impermeable solid obstacle boundary conditions.
 */
export function enforceBoundaryConditions(state: FluidState): void {
	const { nx, ny, u, v, solid, params } = state;
	const uStride = nx + 1;
	const U = params.inflowSpeed;

	// Tiny 0.15% free-stream inlet ripple breaks exact floating-point symmetry
	// so crossing Re_c with the slider naturally seeds vortex shedding, while
	// staying completely damped (< 0.003) below Re_c.
	const microRipple = 0.0015 * U * Math.sin(state.stepCount * 0.13);

	// Left inlet (i = 0) and right zero-gradient outlet (i = nx)
	for (let j = 0; j < ny; j++) {
		const row = j * uStride;
		u[row] = U;
		u[row + nx] = u[row + nx - 1];
	}

	// Top & bottom free-slip impermeable walls for v, plus inlet/outlet v
	for (let i = 0; i < nx; i++) {
		v[i] = 0;
		v[ny * nx + i] = 0;
	}
	for (let j = 1; j < ny; j++) {
		const row = j * nx;
		v[row] = microRipple;
		v[row + nx - 1] = v[row + nx - 2];
	}

	// Tiny deterministic startup seed directly in the near wake (steps 4..14 only)
	// decays rapidly to zero in laminar/twin-eddy regimes and accelerates shedding onset above Re_c.
	if (
		state.stepCount >= 4 &&
		state.stepCount <= 14 &&
		params.pressureProjection &&
		params.momentumAdvection
	) {
		const wakeI = Math.min(nx - 6, OBSTACLE_CENTER_X + 9);
		const wakeJ = Math.floor(ny / 2);
		for (let dj = -2; dj <= 2; dj++) {
			const j = wakeJ + dj;
			if (j <= 1 || j >= ny - 1) continue;
			const idx = j * nx + wakeI;
			if (solid[idx] === 0 && solid[idx - nx] === 0) {
				v[idx] += 0.035 * U;
			}
		}
	}

	// Solid obstacle faces: strict no-slip & impermeability
	for (let j = 0; j < ny; j++) {
		const cRow = j * nx;
		const uRow = j * uStride;
		for (let i = 0; i < nx; i++) {
			if (solid[cRow + i] === 1) {
				u[uRow + i] = 0;
				u[uRow + i + 1] = 0;
				v[cRow + i] = 0;
				v[(j + 1) * nx + i] = 0;
			}
		}
	}
}

/**
 * Second-order MacCormack advection with RK2 midpoint backtracing and
 * zero-allocation local min/max clamping (Selle et al., 2008) for staggered MAC u and v.
 */
function advectVelocityMacCormack(state: FluidState): void {
	const { nx, ny, dt, u, v, uTmp, vTmp, uAux, vAux, solid } = state;
	const uStride = nx + 1;
	const halfDt = 0.5 * dt;

	// 1. Forward semi-Lagrangian predictor for u -> uTmp
	uTmp.set(u);
	for (let j = 0; j < ny; j++) {
		const y = j + 0.5;
		const uRow = j * uStride;
		const cRow = j * nx;
		for (let i = 1; i < nx; i++) {
			if (solid[cRow + i] === 1 || solid[cRow + i - 1] === 1) {
				uTmp[uRow + i] = 0;
				continue;
			}
			const ux = u[uRow + i];
			const vy = sampleV(v, nx, ny, i, y);
			const mx = i - halfDt * ux;
			const my = y - halfDt * vy;
			const mux = sampleU(u, nx, ny, mx, my);
			const mvy = sampleV(v, nx, ny, mx, my);
			uTmp[uRow + i] = sampleU(u, nx, ny, i - dt * mux, y - dt * mvy);
		}
	}

	// 2. Forward semi-Lagrangian predictor for v -> vTmp
	vTmp.set(v);
	for (let j = 1; j < ny; j++) {
		const row = j * nx;
		const prevRow = row - nx;
		for (let i = 1; i < nx - 1; i++) {
			if (solid[row + i] === 1 || solid[prevRow + i] === 1) {
				vTmp[row + i] = 0;
				continue;
			}
			const x = i + 0.5;
			const ux = sampleU(u, nx, ny, x, j);
			const vy = v[row + i];
			const mx = x - halfDt * ux;
			const my = j - halfDt * vy;
			const mux = sampleU(u, nx, ny, mx, my);
			const mvy = sampleV(v, nx, ny, mx, my);
			vTmp[row + i] = sampleV(v, nx, ny, x - dt * mux, j - dt * mvy);
		}
	}

	// 3. Backward step + MacCormack error correction + zero-alloc local clamp for u -> uAux
	uAux.set(uTmp);
	for (let j = 0; j < ny; j++) {
		const y = j + 0.5;
		const uRow = j * uStride;
		const cRow = j * nx;
		for (let i = 1; i < nx; i++) {
			if (solid[cRow + i] === 1 || solid[cRow + i - 1] === 1) {
				uAux[uRow + i] = 0;
				continue;
			}
			const ux = u[uRow + i];
			const vy = sampleV(v, nx, ny, i, y);
			const mx = i - halfDt * ux;
			const my = y - halfDt * vy;
			const mux = sampleU(u, nx, ny, mx, my);
			const mvy = sampleV(v, nx, ny, mx, my);

			const fx = i - dt * mux;
			const fy = y - dt * mvy;
			const gx = fx < 0 ? 0 : fx > nx ? nx : fx;
			const gy0 = fy - 0.5;
			const gy = gy0 < 0 ? 0 : gy0 > ny - 1 ? ny - 1 : gy0;
			let i0 = gx | 0;
			if (i0 >= nx) i0 = nx - 1;
			let j0 = gy | 0;
			if (j0 >= ny - 1) j0 = ny - 2;
			const r0 = j0 * uStride + i0;
			const r1 = r0 + uStride;
			const a = u[r0];
			const b = u[r0 + 1];
			const c = u[r1];
			const d = u[r1 + 1];
			const lo = Math.min(a, b, c, d);
			const hi = Math.max(a, b, c, d);

			const uBack = sampleU(uTmp, nx, ny, i + dt * mux, y + dt * mvy);
			const corrected = uTmp[uRow + i] + 0.5 * (u[uRow + i] - uBack);
			const limited = corrected < lo ? lo : corrected > hi ? hi : corrected;
			uAux[uRow + i] =
				limited < -MAX_VEL_MAG ? -MAX_VEL_MAG : limited > MAX_VEL_MAG ? MAX_VEL_MAG : limited;
		}
	}

	// 4. Backward step + MacCormack error correction + zero-alloc local clamp for v -> vAux
	vAux.set(vTmp);
	for (let j = 1; j < ny; j++) {
		const row = j * nx;
		const prevRow = row - nx;
		for (let i = 1; i < nx - 1; i++) {
			if (solid[row + i] === 1 || solid[prevRow + i] === 1) {
				vAux[row + i] = 0;
				continue;
			}
			const x = i + 0.5;
			const ux = sampleU(u, nx, ny, x, j);
			const vy = v[row + i];
			const mx = x - halfDt * ux;
			const my = j - halfDt * vy;
			const mux = sampleU(u, nx, ny, mx, my);
			const mvy = sampleV(v, nx, ny, mx, my);

			const fx = x - dt * mux;
			const fy = j - dt * mvy;
			const gx0 = fx - 0.5;
			const gx = gx0 < 0 ? 0 : gx0 > nx - 1 ? nx - 1 : gx0;
			const gy = fy < 0 ? 0 : fy > ny ? ny : fy;
			let i0 = gx | 0;
			if (i0 >= nx - 1) i0 = nx - 2;
			let j0 = gy | 0;
			if (j0 >= ny) j0 = ny - 1;
			const r0 = j0 * nx + i0;
			const r1 = r0 + nx;
			const a = v[r0];
			const b = v[r0 + 1];
			const c = v[r1];
			const d = v[r1 + 1];
			const lo = Math.min(a, b, c, d);
			const hi = Math.max(a, b, c, d);

			const vBack = sampleV(vTmp, nx, ny, x + dt * mux, j + dt * mvy);
			const corrected = vTmp[row + i] + 0.5 * (v[row + i] - vBack);
			const limited = corrected < lo ? lo : corrected > hi ? hi : corrected;
			vAux[row + i] =
				limited < -MAX_VEL_MAG ? -MAX_VEL_MAG : limited > MAX_VEL_MAG ? MAX_VEL_MAG : limited;
		}
	}

	u.set(uAux);
	v.set(vAux);
}

/**
 * Unconditionally stable implicit viscous diffusion (I - nu * dt * Laplacian) u = u_rhs
 * solved via Red-Black Gauss-Seidel iterations.
 */
function diffuseVelocityImplicit(state: FluidState): void {
	const { nx, ny, dt, u, v, uTmp, vTmp, solid, params } = state;
	const a = params.viscosity * dt;
	if (a <= 1e-9) return;

	const uStride = nx + 1;
	const invDiag = 1 / (1 + 4 * a);

	// Diffuse u
	uTmp.set(u);
	for (let iter = 0; iter < DIFFUSION_ITERATIONS; iter++) {
		for (let parity = 0; parity < 2; parity++) {
			for (let j = 0; j < ny; j++) {
				const uRow = j * uStride;
				const cRow = j * nx;
				const jUp = j > 0 ? uRow - uStride : uRow;
				const jDn = j < ny - 1 ? uRow + uStride : uRow;
				const startI = 1 + ((j + parity) & 1);
				for (let i = startI; i < nx; i += 2) {
					if (solid[cRow + i] === 1 || solid[cRow + i - 1] === 1) {
						u[uRow + i] = 0;
						continue;
					}
					const sumNb = u[uRow + i - 1] + u[uRow + i + 1] + u[jUp + i] + u[jDn + i];
					u[uRow + i] = (uTmp[uRow + i] + a * sumNb) * invDiag;
				}
			}
		}
	}

	// Diffuse v
	vTmp.set(v);
	for (let iter = 0; iter < DIFFUSION_ITERATIONS; iter++) {
		for (let parity = 0; parity < 2; parity++) {
			for (let j = 1; j < ny; j++) {
				const row = j * nx;
				const prevRow = row - nx;
				const nextRow = row + nx;
				const startI = 1 + ((j + parity) & 1);
				for (let i = startI; i < nx - 1; i += 2) {
					if (solid[row + i] === 1 || solid[prevRow + i] === 1) {
						v[row + i] = 0;
						continue;
					}
					const sumNb = v[row + i - 1] + v[row + i + 1] + v[prevRow + i] + v[nextRow + i];
					v[row + i] = (vTmp[row + i] + a * sumNb) * invDiag;
				}
			}
		}
	}
}

/**
 * Compute cell-centered discrete divergence div(u) = (u_{i+1,j} - u_{i,j}) + (v_{i,j+1} - v_{i,j}).
 */
export function computeDivergenceField(state: FluidState): void {
	const { nx, ny, u, v, div, solid } = state;
	const uStride = nx + 1;
	for (let j = 0; j < ny; j++) {
		const cRow = j * nx;
		const uRow = j * uStride;
		const vNext = cRow + nx;
		for (let i = 0; i < nx; i++) {
			if (solid[cRow + i] === 1) {
				div[cRow + i] = 0;
			} else {
				div[cRow + i] = u[uRow + i + 1] - u[uRow + i] + (v[vNext + i] - v[cRow + i]);
			}
		}
	}
}

/**
 * Helmholtz-Hodge pressure projection on the staggered MAC grid:
 * Solves Laplacian(p) = div(u*) via warm-started Red-Black SOR with Neumann
 * walls/obstacles and Dirichlet p = 0 at the right outlet, then subtracts grad(p).
 */
function projectVelocity(state: FluidState): void {
	const { nx, ny, u, v, p, div, solid } = state;
	const uStride = nx + 1;

	computeDivergenceField(state);

	for (let j = 0; j < ny; j++) {
		const cRow = j * nx;
		p[cRow + nx - 1] = 0;
		for (let i = 0; i < nx - 1; i++) {
			if (solid[cRow + i] === 1) p[cRow + i] = 0;
		}
	}

	const omega = POISSON_OMEGA;
	const nxMinus1 = nx - 1;
	const nyMinus1 = ny - 1;

	for (let iter = 0; iter < POISSON_ITERATIONS; iter++) {
		for (let parity = 0; parity < 2; parity++) {
			for (let j = 0; j < ny; j++) {
				const cRow = j * nx;
				const startI = (j + parity) & 1;
				for (let i = startI; i < nxMinus1; i += 2) {
					const idx = cRow + i;
					if (solid[idx] === 1) continue;

					let sumP = 0;
					let nFluid = 0;

					if (i > 0 && solid[idx - 1] === 0) {
						sumP += p[idx - 1];
						nFluid++;
					}
					if (solid[idx + 1] === 0) {
						sumP += p[idx + 1];
						nFluid++;
					}
					if (j > 0 && solid[idx - nx] === 0) {
						sumP += p[idx - nx];
						nFluid++;
					}
					if (j < nyMinus1 && solid[idx + nx] === 0) {
						sumP += p[idx + nx];
						nFluid++;
					}

					if (nFluid > 0) {
						const gs = (sumP - div[idx]) / nFluid;
						p[idx] = p[idx] + omega * (gs - p[idx]);
					}
				}
			}
		}
	}

	for (let j = 0; j < ny; j++) {
		const cRow = j * nx;
		const uRow = j * uStride;
		for (let i = 1; i < nx; i++) {
			if (solid[cRow + i] === 0 && solid[cRow + i - 1] === 0) {
				const val = u[uRow + i] - (p[cRow + i] - p[cRow + i - 1]);
				u[uRow + i] = val < -MAX_VEL_MAG ? -MAX_VEL_MAG : val > MAX_VEL_MAG ? MAX_VEL_MAG : val;
			} else {
				u[uRow + i] = 0;
			}
		}
	}

	for (let j = 1; j < ny; j++) {
		const row = j * nx;
		const prevRow = row - nx;
		for (let i = 0; i < nxMinus1; i++) {
			if (solid[row + i] === 0 && solid[prevRow + i] === 0) {
				const val = v[row + i] - (p[row + i] - p[prevRow + i]);
				v[row + i] = val < -MAX_VEL_MAG ? -MAX_VEL_MAG : val > MAX_VEL_MAG ? MAX_VEL_MAG : val;
			} else {
				v[row + i] = 0;
			}
		}
	}

	enforceBoundaryConditions(state);
	computeDivergenceField(state);
}

/**
 * Compute cell-centered signed vorticity omega = dv/dx - du/dy.
 */
export function computeVorticityField(state: FluidState): void {
	const { nx, ny, u, v, vorticity, solid } = state;
	const uStride = nx + 1;
	const nxMinus1 = nx - 1;
	const nyMinus1 = ny - 1;

	for (let j = 0; j < ny; j++) {
		const cRow = j * nx;
		const uRowUp = (j + 1) * uStride;
		const uRowDn = (j - 1) * uStride;
		const vNext = cRow + nx;
		for (let i = 0; i < nx; i++) {
			if (solid[cRow + i] === 1 || i === 0 || i === nxMinus1 || j === 0 || j === nyMinus1) {
				vorticity[cRow + i] = 0;
				continue;
			}
			const vRight = 0.5 * (v[cRow + i + 1] + v[vNext + i + 1]);
			const vLeft = 0.5 * (v[cRow + i - 1] + v[vNext + i - 1]);
			const uUp = 0.5 * (u[uRowUp + i] + u[uRowUp + i + 1]);
			const uDown = 0.5 * (u[uRowDn + i] + u[uRowDn + i + 1]);
			vorticity[cRow + i] = 0.5 * (vRight - vLeft) - 0.5 * (uUp - uDown);
		}
	}
}

/**
 * Advect passive scalar dye field with RK2 midpoint semi-Lagrangian +
 * zero-allocation MacCormack correction so dye filaments stay crisp.
 */
function advectScalarField(state: FluidState, field: Float32Array, decay: number): void {
	const { nx, ny, dt, u, v, solid, dyeTmp, dyeAux } = state;
	const halfDt = 0.5 * dt;

	for (let j = 0; j < ny; j++) {
		const y = j + 0.5;
		const row = j * nx;
		for (let i = 0; i < nx; i++) {
			if (solid[row + i] === 1) {
				dyeTmp[row + i] = 0;
				continue;
			}
			const x = i + 0.5;
			const ux = sampleU(u, nx, ny, x, y);
			const vy = sampleV(v, nx, ny, x, y);
			const mx = x - halfDt * ux;
			const my = y - halfDt * vy;
			const mux = sampleU(u, nx, ny, mx, my);
			const mvy = sampleV(v, nx, ny, mx, my);
			dyeTmp[row + i] = sampleCell(field, nx, ny, x - dt * mux, y - dt * mvy);
		}
	}

	for (let j = 0; j < ny; j++) {
		const y = j + 0.5;
		const row = j * nx;
		for (let i = 0; i < nx; i++) {
			if (solid[row + i] === 1) {
				dyeAux[row + i] = 0;
				continue;
			}
			const x = i + 0.5;
			const ux = sampleU(u, nx, ny, x, y);
			const vy = sampleV(v, nx, ny, x, y);
			const mx = x - halfDt * ux;
			const my = y - halfDt * vy;
			const mux = sampleU(u, nx, ny, mx, my);
			const mvy = sampleV(v, nx, ny, mx, my);

			const fx = x - dt * mux;
			const fy = y - dt * mvy;
			const gx0 = fx - 0.5;
			const gy0 = fy - 0.5;
			const gx = gx0 < 0 ? 0 : gx0 > nx - 1 ? nx - 1 : gx0;
			const gy = gy0 < 0 ? 0 : gy0 > ny - 1 ? ny - 1 : gy0;
			let i0 = gx | 0;
			if (i0 >= nx - 1) i0 = nx - 2;
			let j0 = gy | 0;
			if (j0 >= ny - 1) j0 = ny - 2;
			const r0 = j0 * nx + i0;
			const r1 = r0 + nx;
			const a = field[r0];
			const b = field[r0 + 1];
			const c = field[r1];
			const d = field[r1 + 1];
			const lo = Math.min(a, b, c, d);
			const hi = Math.max(a, b, c, d);

			const back = sampleCell(dyeTmp, nx, ny, x + dt * mux, y + dt * mvy);
			const corrected = dyeTmp[row + i] + 0.5 * (field[row + i] - back);
			const limited = (corrected < lo ? lo : corrected > hi ? hi : corrected) * decay;
			dyeAux[row + i] = limited < 0 ? 0 : limited > 1 ? 1 : limited;
		}
	}

	field.set(dyeAux);
}

function injectInletDyeRake(state: FluidState): void {
	const { nx, ny, solid, dyeUpper, dyeLower } = state;
	const cy = ny * 0.5;

	for (let j = 2; j < ny - 2; j++) {
		const dy = j + 0.5 - cy;
		const row = j * nx;
		const upperMain = dy <= -0.5 && dy >= -10.0 ? Math.exp(-Math.pow((dy + 4.8) / 3.6, 2)) : 0;
		const upperOuter = Math.exp(-Math.pow((dy + 19) / 1.3, 2)) * 0.65;
		const upperVal = Math.min(1, upperMain + upperOuter);

		const lowerMain = dy >= 0.5 && dy <= 10.0 ? Math.exp(-Math.pow((dy - 4.8) / 3.6, 2)) : 0;
		const lowerOuter = Math.exp(-Math.pow((dy - 19) / 1.3, 2)) * 0.65;
		const lowerVal = Math.min(1, lowerMain + lowerOuter);

		for (let i = 0; i <= 2; i++) {
			if (solid[row + i] === 1) continue;
			if (upperVal > 0.04) dyeUpper[row + i] = Math.max(dyeUpper[row + i], upperVal);
			if (lowerVal > 0.04) dyeLower[row + i] = Math.max(dyeLower[row + i], lowerVal);
		}
	}
}

/**
 * Advance passive Lagrangian tracer particles using RK2 midpoint integration.
 * When pressure projection is disabled, tracers compress and pile up visibly
 * against the obstacle nose rather than parting smoothly around it.
 */
function advectTracers(state: FluidState): void {
	const { nx, ny, dt, u, v, solid, tracers, params } = state;
	const tx = tracers.x;
	const ty = tracers.y;
	const tBand = tracers.band;
	const tAge = tracers.age;
	const projOn = params.pressureProjection;

	for (let k = 0; k < tracers.count; k++) {
		const px = tx[k];
		const py = ty[k];

		const u1 = sampleU(u, nx, ny, px, py);
		const v1 = sampleV(v, nx, ny, px, py);
		const mx = clamp(px + 0.5 * dt * u1, 0.5, nx - 0.5);
		const my = clamp(py + 0.5 * dt * v1, 1.0, ny - 1.0);
		const u2 = sampleU(u, nx, ny, mx, my);
		const v2 = sampleV(v, nx, ny, mx, my);

		let nxPos = px + dt * u2;
		let nyPos = clamp(py + dt * v2, 1.2, ny - 1.2);
		tAge[k] += 1;

		const ci = clamp(nxPos | 0, 0, nx - 1);
		const cj = clamp(nyPos | 0, 0, ny - 1);
		const hitSolid = solid[cj * nx + ci] === 1;

		if (hitSolid) {
			if (projOn) {
				const dyFromCenter = py - OBSTACLE_CENTER_Y;
				const nudgeY = dyFromCenter >= 0 ? 0.65 : -0.65;
				nxPos = px;
				nyPos = clamp(py + nudgeY, 1.5, ny - 1.5);
				const ni = clamp(nxPos | 0, 0, nx - 1);
				const nj = clamp(nyPos | 0, 0, ny - 1);
				if (solid[nj * nx + ni] === 1) {
					nxPos = 1.2 + nextRand(state) * 2.0;
					nyPos = 5 + nextRand(state) * (ny - 10);
					tBand[k] = nyPos < ny * 0.5 ? 0 : 1;
					tAge[k] = 0;
				}
			} else {
				nxPos = px;
				nyPos = py;
				if (tAge[k] > 320) {
					nxPos = 1.2 + nextRand(state) * 2.0;
					nyPos = 5 + nextRand(state) * (ny - 10);
					tBand[k] = nyPos < ny * 0.5 ? 0 : 1;
					tAge[k] = 0;
				}
			}
		}

		if (nxPos >= nx - 1.5 || nxPos < 0.5 || tAge[k] > 520) {
			nxPos = 1.0 + nextRand(state) * 2.2;
			nyPos = 5 + nextRand(state) * (ny - 10);
			tBand[k] = nyPos < ny * 0.5 ? 0 : 1;
			tAge[k] = 0;
		}

		tx[k] = nxPos;
		ty[k] = nyPos;
	}
}

/**
 * Advance the 2D incompressible Navier-Stokes solver by one or more steps:
 *   1. Nonlinear momentum advection: u* = u^n - dt (u . grad) u   (optional toggle)
 *   2. Implicit viscous diffusion:   (I - nu dt Laplacian) u** = u*
 *   3. Helmholtz-Hodge projection:   solve Laplacian(p) = div(u**), u^{n+1} = u** - grad(p) (optional toggle)
 *   4. Passive dye & Lagrangian tracer transport + wake probe sampling.
 */
export function stepFluid(state: FluidState, substeps: number = 1): void {
	const count = Math.max(1, Math.floor(substeps));

	for (let s = 0; s < count; s++) {
		state.stepCount += 1;
		state.simTime += state.dt;

		enforceBoundaryConditions(state);

		if (state.params.momentumAdvection) {
			advectVelocityMacCormack(state);
			enforceBoundaryConditions(state);
		}

		diffuseVelocityImplicit(state);
		enforceBoundaryConditions(state);

		if (state.params.pressureProjection) {
			projectVelocity(state);
		} else {
			state.p.fill(0);
			computeDivergenceField(state);
		}

		computeVorticityField(state);

		injectInletDyeRake(state);
		advectScalarField(state, state.dyeUpper, 0.9985);
		advectScalarField(state, state.dyeLower, 0.9985);
		advectTracers(state);

		if (state.stepCount % 2 === 0) {
			const px = state.probe.x + 0.5;
			const py = state.probe.y + 0.5;
			const vSample = sampleV(state.v, state.nx, state.ny, px, py);
			const wSample = state.vorticity[state.probe.y * state.nx + state.probe.x];
			state.probeHistory.push({
				time: state.simTime,
				v: vSample,
				vorticity: wSample
			});
			if (state.probeHistory.length > MAX_PROBE_HISTORY) {
				state.probeHistory.shift();
			}
		}
	}
}
