<script lang="ts">
	import type {
		FlowDiagnostics,
		LabTheme,
		ProbePoint,
		ProbeSample
	} from '$lib/visualizations/the-vortex-street-chamber';

	type Props = {
		history: ProbeSample[];
		probe: ProbePoint;
		diagnostics: FlowDiagnostics;
		theme: LabTheme;
		inflowSpeed: number;
	};

	let { history, probe, diagnostics, theme, inflowSpeed }: Props = $props();

	const WIDTH = 640;
	const HEIGHT = 112;
	const PAD_LEFT = 46;
	const PAD_RIGHT = 12;
	const PAD_TOP = 12;
	const PAD_BOTTOM = 20;
	const FIXED_V_MAX = 0.55;

	const plotW = WIDTH - PAD_LEFT - PAD_RIGHT;
	const plotH = HEIGHT - PAD_TOP - PAD_BOTTOM;

	function mapY(v: number): number {
		const clamped = Math.max(-FIXED_V_MAX, Math.min(FIXED_V_MAX, v));
		const norm = (FIXED_V_MAX - clamped) / (2 * FIXED_V_MAX);
		return PAD_TOP + norm * plotH;
	}

	const pathD = $derived.by(() => {
		if (history.length < 2) return '';
		const n = history.length;
		const parts: string[] = [];
		for (let i = 0; i < n; i++) {
			const x = PAD_LEFT + (i / (n - 1)) * plotW;
			const y = mapY(history[i].v);
			parts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
		}
		return parts.join(' ');
	});

	const latestV = $derived(history.length > 0 ? history[history.length - 1].v : 0);
	const gateHalf = $derived(0.5 * Math.max(0.035, 0.07 * inflowSpeed));
	const gateTopY = $derived(mapY(gateHalf));
	const gateBotY = $derived(mapY(-gateHalf));
	const zeroY = mapY(0);

	const gridStroke = $derived(theme === 'dark' ? 'rgba(148,163,184,0.18)' : 'rgba(15,23,42,0.14)');
	const textFill = $derived(theme === 'dark' ? '#94a3b8' : '#475569');
	const traceStroke = $derived(theme === 'dark' ? '#38bdf8' : '#0369a1');
	const gateFill = $derived(theme === 'dark' ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.06)');
</script>

<div class="vsc-probe-card" data-testid="vsc-wake-probe">
	<div class="vsc-probe-card__head">
		<h2 class="vsc-probe-card__title">
			Wake Probe Cross-Stream Velocity <em>v</em>(<em>t</em>) at ({probe.x}, {probe.y})
		</h2>
		<span class="vsc-probe-card__meta">
			Fixed scale ±{FIXED_V_MAX.toFixed(2)} · <em>v</em> = {latestV >= 0
				? '+'
				: ''}{latestV.toFixed(3)} · <em>A</em><sub>pp</sub> = {diagnostics.probeAmplitude.toFixed(
				3
			)} ·
			{#if diagnostics.sheddingFrequency !== null && diagnostics.strouhal !== null}
				<em>f</em> = {diagnostics.sheddingFrequency.toFixed(4)} t<sup>−1</sup> ·
				<strong>St = {diagnostics.strouhal.toFixed(3)}</strong>
			{:else}
				<em>f</em> = — · <strong>St = —</strong>
			{/if}
		</span>
	</div>

	<svg
		class="vsc-probe-svg"
		viewBox="0 0 {WIDTH} {HEIGHT}"
		role="img"
		aria-label="Time trace of cross-stream velocity v(t) sampled at the downstream wake probe on a fixed scale from minus 0.55 to plus 0.55."
	>
		<!-- Amplitude-gate deadband around zero -->
		<rect
			x={PAD_LEFT}
			y={gateTopY}
			width={plotW}
			height={Math.max(1, gateBotY - gateTopY)}
			fill={gateFill}
		/>

		<!-- Horizontal guide lines -->
		<line x1={PAD_LEFT} y1={PAD_TOP} x2={WIDTH - PAD_RIGHT} y2={PAD_TOP} stroke={gridStroke} />
		<line
			x1={PAD_LEFT}
			y1={zeroY}
			x2={WIDTH - PAD_RIGHT}
			y2={zeroY}
			stroke={gridStroke}
			stroke-dasharray="4 4"
		/>
		<line
			x1={PAD_LEFT}
			y1={HEIGHT - PAD_BOTTOM}
			x2={WIDTH - PAD_RIGHT}
			y2={HEIGHT - PAD_BOTTOM}
			stroke={gridStroke}
		/>

		<!-- Y-axis fixed ticks -->
		<text x={PAD_LEFT - 6} y={PAD_TOP + 4} text-anchor="end" font-size="10" fill={textFill}>
			+{FIXED_V_MAX.toFixed(2)}
		</text>
		<text x={PAD_LEFT - 6} y={zeroY + 3} text-anchor="end" font-size="10" fill={textFill}>
			0.00
		</text>
		<text
			x={PAD_LEFT - 6}
			y={HEIGHT - PAD_BOTTOM + 3}
			text-anchor="end"
			font-size="10"
			fill={textFill}
		>
			−{FIXED_V_MAX.toFixed(2)}
		</text>

		<!-- Waveform path -->
		{#if pathD}
			<path
				d={pathD}
				fill="none"
				stroke={traceStroke}
				stroke-width="2"
				stroke-linejoin="round"
				stroke-linecap="round"
			/>
		{/if}

		<!-- X-axis caption -->
		<text x={PAD_LEFT} y={HEIGHT - 4} font-size="9.5" fill={textFill}>
			Earlier samples (rolling window)
		</text>
		<text x={WIDTH - PAD_RIGHT} y={HEIGHT - 4} text-anchor="end" font-size="9.5" fill={textFill}>
			Now · shaded band = Strouhal amplitude gate
		</text>
	</svg>
</div>
