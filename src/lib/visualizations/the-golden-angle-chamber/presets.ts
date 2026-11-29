import { GOLDEN_ANGLE_DEG, LUCAS_ANGLE_DEG, type ChamberPreset, type PresetId } from './types.ts';

export const CHAMBER_PRESETS: readonly ChamberPreset[] = [
	{
		id: 'golden',
		label: 'Golden Angle (137.508°)',
		angleDeg: GOLDEN_ANGLE_DEG,
		seedCount: 300,
		radialLaw: 'vogel',
		takeaway:
			'360°/φ² avoids every low-order rational resonance, maximizing Voronoi uniformity and locking into (21, 34) Fibonacci spirals.'
	},
	{
		id: 'rational-trap',
		label: 'Rational Trap (135° = 3/8)',
		angleDeg: 135,
		seedCount: 300,
		radialLaw: 'vogel',
		takeaway:
			'Exact 3/8 of a turn locks seeds onto 8 straight radial spokes, collapsing nearest-neighbor gaps.'
	},
	{
		id: 'half-degree-drift',
		label: 'Half-Degree Drift (138.0°)',
		angleDeg: 138,
		seedCount: 300,
		radialLaw: 'vogel',
		takeaway:
			'Nudging +0.49° past the Golden Angle enters the 23/60 corridor, shearing cells and dropping packing efficiency.'
	},
	{
		id: 'linear-failure',
		label: 'Linear Radius (r ∝ n)',
		angleDeg: GOLDEN_ANGLE_DEG,
		seedCount: 300,
		radialLaw: 'linear',
		takeaway:
			'Even the Golden Angle fails without Vogel’s √n law: linear radii overcrowd the center and starve the rim.'
	},
	{
		id: 'lucas',
		label: 'Lucas Angle (99.502°)',
		angleDeg: LUCAS_ANGLE_DEG,
		seedCount: 300,
		radialLaw: 'vogel',
		takeaway:
			'The noble tail [0; 3, 1, 1, 1, …] avoids spoke collapse nearly as well as φ, weaving Lucas (18, 29) parastichies.'
	}
];

export function getPresetById(id: PresetId): ChamberPreset {
	const found = CHAMBER_PRESETS.find((preset) => preset.id === id);
	return found ?? CHAMBER_PRESETS[0];
}
