/**
 * Deterministic 32-bit PRNG (Mulberry32) so all solver trajectories,
 * tracer seeding, and unit tests remain strictly reproducible.
 */
export function nextRand(state: { rngState: number }): number {
	let t = (state.rngState + 0x6d2b79f5) | 0;
	state.rngState = t;
	t = Math.imul(t ^ (t >>> 15), t | 1);
	t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
