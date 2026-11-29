import { DEFAULT_CYLINDER_DIAMETER } from './obstacles';
import type { PresetId, PresetSpec } from './types';

export const PRESETS: readonly PresetSpec[] = [
	{
		id: 'karman-vortex-street',
		label: '3. Kármán Vortex Street (Re ≈ 180)',
		shortLabel: 'Kármán Vortex Street',
		regimeTag: 'Re ≈ 180 · Periodic shedding',
		takeaway:
			'Above the critical Reynolds threshold, inertia outpaces viscous smoothing: the wake breaks symmetry and sheds alternating clockwise and counter-clockwise vortices.',
		defaultLayer: 'dye',
		showTracers: true,
		showVectors: false,
		warmupSteps: 420,
		params: {
			inflowSpeed: 0.6,
			viscosity: 0.04,
			obstacleDiameter: DEFAULT_CYLINDER_DIAMETER,
			pressureProjection: true,
			momentumAdvection: true,
			obstacleKind: 'cylinder'
		}
	},
	{
		id: 'smooth-laminar',
		label: '1. Smooth Laminar Stream (Re ≈ 6)',
		shortLabel: 'Smooth Laminar',
		regimeTag: 'Re ≈ 6 · Viscous symmetry',
		takeaway:
			'Strong viscosity smears out shear before swirls can detach. Streamlines glide symmetrically around the stone and rejoin smoothly behind it.',
		defaultLayer: 'dye',
		showTracers: true,
		showVectors: false,
		warmupSteps: 220,
		params: {
			inflowSpeed: 0.4,
			viscosity: 0.8,
			obstacleDiameter: DEFAULT_CYLINDER_DIAMETER,
			pressureProjection: true,
			momentumAdvection: true,
			obstacleKind: 'cylinder'
		}
	},
	{
		id: 'twin-eddies',
		label: '2. Twin Attached Eddies (Re ≈ 24)',
		shortLabel: 'Twin Attached Eddies',
		regimeTag: 'Re ≈ 24 · Steady wake bubbles',
		takeaway:
			'Flow separates past the stone shoulders into two counter-rotating eddies pinned behind the obstacle — still symmetric and steady, without alternating shedding.',
		defaultLayer: 'vorticity',
		showTracers: true,
		showVectors: false,
		warmupSteps: 280,
		params: {
			inflowSpeed: 0.48,
			viscosity: 0.24,
			obstacleDiameter: DEFAULT_CYLINDER_DIAMETER,
			pressureProjection: true,
			momentumAdvection: true,
			obstacleKind: 'cylinder'
		}
	},
	{
		id: 'incompressibility-off',
		label: '4. Incompressibility Turned Off (∇·u ≠ 0)',
		shortLabel: 'Projection Off',
		regimeTag: '∇·u unconstrained · Nose pile-up',
		takeaway:
			'Without Helmholtz–Hodge pressure projection, fluid stops steering around the obstacle: divergence spikes and tracer particles compress into a wedge against the nose.',
		defaultLayer: 'dye',
		showTracers: true,
		showVectors: true,
		warmupSteps: 180,
		params: {
			inflowSpeed: 0.6,
			viscosity: 0.04,
			obstacleDiameter: DEFAULT_CYLINDER_DIAMETER,
			pressureProjection: false,
			momentumAdvection: true,
			obstacleKind: 'cylinder'
		}
	}
] as const;

export const ORDERED_PRESET_IDS: readonly PresetId[] = [
	'smooth-laminar',
	'twin-eddies',
	'karman-vortex-street',
	'incompressibility-off'
];

export function getPresetById(id: PresetId): PresetSpec {
	return PRESETS.find((p) => p.id === id) ?? PRESETS[0];
}
