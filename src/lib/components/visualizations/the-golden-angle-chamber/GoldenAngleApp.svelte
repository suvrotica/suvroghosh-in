<script lang="ts">
	import { onMount } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import {
		analyzeChamber,
		CHAMBER_PRESETS,
		computePackingSpectrum,
		getConvergentMarkers,
		getPresetById,
		GOLDEN_ANGLE_DEG,
		LUCAS_ANGLE_DEG,
		type ChamberAnalysis,
		type PresetId,
		type RadialLaw,
		type SpectrumSample
	} from '$lib/visualizations/the-golden-angle-chamber';
	import PackingSpectrumChart, { type SpectrumWindowMode } from './PackingSpectrumChart.svelte';

	type ChamberTheme = 'dark' | 'light';

	type Props = {
		theme: ChamberTheme;
		onThemeChange: (next: ChamberTheme) => void;
		isFullscreen: boolean;
		onToggleFullscreen: () => void;
	};

	let { theme, onThemeChange, isFullscreen, onToggleFullscreen }: Props = $props();

	const WINDOW_SPECS: Record<
		SpectrumWindowMode,
		{ minDeg: number; maxDeg: number; stepDeg: number; maxDen: number }
	> = {
		golden: { minDeg: 134, maxDeg: 141, stepDeg: 0.05, maxDen: 34 },
		lucas: { minDeg: 96, maxDeg: 103, stepDeg: 0.05, maxDen: 34 },
		wide: { minDeg: 0, maxDeg: 180, stepDeg: 2, maxDen: 13 }
	};

	const DETENTS: readonly { label: string; sub: string; deg: number }[] = [
		{ label: '144°', sub: '2/5', deg: 144 },
		{ label: '135°', sub: '3/8', deg: 135 },
		{ label: '137.508°', sub: 'φ', deg: GOLDEN_ANGLE_DEG },
		{ label: '137.14°', sub: '8/21', deg: (360 * 8) / 21 },
		{ label: '138°', sub: '23/60', deg: 138 },
		{ label: '99.50°', sub: 'Lucas', deg: LUCAS_ANGLE_DEG }
	];

	const RADIAL_LAWS: readonly { id: RadialLaw; label: string }[] = [
		{ id: 'vogel', label: 'Vogel (r ∝ √n)' },
		{ id: 'linear', label: 'Linear (r ∝ n)' },
		{ id: 'exponential', label: 'Exponential (r ∝ e^βn)' }
	];

	const PRESET_SHORT_TAGS: Record<PresetId, string> = {
		golden: '137.508° · √n',
		'rational-trap': '135.000° · 3/8',
		'half-degree-drift': '138.000° · 23/60',
		'linear-failure': '137.508° · r ∝ n',
		lucas: '99.502° · Lucas'
	};

	let activePresetId = $state<PresetId | null>('golden');
	let angleDeg = $state<number>(GOLDEN_ANGLE_DEG);
	let seedCount = $state<number>(300);
	let radialLaw = $state<RadialLaw>('vogel');
	let showVoronoi = $state<boolean>(true);
	let showParastichy = $state<boolean>(true);

	let drawnSeedCount = $state<number>(300);
	let isPlaying = $state<boolean>(false);
	let reducedMotion = $state<boolean>(false);
	let isVisible = $state<boolean>(true);
	let announcement = $state<string>('');

	let spectrumWindow = $state<SpectrumWindowMode>('golden');
	const spectrumCache = new SvelteMap<string, SpectrumSample[]>();
	let spectrumSamples = $state<SpectrumSample[]>(getOrComputeSpectrum('golden', 300, 'vogel'));
	let spectrumDebounceTimer: ReturnType<typeof setTimeout> | null = null;

	let frameEl = $state<HTMLDivElement | null>(null);
	let canvasEl = $state<HTMLCanvasElement | null>(null);
	let rafId: number | null = null;
	let lastTickMs = 0;
	let holdUntilMs = 0;

	function getOrComputeSpectrum(
		mode: SpectrumWindowMode,
		count: number,
		law: RadialLaw
	): SpectrumSample[] {
		const spec = WINDOW_SPECS[mode];
		const key = `${spec.minDeg}:${spec.maxDeg}:${spec.stepDeg}:${count}:${law}`;
		const cached = spectrumCache.get(key);
		if (cached) return cached;
		const computed = computePackingSpectrum(spec.minDeg, spec.maxDeg, spec.stepDeg, count, law);
		spectrumCache.set(key, computed);
		return computed;
	}

	function scheduleSpectrumUpdate(
		mode: SpectrumWindowMode,
		count: number,
		law: RadialLaw,
		immediate: boolean
	): void {
		const spec = WINDOW_SPECS[mode];
		const key = `${spec.minDeg}:${spec.maxDeg}:${spec.stepDeg}:${count}:${law}`;
		const cached = spectrumCache.get(key);
		if (cached) {
			if (spectrumDebounceTimer !== null) {
				clearTimeout(spectrumDebounceTimer);
				spectrumDebounceTimer = null;
			}
			spectrumSamples = cached;
			return;
		}
		if (immediate) {
			if (spectrumDebounceTimer !== null) {
				clearTimeout(spectrumDebounceTimer);
				spectrumDebounceTimer = null;
			}
			spectrumSamples = getOrComputeSpectrum(mode, count, law);
			return;
		}
		if (spectrumDebounceTimer !== null) {
			clearTimeout(spectrumDebounceTimer);
		}
		spectrumDebounceTimer = setTimeout(() => {
			spectrumDebounceTimer = null;
			spectrumSamples = getOrComputeSpectrum(mode, count, law);
		}, 140);
	}

	const activeWindowSpec = $derived(WINDOW_SPECS[spectrumWindow]);
	const spectrumMarkers = $derived(
		getConvergentMarkers(activeWindowSpec.minDeg, activeWindowSpec.maxDeg, activeWindowSpec.maxDen)
	);

	const analysis: ChamberAnalysis = $derived(
		analyzeChamber({
			angleDeg,
			seedCount,
			radialLaw,
			showVoronoi,
			showParastichy,
			diskRadius: 1
		})
	);

	const canvasAnalysis: ChamberAnalysis = $derived(
		drawnSeedCount === seedCount
			? analysis
			: analyzeChamber({
					angleDeg,
					seedCount: Math.max(4, Math.min(seedCount, drawnSeedCount)),
					radialLaw,
					showVoronoi,
					showParastichy,
					diskRadius: 1
				})
	);

	const activePreset = $derived(activePresetId ? getPresetById(activePresetId) : null);

	const parastichySubLabel = $derived.by(() => {
		const raw = analysis.parastichy.classification;
		return raw.replace(/\s*\(/g, ' · ').replace(/\)/g, '');
	});

	function clamp01(v: number): number {
		return v < 0 ? 0 : v > 1 ? 1 : v;
	}

	function lerp(a: number, b: number, t: number): number {
		return a + (b - a) * t;
	}

	function cellFillColor(ratio: number, currentTheme: ChamberTheme): string {
		if (currentTheme === 'light') {
			if (ratio < 0.85) {
				const t = clamp01((0.85 - ratio) / 0.55);
				const r = Math.round(lerp(222, 205, t));
				const g = Math.round(lerp(208, 128, t));
				const b = Math.round(lerp(184, 118, t));
				return `rgba(${r}, ${g}, ${b}, 0.58)`;
			}
			if (ratio > 1.15) {
				const t = clamp01((ratio - 1.15) / 0.65);
				const r = Math.round(lerp(215, 134, t));
				const g = Math.round(lerp(218, 168, t));
				const b = Math.round(lerp(210, 214, t));
				return `rgba(${r}, ${g}, ${b}, 0.58)`;
			}
			const t = 1 - Math.abs(ratio - 1) / 0.15;
			const r = Math.round(lerp(224, 214, t));
			const g = Math.round(lerp(222, 232, t));
			const b = Math.round(lerp(204, 204, t));
			return `rgba(${r}, ${g}, ${b}, 0.58)`;
		}

		if (ratio < 0.85) {
			const t = clamp01((0.85 - ratio) / 0.55);
			const r = Math.round(lerp(44, 108, t));
			const g = Math.round(lerp(56, 44, t));
			const b = Math.round(lerp(48, 66, t));
			return `rgba(${r}, ${g}, ${b}, 0.56)`;
		}
		if (ratio > 1.15) {
			const t = clamp01((ratio - 1.15) / 0.65);
			const r = Math.round(lerp(44, 34, t));
			const g = Math.round(lerp(56, 56, t));
			const b = Math.round(lerp(48, 104, t));
			return `rgba(${r}, ${g}, ${b}, 0.56)`;
		}
		const t = 1 - Math.abs(ratio - 1) / 0.15;
		const r = Math.round(lerp(44, 64, t));
		const g = Math.round(lerp(56, 82, t));
		const b = Math.round(lerp(48, 62, t));
		return `rgba(${r}, ${g}, ${b}, 0.56)`;
	}

	function drawChamber(): void {
		if (!canvasEl) return;
		const ctx = canvasEl.getContext('2d');
		if (!ctx) return;

		const w = canvasEl.width;
		const h = canvasEl.height;
		if (w <= 0 || h <= 0) return;

		const cx = w * 0.5;
		const cy = h * 0.5;
		const minDim = Math.min(w, h);
		const diskRadiusPx = 0.43 * minDim;
		const isLight = theme === 'light';

		// 1. Observatory backdrop & chamber disk
		const bgGrad = ctx.createRadialGradient(cx, cy, diskRadiusPx * 0.08, cx, cy, minDim * 0.72);
		if (isLight) {
			bgGrad.addColorStop(0, '#faf7f0');
			bgGrad.addColorStop(0.7, '#ece6d8');
			bgGrad.addColorStop(1, '#dfd7c5');
		} else {
			bgGrad.addColorStop(0, '#101927');
			bgGrad.addColorStop(0.7, '#090f18');
			bgGrad.addColorStop(1, '#04070c');
		}
		ctx.fillStyle = bgGrad;
		ctx.fillRect(0, 0, w, h);

		ctx.save();
		ctx.beginPath();
		ctx.arc(cx, cy, diskRadiusPx, 0, Math.PI * 2);
		ctx.fillStyle = isLight ? 'rgba(255, 253, 248, 0.92)' : 'rgba(14, 22, 34, 0.88)';
		ctx.fill();
		ctx.clip();

		// Subtle radial guides & crosshair
		ctx.strokeStyle = isLight ? 'rgba(30, 41, 59, 0.13)' : 'rgba(148, 163, 184, 0.15)';
		ctx.lineWidth = Math.max(1, minDim / 640);
		ctx.beginPath();
		ctx.moveTo(cx - diskRadiusPx, cy);
		ctx.lineTo(cx + diskRadiusPx, cy);
		ctx.moveTo(cx, cy - diskRadiusPx);
		ctx.lineTo(cx, cy + diskRadiusPx);
		for (const frac of [0.25, 0.5, 0.75]) {
			const r = frac * diskRadiusPx;
			ctx.moveTo(cx + r, cy);
			ctx.arc(cx, cy, r, 0, Math.PI * 2);
		}
		ctx.stroke();

		// 2. Bounded Voronoi polygons tinted by area ratio
		const seeds = canvasAnalysis.seeds;
		if (showVoronoi && seeds.length > 0) {
			const meanArea = canvasAnalysis.meanCellArea > 0 ? canvasAnalysis.meanCellArea : 1;
			const strokeColor = isLight ? 'rgba(51, 65, 85, 0.42)' : 'rgba(128, 156, 186, 0.48)';
			ctx.lineWidth = Math.max(0.9, minDim / 580);
			ctx.strokeStyle = strokeColor;

			for (let i = 0; i < seeds.length; i += 1) {
				const cell = seeds[i]!;
				const poly = cell.polygon;
				if (poly.length < 3) continue;

				ctx.beginPath();
				ctx.moveTo(cx + poly[0]!.x * diskRadiusPx, cy - poly[0]!.y * diskRadiusPx);
				for (let k = 1; k < poly.length; k += 1) {
					ctx.lineTo(cx + poly[k]!.x * diskRadiusPx, cy - poly[k]!.y * diskRadiusPx);
				}
				ctx.closePath();
				ctx.fillStyle = cellFillColor(cell.area / meanArea, theme);
				ctx.fill();
				ctx.stroke();
			}
		}

		// 3. Parastichy contact spiral chains
		if (showParastichy && seeds.length > 1) {
			const drawChains = (chains: number[][], color: string, lineWidth: number) => {
				if (chains.length === 0) return;
				ctx.strokeStyle = color;
				ctx.lineWidth = lineWidth;
				ctx.beginPath();
				for (let c = 0; c < chains.length; c += 1) {
					const chain = chains[c]!;
					if (chain.length < 2) continue;
					const first = seeds[chain[0]!];
					if (!first) continue;
					ctx.moveTo(cx + first.x * diskRadiusPx, cy - first.y * diskRadiusPx);
					for (let k = 1; k < chain.length; k += 1) {
						const pt = seeds[chain[k]!];
						if (!pt) continue;
						ctx.lineTo(cx + pt.x * diskRadiusPx, cy - pt.y * diskRadiusPx);
					}
				}
				ctx.stroke();
			};

			const spiralW = Math.max(1.2, minDim / 360);
			drawChains(
				canvasAnalysis.parastichy.ccwChains,
				isLight ? 'rgba(15, 118, 110, 0.68)' : 'rgba(76, 201, 176, 0.62)',
				spiralW
			);
			drawChains(
				canvasAnalysis.parastichy.cwChains,
				isLight ? 'rgba(180, 83, 9, 0.72)' : 'rgba(245, 184, 65, 0.68)',
				spiralW
			);
		}

		// 4. Primordia seeds
		const rawDot = (0.42 * diskRadiusPx) / Math.sqrt(Math.max(1, seeds.length));
		const dotRadius = Math.max(minDim / 260, Math.min(minDim / 78, rawDot));
		const haloRadius = dotRadius + Math.max(1, minDim / 480);

		ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.9)' : 'rgba(10, 14, 22, 0.85)';
		ctx.beginPath();
		for (let i = 0; i < seeds.length; i += 1) {
			const s = seeds[i]!;
			const sx = cx + s.x * diskRadiusPx;
			const sy = cy - s.y * diskRadiusPx;
			ctx.moveTo(sx + haloRadius, sy);
			ctx.arc(sx, sy, haloRadius, 0, Math.PI * 2);
		}
		ctx.fill();

		ctx.fillStyle = isLight ? '#b45309' : '#f5cf78';
		ctx.beginPath();
		for (let i = 0; i < seeds.length; i += 1) {
			const s = seeds[i]!;
			const sx = cx + s.x * diskRadiusPx;
			const sy = cy - s.y * diskRadiusPx;
			ctx.moveTo(sx + dotRadius, sy);
			ctx.arc(sx, sy, dotRadius, 0, Math.PI * 2);
		}
		ctx.fill();

		ctx.restore();

		// 5. Outer chamber rim
		ctx.beginPath();
		ctx.arc(cx, cy, diskRadiusPx, 0, Math.PI * 2);
		ctx.strokeStyle = isLight ? 'rgba(51, 65, 85, 0.65)' : 'rgba(148, 163, 184, 0.58)';
		ctx.lineWidth = Math.max(1.5, minDim / 360);
		ctx.stroke();
	}

	function stopLoop(): void {
		if (rafId !== null && typeof window !== 'undefined') {
			window.cancelAnimationFrame(rafId);
			rafId = null;
		}
	}

	function startLoop(): void {
		if (typeof window === 'undefined' || rafId !== null) return;
		lastTickMs = 0;
		holdUntilMs = 0;
		const tick = (nowMs: number) => {
			if (!isPlaying || !isVisible || document.hidden) {
				rafId = null;
				return;
			}
			if (lastTickMs === 0) {
				lastTickMs = nowMs;
			}
			if (nowMs >= holdUntilMs && nowMs - lastTickMs >= 32) {
				const dt = nowMs - lastTickMs;
				lastTickMs = nowMs;
				if (drawnSeedCount >= seedCount) {
					drawnSeedCount = Math.min(seedCount, 28);
				} else {
					const inc = Math.max(1, Math.round(dt / 18));
					const next = Math.min(seedCount, drawnSeedCount + inc);
					drawnSeedCount = next;
					if (next >= seedCount) {
						holdUntilMs = nowMs + 1400;
					}
				}
			}
			rafId = window.requestAnimationFrame(tick);
		};
		rafId = window.requestAnimationFrame(tick);
	}

	function syncCanvasSize(): void {
		if (!canvasEl) return;
		const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
		const rect = frameEl?.getBoundingClientRect();
		const cssW = rect && rect.width > 40 ? rect.width : 640;
		const cssH = rect && rect.height > 40 ? rect.height : cssW;
		const nextW = Math.max(320, Math.round(cssW * dpr));
		const nextH = Math.max(320, Math.round(cssH * dpr));
		if (canvasEl.width !== nextW || canvasEl.height !== nextH) {
			canvasEl.width = nextW;
			canvasEl.height = nextH;
		}
		drawChamber();
	}

	function selectPreset(id: PresetId): void {
		const preset = getPresetById(id);
		activePresetId = id;
		angleDeg = preset.angleDeg;
		seedCount = preset.seedCount;
		radialLaw = preset.radialLaw;
		drawnSeedCount = preset.seedCount;
		isPlaying = false;
		stopLoop();

		const nextWin: SpectrumWindowMode = id === 'lucas' ? 'lucas' : 'golden';
		spectrumWindow = nextWin;
		scheduleSpectrumUpdate(nextWin, preset.seedCount, preset.radialLaw, true);
		announcement = `Loaded ${preset.label}. ${preset.takeaway}`;
	}

	function handleAngleInput(next: number): void {
		if (!Number.isFinite(next)) return;
		activePresetId = null;
		angleDeg = Math.max(0, Math.min(180, next));
		drawnSeedCount = seedCount;
		isPlaying = false;
		stopLoop();
	}

	function handleNudge(delta: number): void {
		const next = Math.max(0, Math.min(180, Number((angleDeg + delta).toFixed(4))));
		activePresetId = null;
		angleDeg = next;
		drawnSeedCount = seedCount;
		isPlaying = false;
		stopLoop();
		announcement = `Divergence angle nudged to ${next.toFixed(3)} degrees.`;
	}

	function handleDetent(deg: number): void {
		activePresetId = null;
		angleDeg = deg;
		drawnSeedCount = seedCount;
		isPlaying = false;
		stopLoop();
		let nextWin: SpectrumWindowMode;
		if (deg >= 134 && deg <= 141) {
			nextWin = 'golden';
		} else if (deg >= 96 && deg <= 103) {
			nextWin = 'lucas';
		} else {
			nextWin = 'wide';
		}
		if (nextWin !== spectrumWindow) {
			spectrumWindow = nextWin;
			scheduleSpectrumUpdate(nextWin, seedCount, radialLaw, true);
		}
		announcement = `Selected convergent detent ${deg.toFixed(3)} degrees.`;
	}

	function handleSeedInput(next: number, immediate: boolean): void {
		if (!Number.isFinite(next)) return;
		const clamped = Math.max(40, Math.min(600, Math.round(next)));
		activePresetId = null;
		seedCount = clamped;
		drawnSeedCount = clamped;
		isPlaying = false;
		stopLoop();
		scheduleSpectrumUpdate(spectrumWindow, clamped, radialLaw, immediate);
	}

	function handleRadialLaw(law: RadialLaw): void {
		activePresetId = null;
		radialLaw = law;
		drawnSeedCount = seedCount;
		isPlaying = false;
		stopLoop();
		scheduleSpectrumUpdate(spectrumWindow, seedCount, law, true);
		announcement = `Switched radial placement law to ${law}.`;
	}

	function handleWindowChange(mode: SpectrumWindowMode): void {
		spectrumWindow = mode;
		scheduleSpectrumUpdate(mode, seedCount, radialLaw, true);
		announcement = `Switched spectrum window to ${mode}.`;
	}

	function handleTogglePlay(): void {
		if (!isPlaying && drawnSeedCount >= seedCount) {
			drawnSeedCount = Math.min(seedCount, 12);
		}
		isPlaying = !isPlaying;
		if (isPlaying) {
			startLoop();
			announcement = 'Primordia growth animation playing.';
		} else {
			stopLoop();
			announcement = 'Primordia growth animation paused.';
		}
	}

	function handleStep(): void {
		isPlaying = false;
		stopLoop();
		drawnSeedCount =
			drawnSeedCount >= seedCount
				? Math.min(seedCount, 24)
				: Math.min(seedCount, drawnSeedCount + 12);
		announcement = `Stepped growth spiral to ${drawnSeedCount} of ${seedCount} primordia.`;
	}

	function handleReset(): void {
		drawnSeedCount = Math.min(seedCount, 12);
		if (reducedMotion || !isPlaying) {
			isPlaying = false;
			stopLoop();
		} else {
			lastTickMs = 0;
			holdUntilMs = 0;
			startLoop();
		}
		announcement = `Reset growth spiral to ${drawnSeedCount} central primordia.`;
	}

	$effect(() => {
		void canvasAnalysis;
		void showVoronoi;
		void showParastichy;
		void theme;
		drawChamber();
	});

	onMount(() => {
		const params = new URLSearchParams(window.location.search);
		const wantsReduced =
			params.get('motion') === 'reduce' ||
			window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
			document.documentElement.dataset.motion === 'still';
		reducedMotion = wantsReduced;

		if (wantsReduced) {
			isPlaying = false;
			drawnSeedCount = seedCount;
		} else {
			isPlaying = true;
			drawnSeedCount = Math.min(seedCount, 72);
		}

		syncCanvasSize();

		let resizeObserver: ResizeObserver | null = null;
		if (typeof ResizeObserver !== 'undefined' && frameEl) {
			resizeObserver = new ResizeObserver(() => {
				syncCanvasSize();
			});
			resizeObserver.observe(frameEl);
		}

		let intersectionObserver: IntersectionObserver | null = null;
		if (typeof IntersectionObserver !== 'undefined' && frameEl) {
			intersectionObserver = new IntersectionObserver(
				(entries) => {
					const visibleNow = entries.some((entry) => entry.isIntersecting);
					isVisible = visibleNow;
					if (visibleNow && isPlaying && !document.hidden) {
						startLoop();
					} else if (!visibleNow) {
						stopLoop();
					}
				},
				{ threshold: 0.05 }
			);
			intersectionObserver.observe(frameEl);
		}

		const handleVisibilityChange = () => {
			if (document.hidden) {
				stopLoop();
			} else if (isPlaying && isVisible) {
				startLoop();
			}
		};
		document.addEventListener('visibilitychange', handleVisibilityChange);

		if (isPlaying && !document.hidden) {
			startLoop();
		}

		return () => {
			stopLoop();
			if (spectrumDebounceTimer !== null) {
				clearTimeout(spectrumDebounceTimer);
				spectrumDebounceTimer = null;
			}
			resizeObserver?.disconnect();
			intersectionObserver?.disconnect();
			document.removeEventListener('visibilitychange', handleVisibilityChange);
		};
	});
</script>

<div class="gac-app" data-testid="gac-interactive-app">
	<div class="gac-sr-only" aria-live="polite">{announcement}</div>

	<!-- Curated Regime Presets & Takeaway -->
	<div class="gac-preset-bar">
		<div class="gac-preset-buttons" role="group" aria-label="Phyllotaxis regime presets">
			{#each CHAMBER_PRESETS as preset (preset.id)}
				<button
					type="button"
					class="gac-preset-btn"
					class:gac-preset-btn--warn={preset.id === 'rational-trap' ||
						preset.id === 'linear-failure'}
					aria-pressed={activePresetId === preset.id}
					data-testid="gac-preset-{preset.id}"
					onclick={() => selectPreset(preset.id)}
				>
					<span class="gac-preset-btn__name">{preset.label}</span>
					<span class="gac-preset-btn__tag">{PRESET_SHORT_TAGS[preset.id]}</span>
				</button>
			{/each}
		</div>

		<div class="gac-takeaway" data-testid="gac-takeaway">
			<span class="gac-takeaway__text">
				{#if activePreset}
					<strong>{activePreset.label}:</strong> {activePreset.takeaway}
				{:else}
					<strong>Custom state ({angleDeg.toFixed(3)}°, {radialLaw}):</strong>
					{analysis.regimeLabel} — {parastichySubLabel}.
				{/if}
			</span>

			<div class="gac-utility-actions">
				<button
					type="button"
					class="gac-btn"
					data-testid="gac-theme-toggle"
					onclick={() => onThemeChange(theme === 'dark' ? 'light' : 'dark')}
				>
					{theme === 'dark' ? 'Light Studio' : 'Dark Chamber'}
				</button>
				<button
					type="button"
					class="gac-btn"
					aria-pressed={isFullscreen}
					data-testid="gac-fullscreen-btn"
					onclick={onToggleFullscreen}
				>
					{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
				</button>
			</div>
		</div>
	</div>

	<!-- Live Telemetry Strip -->
	<div class="gac-telemetry" data-testid="gac-telemetry" aria-label="Live packing telemetry">
		<div class="gac-metric">
			<span class="gac-metric__label">Divergence Angle</span>
			<span class="gac-metric__value">{angleDeg.toFixed(3)}°</span>
			<span class="gac-metric__sub">{(angleDeg / 360).toFixed(5)} turn</span>
		</div>

		<div class="gac-metric" class:gac-metric--warn={analysis.packingEfficiency < 50}>
			<span class="gac-metric__label">Packing Score</span>
			<span class="gac-metric__value">{analysis.packingEfficiency.toFixed(1)} / 100</span>
			<span class="gac-metric__sub">Uniformity index</span>
		</div>

		<div class="gac-metric" class:gac-metric--warn={analysis.areaCV > 0.3}>
			<span class="gac-metric__label">Area CV</span>
			<span class="gac-metric__value">{analysis.areaCV.toFixed(3)}</span>
			<span class="gac-metric__sub">σ / μ Voronoi area</span>
		</div>

		<div class="gac-metric" class:gac-metric--warn={analysis.minNearestNorm < 0.5}>
			<span class="gac-metric__label">Min Gap</span>
			<span class="gac-metric__value">{analysis.minNearestNorm.toFixed(3)}</span>
			<span class="gac-metric__sub">Normalized spacing</span>
		</div>

		<div class="gac-metric">
			<span class="gac-metric__label">Parastichy (p, q)</span>
			<span class="gac-metric__value">
				({analysis.parastichy.cwCount}, {analysis.parastichy.ccwCount})
			</span>
			<span class="gac-metric__sub">{parastichySubLabel}</span>
		</div>

		<div class="gac-metric">
			<span class="gac-metric__label">Nearest Convergent</span>
			<span class="gac-metric__value">
				{analysis.nearestConvergent.num}/{analysis.nearestConvergent.den}
			</span>
			<span class="gac-metric__sub">
				{analysis.nearestConvergent.angleDeg.toFixed(2)}° · {analysis.nearestConvergent
					.continuedFraction}
			</span>
		</div>

		<div
			class="gac-metric"
			class:gac-metric--warn={analysis.regimeLabel !== 'Optimal Noble Packing'}
		>
			<span class="gac-metric__label">Regime</span>
			<span class="gac-metric__value">{analysis.regimeLabel}</span>
			<span class="gac-metric__sub">{drawnSeedCount}/{seedCount} seeds</span>
		</div>
	</div>

	<!-- Primary Stage + Controls -->
	<div class="gac-stage-grid">
		<div class="gac-viewport-col">
			<div class="gac-canvas-frame" bind:this={frameEl}>
				<canvas
					bind:this={canvasEl}
					class="gac-canvas"
					data-testid="gac-canvas"
					tabindex="0"
					aria-label="Phyllotaxis chamber disk showing {drawnSeedCount} seeds at {angleDeg.toFixed(
						3
					)} degrees under the {radialLaw} radial law"
				></canvas>
				<div class="gac-canvas-badge">
					α = {angleDeg.toFixed(3)}° · N = {drawnSeedCount}/{seedCount} · {radialLaw}
				</div>
				<div class="gac-canvas-legend">
					<span class="gac-legend-pill">Voronoi cell fill: compressed ← ideal → sparse</span>
					<span class="gac-legend-pill"
						>Spirals: amber CW ({analysis.parastichy.cwCount}) · teal CCW ({analysis.parastichy
							.ccwCount})</span
					>
				</div>
			</div>

			<PackingSpectrumChart
				samples={spectrumSamples}
				markers={spectrumMarkers}
				{angleDeg}
				windowMode={spectrumWindow}
				minDeg={activeWindowSpec.minDeg}
				maxDeg={activeWindowSpec.maxDeg}
				{theme}
				onWindowChange={handleWindowChange}
				onAngleSelect={handleAngleInput}
			/>
		</div>

		<!-- Controls Sidebar -->
		<aside class="gac-controls" aria-label="Phyllotaxis controls">
			<div class="gac-panel">
				<h2 class="gac-panel__title">Growth Transport</h2>
				<div class="gac-btn-row">
					<button
						type="button"
						class="gac-btn gac-btn--primary"
						aria-pressed={isPlaying}
						data-testid="gac-play-toggle"
						onclick={handleTogglePlay}
					>
						{isPlaying ? 'Pause' : 'Play'}
					</button>
					<button type="button" class="gac-btn" data-testid="gac-step-btn" onclick={handleStep}>
						Step +12
					</button>
					<button type="button" class="gac-btn" data-testid="gac-reset-btn" onclick={handleReset}>
						Reset
					</button>
				</div>
			</div>

			<div class="gac-panel">
				<h2 class="gac-panel__title">Divergence Angle α</h2>
				<div class="gac-slider-group">
					<div class="gac-slider-head">
						<label for="gac-angle-input">Divergence angle α</label>
						<code>{angleDeg.toFixed(3)}°</code>
					</div>
					<input
						id="gac-angle-input"
						class="gac-slider"
						data-testid="gac-angle-slider"
						type="range"
						min="0"
						max="180"
						step="0.01"
						value={angleDeg}
						oninput={(e) => handleAngleInput(Number(e.currentTarget.value))}
					/>
				</div>

				<div class="gac-nudge-row">
					<button
						type="button"
						class="gac-btn"
						data-testid="gac-nudge-minus"
						onclick={() => handleNudge(-0.01)}
					>
						−0.01°
					</button>
					<button
						type="button"
						class="gac-btn"
						data-testid="gac-nudge-plus"
						onclick={() => handleNudge(0.01)}
					>
						+0.01°
					</button>
				</div>

				<div class="gac-detents" role="group" aria-label="Continued-fraction angle detents">
					{#each DETENTS as detent (detent.label)}
						<button
							type="button"
							class="gac-btn gac-detent-btn"
							onclick={() => handleDetent(detent.deg)}
						>
							<span>{detent.label}</span>
							<span class="gac-detent-btn__sub">{detent.sub}</span>
						</button>
					{/each}
				</div>
			</div>

			<div class="gac-panel">
				<h2 class="gac-panel__title">Primordia & Radial Law</h2>
				<div class="gac-slider-group">
					<div class="gac-slider-head">
						<label for="gac-seed-input">Primordia count N</label>
						<code>{seedCount}</code>
					</div>
					<input
						id="gac-seed-input"
						class="gac-slider"
						data-testid="gac-seed-slider"
						type="range"
						min="40"
						max="600"
						step="1"
						value={seedCount}
						oninput={(e) => handleSeedInput(Number(e.currentTarget.value), false)}
						onchange={(e) => handleSeedInput(Number(e.currentTarget.value), true)}
					/>
				</div>

				<div
					class="gac-law-group"
					role="group"
					aria-label="Radial spacing law"
					data-testid="gac-radial-law"
				>
					{#each RADIAL_LAWS as law (law.id)}
						<button
							type="button"
							class="gac-btn gac-law-btn"
							aria-pressed={radialLaw === law.id}
							onclick={() => handleRadialLaw(law.id)}
						>
							{law.label}
						</button>
					{/each}
				</div>
			</div>

			<div class="gac-panel">
				<h2 class="gac-panel__title">Geometry Overlays</h2>
				<div class="gac-toggle-grid">
					<button
						type="button"
						class="gac-btn"
						aria-pressed={showVoronoi}
						data-testid="gac-toggle-voronoi"
						onclick={() => {
							showVoronoi = !showVoronoi;
							announcement = `Voronoi cell overlay ${showVoronoi ? 'enabled' : 'disabled'}.`;
						}}
					>
						Voronoi {showVoronoi ? 'ON' : 'OFF'}
					</button>
					<button
						type="button"
						class="gac-btn"
						aria-pressed={showParastichy}
						data-testid="gac-toggle-parastichy"
						onclick={() => {
							showParastichy = !showParastichy;
							announcement = `Parastichy spiral overlay ${showParastichy ? 'enabled' : 'disabled'}.`;
						}}
					>
						Parastichy {showParastichy ? 'ON' : 'OFF'}
					</button>
				</div>
			</div>
		</aside>
	</div>

	<!-- Equations & Mathematical Notes Disclosure -->
	<details class="gac-details">
		<summary>Equations &amp; Mathematical Notes (and botanical limits)</summary>
		<div class="gac-details__body">
			<p>
				Every seed <em>n</em> ∈ &#123;0, …, N − 1&#125; is placed at polar angle θ<sub>n</sub> = n·α
				and midpoint radius r<sub>n</sub> according to the active radial law on the unit disk (R = 1):
			</p>
			<ul>
				<li>
					<strong>Vogel equal-area law:</strong> r<sub>n</sub> = R√((n + 0.5) / N). Annulus area scales
					linearly with n, keeping local seed density uniform from core to rim.
				</li>
				<li>
					<strong>Bounded Voronoi tessellation:</strong> Each seed’s territory is exact-clipped
					against an inscribed 96-gon disk via half-plane Sutherland–Hodgman intersections,
					conserving total area Σ A<sub>i</sub> ≈ πR² to within 0.08%.
				</li>
				<li>
					<strong>Continued fractions &amp; noble numbers:</strong> The Golden Angle 360°/φ² ≈ 137.508°
					has turn ratio 1/φ² = [0; 2, 1, 1, 1, …] and the Lucas Angle 360°/(2 + φ) ≈ 99.502° has [0;
					3, 1, 1, 1, …]. All-1 tails minimize rational resonance with low-denominator convergents, maximizing
					minimum neighbor gap and stabilizing Fibonacci or Lucas parastichies.
				</li>
			</ul>
			<p>
				<strong>Honest caveats:</strong> Real sunflower capitula grow on slightly domed receptacles with
				developmental noise and auxin-transport dynamics rather than rigid Euclidean disks; this chamber
				isolates the pure geometric packing and Diophantine mechanism.
			</p>
		</div>
	</details>
</div>
