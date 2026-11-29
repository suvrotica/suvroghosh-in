<script lang="ts">
	import { onMount, type Component } from 'svelte';
	import { resolve } from '$app/paths';
	import './golden-angle-chamber.css';

	type ChamberTheme = 'dark' | 'light';

	type AppProps = {
		theme: ChamberTheme;
		onThemeChange: (next: ChamberTheme) => void;
		isFullscreen: boolean;
		onToggleFullscreen: () => void;
	};

	let AppComponent = $state<Component<AppProps> | null>(null);
	let forceStaticFallback = $state<boolean>(false);
	let loadError = $state<string | null>(null);
	let theme = $state<ChamberTheme>('dark');
	let isFullscreen = $state<boolean>(false);
	let fullscreenFallback = $state<boolean>(false);
	let shellEl = $state<HTMLElement | null>(null);

	async function handleToggleFullscreen(): Promise<void> {
		if (!shellEl || typeof document === 'undefined') return;
		if (document.fullscreenElement === shellEl) {
			await document.exitFullscreen().catch(() => {});
			isFullscreen = false;
			fullscreenFallback = false;
			return;
		}
		if (fullscreenFallback) {
			fullscreenFallback = false;
			isFullscreen = false;
			return;
		}
		try {
			if (typeof shellEl.requestFullscreen !== 'function') {
				throw new Error('Fullscreen API unavailable');
			}
			await shellEl.requestFullscreen();
			isFullscreen = true;
		} catch {
			fullscreenFallback = true;
		}
	}

	$effect(() => {
		if (!fullscreenFallback && !isFullscreen) return;
		if (typeof document === 'undefined') return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== 'Escape') return;
			event.preventDefault();
			if (document.fullscreenElement === shellEl) {
				void document.exitFullscreen().catch(() => {});
			}
			fullscreenFallback = false;
			isFullscreen = false;
		};
		document.addEventListener('keydown', onKeyDown);
		return () => {
			document.removeEventListener('keydown', onKeyDown);
		};
	});

	onMount(() => {
		const onFullscreenChange = () => {
			isFullscreen = Boolean(shellEl && document.fullscreenElement === shellEl);
			if (!isFullscreen && document.fullscreenElement === null) {
				// Keep fallback state untouched unless native fullscreen exited
			}
		};
		document.addEventListener('fullscreenchange', onFullscreenChange);

		const params = new URLSearchParams(window.location.search);
		if (
			params.get('canvas') === 'off' ||
			params.get('webgl') === 'off' ||
			params.get('fallback') === '1'
		) {
			forceStaticFallback = true;
			return () => {
				document.removeEventListener('fullscreenchange', onFullscreenChange);
			};
		}

		let cancelled = false;
		void (async () => {
			try {
				const mod = await import('./GoldenAngleApp.svelte');
				if (!cancelled) {
					AppComponent = mod.default;
				}
			} catch (err) {
				if (!cancelled) {
					loadError =
						err instanceof Error
							? err.message
							: 'The interactive Golden Angle Chamber could not be loaded.';
				}
			}
		})();

		return () => {
			cancelled = true;
			document.removeEventListener('fullscreenchange', onFullscreenChange);
		};
	});
</script>

<section
	bind:this={shellEl}
	class="gac-shell article-breakout not-prose"
	class:gac-shell--fullscreen={fullscreenFallback}
	data-gac-theme={theme}
	aria-label="The Golden Angle Chamber interactive phyllotaxis laboratory"
	data-testid="golden-angle-chamber-shell"
	data-tts-exclude
>
	<header class="gac-intro">
		<div class="gac-intro__top">
			<h1 class="gac-intro__title">The Golden Angle Chamber: Why Sunflowers Count in Fibonacci</h1>
			<p class="gac-intro__meta">
				By <a href={resolve('/resume')} rel="author">Suvro Ghosh</a>
				<span aria-hidden="true">·</span>
				Published <time datetime="2026-11-29">29 November 2026</time>
				<span aria-hidden="true">·</span>
				Updated <time datetime="2026-11-29">29 November 2026</time>
			</p>
		</div>

		<p class="gac-intro__lead">
			Why does a sunflower head place each new seed 137.508° past the last—and why does nudging that
			angle by just half a degree collapse a uniform spiral into empty gaps and spokes?
		</p>
	</header>

	{#if AppComponent && !forceStaticFallback}
		<AppComponent
			{theme}
			onThemeChange={(next) => (theme = next)}
			isFullscreen={isFullscreen || fullscreenFallback}
			onToggleFullscreen={handleToggleFullscreen}
		/>
	{:else}
		<div class="gac-fallback" data-testid="golden-angle-static-fallback">
			<p class="gac-fallback__desc">
				Under Vogel’s equal-area spiral (r ∝ √n) at the Golden Angle 137.508° = 360°/φ², 300
				primordia cells pack with bounded Voronoi area CV ≈ 0.098 and weave interlocking (21, 34)
				Fibonacci contact spirals. Shifting by less than half a degree to 138° enters the 23/60
				rational corridor and shears the floret field into visible gaps and spokes.
			</p>

			{#if loadError}
				<p role="alert" class="gac-fallback__alert">
					Interactive laboratory unavailable ({loadError}). Showing the verified chamber snapshot
					below.
				</p>
			{/if}

			<img
				src="/images/visualizations/the-golden-angle-chamber/poster.png"
				alt="Computed Golden Angle Chamber Voronoi tessellation and Fibonacci (21, 34) parastichy spirals for 300 Vogel primordia at 137.508 degrees."
				width="1200"
				height="630"
				loading="eager"
				decoding="async"
			/>
		</div>
	{/if}

	<noscript>
		<p class="gac-noscript">
			Enable JavaScript to run the interactive phyllotaxis chamber, sweep divergence angles, toggle
			bounded Voronoi tessellation and parastichy spirals, and inspect the packing spectrum.
		</p>
	</noscript>
</section>
