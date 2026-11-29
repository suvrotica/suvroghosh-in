export type PresetId =
	| 'smooth-laminar'
	| 'twin-eddies'
	| 'karman-vortex-street'
	| 'incompressibility-off';

export type ObstacleKind = 'cylinder' | 'foil' | 'dual' | 'flat-plate';

export type LayerView = 'dye' | 'vorticity' | 'velocity' | 'pressure';

export type CanvasTool = 'paint-solid' | 'erase-solid' | 'inject-dye' | 'move-probe';

export type LabTheme = 'dark' | 'light';

export interface FlowParams {
	/** Uniform inflow speed U (grid cells per sim time unit). */
	inflowSpeed: number;
	/** Kinematic viscosity nu (grid cells^2 per sim time unit). */
	viscosity: number;
	/** Characteristic obstacle cross-stream diameter D (grid cells). */
	obstacleDiameter: number;
	/** Toggle Helmholtz-Hodge pressure projection (div u = 0). */
	pressureProjection: boolean;
	/** Toggle nonlinear momentum advection ((u . grad) u). */
	momentumAdvection: boolean;
	/** Obstacle preset kind. */
	obstacleKind: ObstacleKind;
}

export interface PresetSpec {
	id: PresetId;
	label: string;
	shortLabel: string;
	regimeTag: string;
	takeaway: string;
	defaultLayer: LayerView;
	showTracers: boolean;
	showVectors: boolean;
	warmupSteps: number;
	params: FlowParams;
}

export interface ProbePoint {
	x: number;
	y: number;
}

export interface ProbeSample {
	time: number;
	v: number;
	vorticity: number;
}

export interface FlowDiagnostics {
	reynolds: number;
	maxDivergence: number;
	rmsDivergence: number;
	maxVorticity: number;
	maxSpeed: number;
	probeAmplitude: number;
	sheddingFrequency: number | null;
	strouhal: number | null;
	regimeStatus: string;
	noseTracerCount: number;
}

export interface TracerParticles {
	count: number;
	x: Float32Array;
	y: Float32Array;
	/** Band index: 0 = upper (cyan), 1 = lower (amber). */
	band: Uint8Array;
	/** Age in steps for gentle visual fade-in at inlet. */
	age: Float32Array;
}

export interface FluidState {
	nx: number;
	ny: number;
	dt: number;
	stepCount: number;
	simTime: number;
	seed: number;
	rngState: number;
	params: FlowParams;

	/** Horizontal velocity on vertical faces: (nx + 1) * ny */
	u: Float32Array;
	/** Vertical velocity on horizontal faces: nx * (ny + 1) */
	v: Float32Array;
	/** Scratch buffers for MacCormack advection & implicit diffusion */
	uTmp: Float32Array;
	vTmp: Float32Array;
	uAux: Float32Array;
	vAux: Float32Array;

	/** Cell-centered pressure field: nx * ny */
	p: Float32Array;
	/** Cell-centered divergence residual after step: nx * ny */
	div: Float32Array;
	/** Cell-centered signed vorticity curl(u): nx * ny */
	vorticity: Float32Array;

	/** Dual-band passive dye concentrations at cell centers: nx * ny */
	dyeUpper: Float32Array;
	dyeLower: Float32Array;
	dyeTmp: Float32Array;
	dyeAux: Float32Array;

	/** Solid obstacle mask: 1 = solid, 0 = fluid (nx * ny) */
	solid: Uint8Array;

	/** Passive Lagrangian tracer particles */
	tracers: TracerParticles;

	/** Downstream wake probe coordinates (cell indices) */
	probe: ProbePoint;
	/** Rolling history of wake probe samples */
	probeHistory: ProbeSample[];
}
