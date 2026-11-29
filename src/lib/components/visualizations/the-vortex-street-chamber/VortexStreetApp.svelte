<script lang="ts">
	import { onMount } from 'svelte';
	import {
		applySolidBrush,
		computeFlowDiagnostics,
		createFluidState,
		FIXED_SPEED_MAX,
		getPresetById,
		getScaleLegend,
		GRID_NX,
		GRID_NY,
		injectDyeBurst,
		ORDERED_PRESET_IDS,
		renderFieldToRgba,
		resetFluidCurrentParams,
		resetFluidPreset,
		sampleU,
		sampleV,
		setObstacleKind,
		setProbePosition,
		stepFluid,
		updateFlowParams,
		type CanvasTool,
		type FlowDiagnostics,
		type LabTheme,
		type LayerView,
		type ObstacleKind,
		type PresetId,
		type ProbePoint,
		type ProbeSample
	} from '$lib/visualizations/the-vortex-street-chamber';
	import WakeProbeChart from './WakeProbeChart.svelte';

	type Props = {
		theme: LabTheme;
		onThemeChange: (next: LabTheme) => void;
	};

	let { theme, onThemeChange }: Props = $props();

	const sim = createFluidState('karman-vortex-street');
	const rgbaBuffer = new Uint8ClampedArray(GRID_NX * GRID_NY * 4);

	let activePresetId = $state<PresetId>('karman-vortex-street');
	let inflowSpeed = $state<number>(sim.params.inflowSpeed);
	let viscosity = $state<number>(sim.params.viscosity);
	let pressureProjection = $state<boolean>(sim.params.pressureProjection);
	let momentumAdvection = $state<boolean>(sim.params.momentumAdvection);
	let obstacleKind = $state<ObstacleKind>(sim.params.obstacleKind);

	let layerView = $state<LayerView>('dye');
	let showTracers = $state<boolean>(true);
	let showVectors = $state<boolean>(false);
	let activeTool = $state<CanvasTool>('inject-dye');

	let isPlaying = $state<boolean>(true);
	let reducedMotion = $state<boolean>(false);
	let isVisible = $state<boolean>(true);
	let warmupRemaining = $state<number>(0);

	let diagnostics = $state<FlowDiagnostics>(computeFlowDiagnostics(sim));
	let probeHistory = $state<ProbeSample[]>([]);
	let probe = $state<ProbePoint>({ ...sim.probe });
	let simTime = $state<number>(sim.simTime);
	let obstacleDiameter = $state<number>(sim.params.obstacleDiameter);
	let announcement = $state<string>('');

	let rootEl = $state<HTMLDivElement | null>(null);
	let displayCanvas = $state<HTMLCanvasElement | null>(null);
	let offscreenCanvas: HTMLCanvasElement | null = null;
	let offscreenCtx: CanvasRenderingContext2D | null = null;
	let offscreenImg: ImageData | null = null;

	let rafId: number | null = null;
	let pointerDown = false;
	let frameCounter = 0;

	const activePreset = $derived(getPresetById(activePresetId));
	const scaleLegend = $derived(getScaleLegend(layerView, theme));
	const orderedPresets = ORDERED_PRESET_IDS.map((id) => getPresetById(id));

	const OBSTACLE_OPTIONS: readonly { id: ObstacleKind; label: string }[] = [
		{ id: 'cylinder', label: 'Stone Cylinder' },
		{ id: 'foil', label: 'Tilted Foil' },
		{ id: 'dual', label: 'Dual Cylinders' },
		{ id: 'flat-plate', label: 'Bluff Plate' }
	];

	const LAYER_OPTIONS: readonly { id: LayerView; label: string }[] = [
		{ id: 'dye', label: 'Dye & Tracers' },
		{ id: 'vorticity', label: 'Vorticity ω' },
		{ id: 'velocity', label: 'Velocity u' },
		{ id: 'pressure', label: 'Pressure p' }
	];

	const TOOL_OPTIONS: readonly { id: CanvasTool; label: string }[] = [
		{ id: 'inject-dye', label: 'Inject Dye' },
		{ id: 'paint-solid', label: 'Paint Solid' },
		{ id: 'erase-solid', label: 'Erase Solid' },
		{ id: 'move-probe', label: 'Move Probe' }
	];

	function syncReadouts(): void {
		diagnostics = computeFlowDiagnostics(sim);
		probeHistory = sim.probeHistory.slice();
		probe = { ...sim.probe };
		simTime = sim.simTime;
		obstacleDiameter = sim.params.obstacleDiameter;
	}

	function drawFrame(): void {
		if (!displayCanvas || !offscreenCanvas || !offscreenCtx || !offscreenImg) return;
		const ctx = displayCanvas.getContext('2d');
		if (!ctx) return;

		// 1. Render fixed-scale PDE field to offscreen 160x68 ImageData
		renderFieldToRgba(sim, layerView, theme, rgbaBuffer);
		offscreenImg.data.set(rgbaBuffer);
		offscreenCtx.putImageData(offscreenImg, 0, 0);

		const w = displayCanvas.width;
		const h = displayCanvas.height;
		const sx = w / GRID_NX;
		const sy = h / GRID_NY;

		ctx.imageSmoothingEnabled = true;
		ctx.imageSmoothingQuality = 'high';
		ctx.drawImage(offscreenCanvas, 0, 0, w, h);

		// 2. Optional velocity vector arrows (fixed physical length scale — never auto-normalized)
		if (showVectors || layerView === 'velocity') {
			const strideX = 8;
			const strideY = 6;
			const arrowScale = sx * 6.8;
			ctx.strokeStyle = theme === 'dark' ? 'rgba(241, 245, 249, 0.72)' : 'rgba(15, 23, 42, 0.72)';
			ctx.fillStyle = ctx.strokeStyle;
			ctx.lineWidth = Math.max(1, w / 860);

			ctx.beginPath();
			for (let j = 3; j < GRID_NY - 2; j += strideY) {
				for (let i = 4; i < GRID_NX - 3; i += strideX) {
					if (sim.solid[j * GRID_NX + i] === 1) continue;
					const x = i + 0.5;
					const y = j + 0.5;
					const ux = sampleU(sim.u, GRID_NX, GRID_NY, x, y);
					const vy = sampleV(sim.v, GRID_NX, GRID_NY, x, y);
					const spd = Math.hypot(ux, vy);
					if (spd < 0.02) continue;

					// Clamp arrow length against fixed speed scale so comparisons stay honest
					const capped = Math.min(spd, FIXED_SPEED_MAX) / spd;
					const x0 = x * sx;
					const y0 = y * sy;
					const dx = ux * capped * arrowScale;
					const dy = vy * capped * arrowScale;
					const x1 = x0 + dx;
					const y1 = y0 + dy;

					ctx.moveTo(x0, y0);
					ctx.lineTo(x1, y1);

					// Arrowhead
					const angle = Math.atan2(dy, dx);
					const headLen = Math.min(5.5, Math.hypot(dx, dy) * 0.42);
					ctx.moveTo(x1, y1);
					ctx.lineTo(x1 - headLen * Math.cos(angle - 0.5), y1 - headLen * Math.sin(angle - 0.5));
					ctx.moveTo(x1, y1);
					ctx.lineTo(x1 - headLen * Math.cos(angle + 0.5), y1 - headLen * Math.sin(angle + 0.5));
				}
			}
			ctx.stroke();
		}

		// 3. Optional passive Lagrangian tracer particles
		if (showTracers) {
			const { count, x: tx, y: ty, band, age } = sim.tracers;
			const r = Math.max(1.35, w / 520);
			const upperColor = theme === 'dark' ? 'rgba(186, 230, 253, 0.9)' : 'rgba(2, 132, 199, 0.85)';
			const lowerColor = theme === 'dark' ? 'rgba(253, 230, 138, 0.9)' : 'rgba(180, 83, 9, 0.85)';

			for (let bandId = 0; bandId < 2; bandId++) {
				ctx.fillStyle = bandId === 0 ? upperColor : lowerColor;
				ctx.beginPath();
				for (let k = 0; k < count; k++) {
					if (band[k] !== bandId || age[k] < 2) continue;
					const cx = tx[k] * sx;
					const cy = ty[k] * sy;
					ctx.moveTo(cx + r, cy);
					ctx.arc(cx, cy, r, 0, Math.PI * 2);
				}
				ctx.fill();
			}
		}

		// 4. Wake probe crosshair
		const px = (sim.probe.x + 0.5) * sx;
		const py = (sim.probe.y + 0.5) * sy;
		const crossR = Math.max(6, w / 115);
		ctx.save();
		ctx.strokeStyle = theme === 'dark' ? '#f8fafc' : '#0f172a';
		ctx.lineWidth = 1.6;
		ctx.beginPath();
		ctx.arc(px, py, crossR, 0, Math.PI * 2);
		ctx.moveTo(px - crossR - 4, py);
		ctx.lineTo(px - crossR + 3, py);
		ctx.moveTo(px + crossR - 3, py);
		ctx.lineTo(px + crossR + 4, py);
		ctx.moveTo(px, py - crossR - 4);
		ctx.lineTo(px, py - crossR + 3);
		ctx.moveTo(px, py + crossR - 3);
		ctx.lineTo(px, py + crossR + 4);
		ctx.stroke();

		ctx.font = `700 ${Math.max(10, Math.round(w / 76))}px ui-monospace, SFMono-Regular, monospace`;
		ctx.fillStyle = theme === 'dark' ? '#f8fafc' : '#0f172a';
		ctx.fillText('PROBE', px + crossR + 5, py + 4);
		ctx.restore();
	}

	function stopLoop(): void {
		if (rafId !== null && typeof window !== 'undefined') {
			window.cancelAnimationFrame(rafId);
			rafId = null;
		}
	}

	function startLoop(): void {
		if (typeof window === 'undefined' || rafId !== null) return;
		const tick = () => {
			if (!isPlaying || !isVisible || document.hidden) {
				rafId = null;
				return;
			}
			// Fast non-blocking warmup burst on preset load, then smooth 2-step real-time cadence
			const stepsThisFrame = warmupRemaining > 0 ? Math.min(8, warmupRemaining) : 2;
			if (warmupRemaining > 0) {
				warmupRemaining = Math.max(0, warmupRemaining - stepsThisFrame);
			}
			stepFluid(sim, stepsThisFrame);
			drawFrame();
			frameCounter += 1;
			if (frameCounter % 3 === 0 || warmupRemaining === 0) {
				syncReadouts();
			}
			rafId = window.requestAnimationFrame(tick);
		};
		rafId = window.requestAnimationFrame(tick);
	}

	function selectPreset(id: PresetId): void {
		const spec = getPresetById(id);
		activePresetId = id;
		inflowSpeed = spec.params.inflowSpeed;
		viscosity = spec.params.viscosity;
		pressureProjection = spec.params.pressureProjection;
		momentumAdvection = spec.params.momentumAdvection;
		obstacleKind = spec.params.obstacleKind;
		layerView = spec.defaultLayer;
		showTracers = spec.showTracers;
		showVectors = spec.showVectors;

		if (reducedMotion) {
			// Compute deterministic developed snapshot without looping animation
			resetFluidPreset(sim, id, false);
			stepFluid(sim, spec.warmupSteps);
			warmupRemaining = 0;
			isPlaying = false;
			stopLoop();
		} else {
			// Prime a short immediate slice synchronously (< 30 ms) and fast-forward remaining smoothly
			resetFluidPreset(sim, id, false);
			const initialSlice = Math.min(24, spec.warmupSteps);
			stepFluid(sim, initialSlice);
			warmupRemaining = Math.max(0, Math.min(220, spec.warmupSteps - initialSlice));
			isPlaying = true;
			startLoop();
		}

		syncReadouts();
		drawFrame();
		announcement = `Loaded ${spec.shortLabel} preset. ${spec.takeaway}`;
	}

	function handleTogglePlay(): void {
		isPlaying = !isPlaying;
		if (isPlaying) {
			startLoop();
			announcement = 'Fluid simulation playing.';
		} else {
			stopLoop();
			syncReadouts();
			drawFrame();
			announcement = 'Fluid simulation paused.';
		}
	}

	function handleStepOnce(): void {
		isPlaying = false;
		stopLoop();
		stepFluid(sim, 12);
		syncReadouts();
		drawFrame();
		announcement = `Stepped forward 12 simulation steps to time ${sim.simTime.toFixed(1)}.`;
	}

	function handleReset(): void {
		resetFluidCurrentParams(sim, reducedMotion ? 180 : 18);
		warmupRemaining = reducedMotion ? 0 : 140;
		syncReadouts();
		drawFrame();
		if (isPlaying && !reducedMotion) startLoop();
		announcement = 'Reset fluid channel from deterministic initial conditions.';
	}

	function handleInflowChange(next: number): void {
		inflowSpeed = next;
		updateFlowParams(sim, { inflowSpeed: next });
		syncReadouts();
	}

	function handleViscosityChange(next: number): void {
		viscosity = next;
		updateFlowParams(sim, { viscosity: next });
		syncReadouts();
	}

	function handleToggleProjection(): void {
		pressureProjection = !pressureProjection;
		updateFlowParams(sim, { pressureProjection });
		if (!pressureProjection) {
			showTracers = true;
		}
		if (!isPlaying) {
			stepFluid(sim, 4);
			drawFrame();
		}
		syncReadouts();
		announcement = pressureProjection
			? 'Helmholtz-Hodge pressure projection turned on: velocity field is now divergence-free.'
			: 'Helmholtz-Hodge pressure projection turned off: fluid compresses against the obstacle nose.';
	}

	function handleToggleAdvection(): void {
		momentumAdvection = !momentumAdvection;
		updateFlowParams(sim, { momentumAdvection });
		if (!isPlaying) {
			stepFluid(sim, 4);
			drawFrame();
		}
		syncReadouts();
		announcement = momentumAdvection
			? 'Nonlinear momentum advection turned on.'
			: 'Nonlinear momentum advection turned off: isolating viscous Stokes diffusion.';
	}

	function handleObstacleChange(kind: ObstacleKind): void {
		obstacleKind = kind;
		setObstacleKind(sim, kind);
		if (!isPlaying) {
			stepFluid(sim, 4);
			drawFrame();
		}
		syncReadouts();
		announcement = `Switched obstacle geometry to ${kind}.`;
	}

	function applyPointerAction(event: PointerEvent): void {
		if (!displayCanvas) return;
		const rect = displayCanvas.getBoundingClientRect();
		const cx = ((event.clientX - rect.left) / rect.width) * GRID_NX;
		const cy = ((event.clientY - rect.top) / rect.height) * GRID_NY;

		if (activeTool === 'inject-dye') {
			injectDyeBurst(sim, cx, cy, 4.0);
		} else if (activeTool === 'paint-solid') {
			applySolidBrush(sim, cx, cy, 3.0, 1);
		} else if (activeTool === 'erase-solid') {
			applySolidBrush(sim, cx, cy, 3.5, 0);
		} else if (activeTool === 'move-probe') {
			setProbePosition(sim, cx, cy);
		}
		syncReadouts();
		drawFrame();
	}

	function handlePointerDown(event: PointerEvent): void {
		pointerDown = true;
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		applyPointerAction(event);
	}

	function handlePointerMove(event: PointerEvent): void {
		if (!pointerDown) return;
		applyPointerAction(event);
	}

	function handlePointerUp(event: PointerEvent): void {
		pointerDown = false;
		try {
			(event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId);
		} catch {
			// Ignore if pointer was not captured
		}
	}

	$effect(() => {
		// Redraw immediately when view layer, overlays, or theme change while paused
		void layerView;
		void showTracers;
		void showVectors;
		void theme;
		drawFrame();
	});

	onMount(() => {
		const params = new URLSearchParams(window.location.search);
		const wantsReduced =
			params.get('motion') === 'reduce' ||
			window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
			document.documentElement.dataset.motion === 'still';
		reducedMotion = wantsReduced;

		offscreenCanvas = document.createElement('canvas');
		offscreenCanvas.width = GRID_NX;
		offscreenCanvas.height = GRID_NY;
		offscreenCtx = offscreenCanvas.getContext('2d');
		offscreenImg = offscreenCtx ? offscreenCtx.createImageData(GRID_NX, GRID_NY) : null;

		if (displayCanvas) {
			displayCanvas.width = 960;
			displayCanvas.height = 408;
		}

		// Initialize default Kármán vortex street preset
		if (wantsReduced) {
			resetFluidPreset(sim, 'karman-vortex-street', false);
			stepFluid(sim, 460);
			warmupRemaining = 0;
			isPlaying = false;
		} else {
			resetFluidPreset(sim, 'karman-vortex-street', false);
			stepFluid(sim, 32);
			warmupRemaining = 260;
			isPlaying = true;
		}
		syncReadouts();
		drawFrame();

		let observer: IntersectionObserver | null = null;
		if (typeof IntersectionObserver !== 'undefined' && rootEl) {
			observer = new IntersectionObserver(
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
			observer.observe(rootEl);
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
			observer?.disconnect();
			document.removeEventListener('visibilitychange', handleVisibilityChange);
		};
	});
</script>

<div class="vsc-app" bind:this={rootEl} data-testid="vsc-interactive-app">
	<div class="vsc-sr-only" aria-live="polite">{announcement}</div>

	<!-- Curated Worked Regimes -->
	<div class="vsc-preset-bar">
		<div class="vsc-preset-buttons" role="group" aria-label="Worked flow regimes">
			{#each orderedPresets as preset (preset.id)}
				<button
					type="button"
					class="vsc-preset-btn"
					class:vsc-preset-btn--warn={preset.id === 'incompressibility-off'}
					aria-pressed={activePresetId === preset.id}
					data-testid="vsc-preset-{preset.id}"
					onclick={() => selectPreset(preset.id)}
				>
					<span class="vsc-preset-btn__name">{preset.shortLabel}</span>
					<span class="vsc-preset-btn__tag">{preset.regimeTag}</span>
				</button>
			{/each}
		</div>

		<p class="vsc-takeaway" data-testid="vsc-takeaway">
			<span><strong>{activePreset.shortLabel}:</strong> {activePreset.takeaway}</span>
			<button
				type="button"
				class="vsc-btn"
				onclick={() => onThemeChange(theme === 'dark' ? 'light' : 'dark')}
			>
				{theme === 'dark' ? 'Light Lab' : 'Dark Chamber'}
			</button>
		</p>
	</div>

	<!-- Live Quantitative Diagnostics -->
	<div class="vsc-telemetry" aria-label="Live flow diagnostics">
		<div class="vsc-metric">
			<span class="vsc-metric__label">Reynolds <span style="text-transform: none;">Re</span></span>
			<span class="vsc-metric__value" data-testid="vsc-metric-re">
				{diagnostics.reynolds.toFixed(1)}
			</span>
			<span class="vsc-metric__sub">UD / ν (D = {obstacleDiameter})</span>
		</div>

		<div class="vsc-metric">
			<span class="vsc-metric__label">Strouhal <span style="text-transform: none;">St</span></span>
			<span class="vsc-metric__value" data-testid="vsc-metric-st">
				{diagnostics.strouhal !== null ? diagnostics.strouhal.toFixed(3) : '—'}
			</span>
			<span class="vsc-metric__sub">
				{diagnostics.strouhal !== null ? 'fD / U (gated)' : 'Steady / gated'}
			</span>
		</div>

		<div class="vsc-metric" class:vsc-metric--warn={!pressureProjection}>
			<span class="vsc-metric__label">Max <span style="text-transform: none;">|∇·u|</span></span>
			<span class="vsc-metric__value" data-testid="vsc-metric-div">
				{diagnostics.maxDivergence.toExponential(2)}
			</span>
			<span class="vsc-metric__sub">
				{pressureProjection ? 'Incompressible' : 'Compressing!'}
			</span>
		</div>

		<div class="vsc-metric">
			<span class="vsc-metric__label">Peak <span style="text-transform: none;">|ω|</span></span>
			<span class="vsc-metric__value">{diagnostics.maxVorticity.toFixed(3)}</span>
			<span class="vsc-metric__sub">Vorticity (t⁻¹)</span>
		</div>

		<div class="vsc-metric" class:vsc-metric--warn={!pressureProjection}>
			<span class="vsc-metric__label">Nose Tracers</span>
			<span class="vsc-metric__value" data-testid="vsc-metric-nose">
				{diagnostics.noseTracerCount}
			</span>
			<span class="vsc-metric__sub">
				{pressureProjection ? 'Parting cleanly' : 'Piling at nose'}
			</span>
		</div>

		<div class="vsc-metric" class:vsc-metric--warn={!pressureProjection || !momentumAdvection}>
			<span class="vsc-metric__label">Regime</span>
			<span class="vsc-metric__value" style="font-size: 0.8rem;" data-testid="vsc-metric-status">
				{diagnostics.regimeStatus}
			</span>
			<span class="vsc-metric__sub">t = {simTime.toFixed(1)}</span>
		</div>
	</div>

	<!-- Stage + Control Panel -->
	<div class="vsc-stage-grid">
		<div class="vsc-viewport-col">
			<div class="vsc-canvas-frame">
				<canvas
					bind:this={displayCanvas}
					class="vsc-canvas"
					data-testid="vsc-canvas"
					aria-label="Interactive 2D incompressible Navier-Stokes wind tunnel channel"
					onpointerdown={handlePointerDown}
					onpointermove={handlePointerMove}
					onpointerup={handlePointerUp}
					onpointercancel={handlePointerUp}
				></canvas>
				<div class="vsc-canvas-badge" class:vsc-canvas-badge--warn={!pressureProjection}>
					{GRID_NX}×{GRID_NY} Staggered MAC · Re = {diagnostics.reynolds.toFixed(0)} ·
					{pressureProjection ? '∇·u = 0 ON' : '∇·u = 0 OFF'}
				</div>
				<div class="vsc-canvas-hint">
					Drag canvas: {TOOL_OPTIONS.find((t) => t.id === activeTool)?.label}
				</div>
			</div>

			<!-- Fixed-scale legend -->
			<div class="vsc-colorbar">
				<div class="vsc-colorbar__top">
					<span>{scaleLegend.label}</span>
					<span>Units: {scaleLegend.unit}</span>
				</div>
				<div class="vsc-colorbar__bar" style="background: {scaleLegend.gradientCss};"></div>
				<div class="vsc-colorbar__ticks">
					<span>{scaleLegend.minLabel}</span>
					<span>{scaleLegend.midLabel}</span>
					<span>{scaleLegend.maxLabel}</span>
				</div>
			</div>

			<!-- Aligned SVG Wake Probe Chart -->
			<WakeProbeChart history={probeHistory} {probe} {diagnostics} {theme} {inflowSpeed} />
		</div>

		<!-- Controls Sidebar -->
		<aside class="vsc-controls" aria-label="Simulation controls">
			<div class="vsc-panel">
				<h3 class="vsc-panel__title">Transport</h3>
				<div class="vsc-btn-row">
					<button
						type="button"
						class="vsc-btn vsc-btn--primary"
						aria-pressed={isPlaying}
						data-testid="vsc-play-btn"
						onclick={handleTogglePlay}
					>
						{isPlaying ? 'Pause' : 'Play'}
					</button>
					<button type="button" class="vsc-btn" data-testid="vsc-step-btn" onclick={handleStepOnce}>
						Step +12
					</button>
					<button type="button" class="vsc-btn" data-testid="vsc-reset-btn" onclick={handleReset}>
						Reset
					</button>
				</div>
			</div>

			<div class="vsc-panel">
				<h3 class="vsc-panel__title">Causal Physics Toggles</h3>
				<div class="vsc-toggle-row" class:vsc-toggle-row--off={!pressureProjection}>
					<div class="vsc-toggle-info">
						<strong>Pressure Projection</strong>
						<span>∇·u = 0 (Helmholtz–Hodge)</span>
					</div>
					<button
						type="button"
						class="vsc-switch"
						aria-pressed={pressureProjection}
						data-testid="vsc-toggle-projection"
						onclick={handleToggleProjection}
					>
						{pressureProjection ? 'ON' : 'OFF'}
					</button>
				</div>

				<div class="vsc-toggle-row" class:vsc-toggle-row--off={!momentumAdvection}>
					<div class="vsc-toggle-info">
						<strong>Momentum Advection</strong>
						<span>(u·∇)u inertial self-transport</span>
					</div>
					<button
						type="button"
						class="vsc-switch"
						aria-pressed={momentumAdvection}
						data-testid="vsc-toggle-advection"
						onclick={handleToggleAdvection}
					>
						{momentumAdvection ? 'ON' : 'OFF'}
					</button>
				</div>
			</div>

			<div class="vsc-panel">
				<h3 class="vsc-panel__title">Flow Parameters</h3>
				<div class="vsc-slider-group">
					<div class="vsc-slider-head">
						<label for="vsc-inflow">Inflow speed <em>U</em></label>
						<code>{inflowSpeed.toFixed(2)} cells/t</code>
					</div>
					<input
						id="vsc-inflow"
						class="vsc-slider"
						type="range"
						min="0.20"
						max="0.80"
						step="0.02"
						value={inflowSpeed}
						oninput={(e) => handleInflowChange(Number(e.currentTarget.value))}
					/>
				</div>

				<div class="vsc-slider-group">
					<div class="vsc-slider-head">
						<label for="vsc-viscosity">Kinematic viscosity <em>ν</em></label>
						<code>{viscosity.toFixed(3)}</code>
					</div>
					<input
						id="vsc-viscosity"
						class="vsc-slider"
						type="range"
						min="0.025"
						max="0.90"
						step="0.005"
						value={viscosity}
						oninput={(e) => handleViscosityChange(Number(e.currentTarget.value))}
					/>
				</div>

				<div class="vsc-slider-group">
					<span class="vsc-slider-head">Obstacle geometry</span>
					<div class="vsc-grid-2">
						{#each OBSTACLE_OPTIONS as obs (obs.id)}
							<button
								type="button"
								class="vsc-btn"
								aria-pressed={obstacleKind === obs.id}
								onclick={() => handleObstacleChange(obs.id)}
							>
								{obs.label}
							</button>
						{/each}
					</div>
				</div>
			</div>

			<div class="vsc-panel">
				<h3 class="vsc-panel__title">Diagnostic Layers</h3>
				<div class="vsc-grid-2">
					{#each LAYER_OPTIONS as layer (layer.id)}
						<button
							type="button"
							class="vsc-btn"
							aria-pressed={layerView === layer.id}
							data-testid="vsc-layer-{layer.id}"
							onclick={() => (layerView = layer.id)}
						>
							{layer.label}
						</button>
					{/each}
				</div>
				<label class="vsc-check-row">
					<input type="checkbox" bind:checked={showTracers} />
					<span>Lagrangian tracer particles</span>
				</label>
				<label class="vsc-check-row">
					<input type="checkbox" bind:checked={showVectors} />
					<span>Velocity vector arrows</span>
				</label>
			</div>

			<div class="vsc-panel">
				<h3 class="vsc-panel__title">Canvas Tool</h3>
				<div class="vsc-grid-2">
					{#each TOOL_OPTIONS as tool (tool.id)}
						<button
							type="button"
							class="vsc-btn"
							aria-pressed={activeTool === tool.id}
							onclick={() => (activeTool = tool.id)}
						>
							{tool.label}
						</button>
					{/each}
				</div>
			</div>
		</aside>
	</div>

	<!-- Concise Mathematical & Numerical Caveat Disclosure -->
	<details class="vsc-details">
		<summary>How this solver works (and its 2D numerical limits)</summary>
		<div class="vsc-details__body">
			<p>
				Every frame advances the 2D incompressible Navier–Stokes equations on a
				<strong>160 × 68 staggered Marker-and-Cell (MAC) grid</strong> using three operator-splitting
				steps:
			</p>
			<ul>
				<li>
					<strong>1. Second-order MacCormack advection:</strong> transports velocity
					<code>(u·∇)u</code> and twin passive dye bands via RK2 midpoint backtracing with local extrema
					clamping — avoiding the heavy numerical viscosity of first-order upwind schemes that would damp
					out Kármán shedding.
				</li>
				<li>
					<strong>2. Implicit viscous diffusion:</strong> solves
					<code>(I − νΔt∇²) u** = u*</code> with Red-Black Gauss–Seidel iterations so high-viscosity laminar
					flows stay unconditionally stable while no-slip obstacle faces generate boundary-layer vorticity.
				</li>
				<li>
					<strong>3. Helmholtz–Hodge pressure projection:</strong> solves the Poisson equation
					<code>∇²p = ∇·u**</code> with 52 warm-started Red-Black SOR iterations and subtracts
					<code>∇p</code> so <code>max |∇·u| ~ 10⁻⁴</code>. Turning this toggle off skips the
					Poisson solve, revealing why pressure is the invisible messenger that steers
					incompressible flow around obstacles.
				</li>
			</ul>
			<p>
				<strong>Honest caveats:</strong> This is a 2D laminar-to-transitional finite-grid channel (no
				3D vortex stretching or Kolmogorov turbulent cascade), bounded by finite free-slip top and bottom
				walls and a zero-gradient outflow. All color scales and vector arrows remain fixed across regimes
				so visual comparisons never shift silently.
			</p>
		</div>
	</details>
</div>
