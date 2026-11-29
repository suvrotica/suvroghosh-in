export const GOLDEN_ANGLE_DEG = 180 * (3 - Math.sqrt(5));
export const LUCAS_ANGLE_DEG = 360 / (2 + (1 + Math.sqrt(5)) / 2);

export type RadialLaw = 'vogel' | 'linear' | 'exponential';

export type PresetId =
	| 'golden'
	| 'rational-trap'
	| 'half-degree-drift'
	| 'linear-failure'
	| 'lucas';

export interface Point2D {
	x: number;
	y: number;
}

export interface ChamberParams {
	angleDeg: number;
	seedCount: number;
	radialLaw: RadialLaw;
	showVoronoi: boolean;
	showParastichy: boolean;
	diskRadius: number;
}

export interface SeedPlacement {
	index: number;
	x: number;
	y: number;
	r: number;
	theta: number;
}

export interface SeedCell {
	index: number;
	x: number;
	y: number;
	r: number;
	theta: number;
	area: number;
	polygon: Point2D[];
	nearestDist: number;
	neighborCount: number;
}

export interface VoronoiEdge {
	i: number;
	j: number;
	length: number;
}

export interface ParastichyResult {
	cwCount: number;
	ccwCount: number;
	cwChains: number[][];
	ccwChains: number[][];
	classification: string;
}

export interface ConvergentInfo {
	num: number;
	den: number;
	angleDeg: number;
	errorDeg: number;
	continuedFraction: string;
}

export interface ChamberAnalysis {
	params: ChamberParams;
	seeds: SeedCell[];
	totalVoronoiArea: number;
	diskArea: number;
	areaErrorRel: number;
	meanCellArea: number;
	areaCV: number;
	areaMinMaxRatio: number;
	minNearestNorm: number;
	packingEfficiency: number;
	parastichy: ParastichyResult;
	nearestConvergent: ConvergentInfo;
	regimeLabel: string;
}

export interface ChamberPreset {
	id: PresetId;
	label: string;
	angleDeg: number;
	seedCount: number;
	radialLaw: RadialLaw;
	takeaway: string;
}

export interface SpectrumSample {
	angleDeg: number;
	areaCV: number;
	minNearestNorm: number;
	packingEfficiency: number;
}

export interface RationalMarker {
	num: number;
	den: number;
	angleDeg: number;
	label: string;
}

export const DEFAULT_CHAMBER_PARAMS: ChamberParams = {
	angleDeg: GOLDEN_ANGLE_DEG,
	seedCount: 300,
	radialLaw: 'vogel',
	showVoronoi: true,
	showParastichy: true,
	diskRadius: 1
};
