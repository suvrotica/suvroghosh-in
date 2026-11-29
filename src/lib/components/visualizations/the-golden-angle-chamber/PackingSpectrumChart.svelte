<script lang="ts">
	import type {
		RationalMarker,
		SpectrumSample
	} from '$lib/visualizations/the-golden-angle-chamber';

	export type SpectrumWindowMode = 'golden' | 'lucas' | 'wide';

	type Props = {
		samples: SpectrumSample[];
		markers: RationalMarker[];
		angleDeg: number;
		windowMode: SpectrumWindowMode;
		minDeg: number;
		maxDeg: number;
		theme: 'dark' | 'light';
		onWindowChange: (mode: SpectrumWindowMode) => void;
		onAngleSelect: (angleDeg: number) => void;
	};

	let {
		samples,
		markers,
		angleDeg,
		windowMode,
		minDeg,
		maxDeg,
		theme,
		onWindowChange,
		onAngleSelect
	}: Props = $props();

	const WIDTH = 640;
	const HEIGHT = 216;
	const PAD_LEFT = 46;
	const PAD_RIGHT = 18;
	const PAD_TOP = 28;
	const PAD_BOTTOM = 30;
	const PLOT_W = WIDTH - PAD_LEFT - PAD_RIGHT;
	const PLOT_H = HEIGHT - PAD_TOP - PAD_BOTTOM;

	function clamp(v: number, lo: number, hi: number): number {
		if (!Number.isFinite(v)) return lo;
		return v < lo ? lo : v > hi ? hi : v;
	}

	function mapX(deg: number): number {
		const span = Math.max(1e-6, maxDeg - minDeg);
		const t = clamp((deg - minDeg) / span, 0, 1);
		return PAD_LEFT + t * PLOT_W;
	}

	function mapY(score: number): number {
		const s = clamp(score, 0, 100);
		return PAD_TOP + (1 - s / 100) * PLOT_H;
	}

	const safeAngle = $derived(Number.isFinite(angleDeg) ? clamp(angleDeg, 0, 180) : 137.508);
	const clampedCursorDeg = $derived(clamp(safeAngle, minDeg, maxDeg));
	const isOutsideWindow = $derived(safeAngle < minDeg - 1e-6 || safeAngle > maxDeg + 1e-6);

	const curveD = $derived.by(() => {
		if (samples.length < 2) return '';
		const parts: string[] = [];
		for (let i = 0; i < samples.length; i += 1) {
			const s = samples[i]!;
			const x = mapX(s.angleDeg);
			const y = mapY(s.packingEfficiency);
			parts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
		}
		return parts.join(' ');
	});

	const cursorScore = $derived.by(() => {
		if (samples.length === 0) return 0;
		const first = samples[0]!;
		const last = samples[samples.length - 1]!;
		if (clampedCursorDeg <= first.angleDeg) return clamp(first.packingEfficiency, 0, 100);
		if (clampedCursorDeg >= last.angleDeg) return clamp(last.packingEfficiency, 0, 100);
		for (let i = 0; i < samples.length - 1; i += 1) {
			const a = samples[i]!;
			const b = samples[i + 1]!;
			if (clampedCursorDeg >= a.angleDeg && clampedCursorDeg <= b.angleDeg) {
				const span = b.angleDeg - a.angleDeg;
				const t = span > 1e-9 ? (clampedCursorDeg - a.angleDeg) / span : 0;
				const val = a.packingEfficiency + (b.packingEfficiency - a.packingEfficiency) * t;
				return clamp(val, 0, 100);
			}
		}
		return clamp(last.packingEfficiency, 0, 100);
	});

	const cursorX = $derived(mapX(clampedCursorDeg));
	const cursorY = $derived(mapY(cursorScore));

	interface PlacedMarker {
		label: string;
		x: number;
		angleDeg: number;
		showLabel: boolean;
		row: 0 | 1;
	}

	const visibleMarkers = $derived.by(() => {
		// Prioritize lowest-denominator rationals so key traps (3/8, 5/13, 8/21, 13/34) stay labeled
		const byDen = [...markers].sort((a, b) => a.den - b.den || a.angleDeg - b.angleDeg);
		const placed: PlacedMarker[] = [];
		const rowXs: [number[], number[]] = [[], []];

		for (const m of byDen) {
			const x = mapX(m.angleDeg);
			if (placed.some((p) => Math.abs(p.x - x) < 12)) continue;
			const fitsRow0 = rowXs[0].every((rx) => Math.abs(rx - x) >= 34);
			const fitsRow1 = rowXs[1].every((rx) => Math.abs(rx - x) >= 34);
			let showLabel = false;
			let row: 0 | 1 = 0;
			if (fitsRow0) {
				showLabel = true;
				row = 0;
				rowXs[0].push(x);
			} else if (fitsRow1) {
				showLabel = true;
				row = 1;
				rowXs[1].push(x);
			}
			placed.push({
				label: m.label,
				x,
				angleDeg: m.angleDeg,
				showLabel,
				row
			});
			if (placed.length >= 10) break;
		}
		return placed.sort((a, b) => a.angleDeg - b.angleDeg);
	});

	const midTickDeg = $derived((minDeg + maxDeg) / 2);

	const gridStroke = $derived(theme === 'dark' ? 'rgba(148,163,184,0.2)' : 'rgba(30,41,59,0.16)');
	const axisTextFill = $derived(theme === 'dark' ? '#cbd5e1' : '#334155');
	const markerStroke = $derived(
		theme === 'dark' ? 'rgba(248,113,113,0.62)' : 'rgba(185,28,28,0.60)'
	);
	const markerTextFill = $derived(theme === 'dark' ? '#fca5a5' : '#991b1b');
	const curveStroke = $derived(theme === 'dark' ? '#f5b841' : '#9a5b00');
	const cursorStroke = $derived(theme === 'dark' ? '#38bdf8' : '#0369a1');
	const circleHalo = $derived(theme === 'dark' ? '#0b1017' : '#ffffff');

	const WINDOW_OPTIONS: readonly { id: SpectrumWindowMode; label: string }[] = [
		{ id: 'golden', label: '134°–141°' },
		{ id: 'lucas', label: '96°–103°' },
		{ id: 'wide', label: '0°–180°' }
	];

	function handleSvgPointerDown(event: PointerEvent): void {
		const svg = event.currentTarget as SVGSVGElement | null;
		if (!svg) return;
		const rect = svg.getBoundingClientRect();
		if (rect.width <= 0) return;
		const viewX = ((event.clientX - rect.left) / rect.width) * WIDTH;
		const t = clamp((viewX - PAD_LEFT) / PLOT_W, 0, 1);
		const nextDeg = Number((minDeg + t * (maxDeg - minDeg)).toFixed(2));
		onAngleSelect(nextDeg);
	}
</script>

<div class="gac-spectrum-card" data-testid="gac-spectrum-chart">
	<div class="gac-spectrum-card__head">
		<h2 class="gac-spectrum-card__title">Packing Uniformity Spectrum (Fixed 0–100 Scale)</h2>
		<div class="gac-spectrum-windows" role="group" aria-label="Spectrum angle window">
			{#each WINDOW_OPTIONS as opt (opt.id)}
				<button
					type="button"
					class="gac-btn"
					aria-pressed={windowMode === opt.id}
					onclick={() => onWindowChange(opt.id)}
				>
					{opt.label}
				</button>
			{/each}
		</div>
	</div>

	<p class="gac-spectrum-card__meta">
		Window {minDeg.toFixed(0)}°–{maxDeg.toFixed(0)}° · α = {safeAngle.toFixed(3)}° · Curve Score
		{cursorScore.toFixed(1)}{isOutsideWindow ? ' (clamped to window edge)' : ''}
	</p>

	<svg
		class="gac-spectrum-svg"
		viewBox="0 0 {WIDTH} {HEIGHT}"
		role="img"
		aria-label="Packing uniformity score across divergence angle from {minDeg} to {maxDeg} degrees, with vertical markers at low-order rational convergents and a live indicator at {safeAngle.toFixed(
			2
		)} degrees."
		onpointerdown={handleSvgPointerDown}
	>
		<!-- Horizontal fixed-scale grid lines -->
		{#each [0, 50, 100] as tick (tick)}
			{@const gy = mapY(tick)}
			<line
				x1={PAD_LEFT}
				y1={gy}
				x2={WIDTH - PAD_RIGHT}
				y2={gy}
				stroke={gridStroke}
				stroke-dasharray={tick === 50 ? '4 4' : undefined}
			/>
			<text x={PAD_LEFT - 7} y={gy + 4} text-anchor="end" font-size="11" fill={axisTextFill}>
				{tick}
			</text>
		{/each}

		<!-- Rational convergent trap markers -->
		{#each visibleMarkers as marker (`${marker.label}-${marker.angleDeg.toFixed(3)}`)}
			<line
				x1={marker.x.toFixed(1)}
				y1={PAD_TOP}
				x2={marker.x.toFixed(1)}
				y2={PAD_TOP + PLOT_H}
				stroke={markerStroke}
				stroke-width="1.2"
				stroke-dasharray="3 3"
			/>
			{#if marker.showLabel}
				<text
					x={marker.x.toFixed(1)}
					y={marker.row === 0 ? 11 : 22}
					text-anchor="middle"
					font-size="11"
					fill={markerTextFill}
				>
					{marker.label}
				</text>
			{/if}
		{/each}

		<!-- Primary packing uniformity spectrum curve -->
		{#if curveD}
			<path
				d={curveD}
				fill="none"
				stroke={curveStroke}
				stroke-width="2.4"
				stroke-linejoin="round"
				stroke-linecap="round"
			/>
		{/if}

		<!-- Live divergence angle indicator -->
		<line
			x1={cursorX.toFixed(1)}
			y1={PAD_TOP}
			x2={cursorX.toFixed(1)}
			y2={PAD_TOP + PLOT_H}
			stroke={cursorStroke}
			stroke-width="2"
		/>
		<circle
			cx={cursorX.toFixed(1)}
			cy={cursorY.toFixed(1)}
			r="5"
			fill={cursorStroke}
			stroke={circleHalo}
			stroke-width="1.6"
		/>

		<!-- X-axis ticks -->
		<text x={PAD_LEFT} y={HEIGHT - 8} text-anchor="start" font-size="11" fill={axisTextFill}>
			{minDeg.toFixed(0)}°
		</text>
		<text
			x={(PAD_LEFT + PLOT_W * 0.5).toFixed(1)}
			y={HEIGHT - 8}
			text-anchor="middle"
			font-size="11"
			fill={axisTextFill}
		>
			{midTickDeg.toFixed(1)}° · Click chart to tune α
		</text>
		<text x={WIDTH - PAD_RIGHT} y={HEIGHT - 8} text-anchor="end" font-size="11" fill={axisTextFill}>
			{maxDeg.toFixed(0)}°
		</text>
	</svg>
</div>
