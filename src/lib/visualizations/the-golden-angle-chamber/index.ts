import { detectParastichies } from './parastichy.ts';
import { findNearestConvergent, generateSeeds, normalizeParams } from './phyllotaxis.ts';
import type {
	ChamberAnalysis,
	ChamberParams,
	ConvergentInfo,
	ParastichyResult,
	RadialLaw
} from './types.ts';
import { computeVoronoiTessellation } from './voronoi.ts';

export * from './types.ts';
export * from './phyllotaxis.ts';
export * from './voronoi.ts';
export * from './parastichy.ts';
export * from './spectrum.ts';
export * from './presets.ts';
export * from './render.ts';

function classifyRegime(
	radialLaw: RadialLaw,
	areaCV: number,
	minNearestNorm: number,
	packingEfficiency: number,
	parastichy: ParastichyResult,
	nearestConvergent: ConvergentInfo
): string {
	if (radialLaw !== 'vogel' && areaCV > 0.35) {
		return radialLaw === 'linear' ? 'Linear Radial Crowding' : 'Exponential Radial Skew';
	}
	if (
		parastichy.classification.startsWith('Rational Spoke Trap') ||
		(nearestConvergent.den <= 21 && nearestConvergent.errorDeg < 0.25)
	) {
		return 'Rational Spoke Trap';
	}
	const isNobleParastichy =
		parastichy.classification.startsWith('Fibonacci') ||
		parastichy.classification.startsWith('Lucas');
	if (
		packingEfficiency >= 78 ||
		(radialLaw === 'vogel' && isNobleParastichy && minNearestNorm >= 0.82)
	) {
		return 'Optimal Noble Packing';
	}
	if (packingEfficiency >= 50) {
		return 'Drifted Quasi-Spiral';
	}
	return 'Resonant Spoke Collapse';
}

export function analyzeChamber(params: Partial<ChamberParams> = {}): ChamberAnalysis {
	const norm = normalizeParams(params);
	const placements = generateSeeds(norm);
	const vor = computeVoronoiTessellation(placements, norm.diskRadius, {
		includePolygons: true,
		includeEdges: true
	});
	const parastichy = detectParastichies(placements, vor.edges);
	const nearestConvergent = findNearestConvergent(norm.angleDeg);
	const regimeLabel = classifyRegime(
		norm.radialLaw,
		vor.areaCV,
		vor.minNearestNorm,
		vor.packingEfficiency,
		parastichy,
		nearestConvergent
	);

	return {
		params: norm,
		seeds: vor.cells,
		totalVoronoiArea: vor.totalVoronoiArea,
		diskArea: vor.diskArea,
		areaErrorRel: vor.areaErrorRel,
		meanCellArea: vor.meanCellArea,
		areaCV: vor.areaCV,
		areaMinMaxRatio: vor.areaMinMaxRatio,
		minNearestNorm: vor.minNearestNorm,
		packingEfficiency: vor.packingEfficiency,
		parastichy,
		nearestConvergent,
		regimeLabel
	};
}
