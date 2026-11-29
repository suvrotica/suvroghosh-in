<script lang="ts">
	import { onMount, type Component } from 'svelte';
	import { resolve } from '$app/paths';
	import type { LabTheme } from '$lib/visualizations/the-vortex-street-chamber';
	import './vortex-street-chamber.css';

	type AppProps = {
		theme: LabTheme;
		onThemeChange: (next: LabTheme) => void;
	};

	let AppComponent = $state<Component<AppProps> | null>(null);
	let forceStaticFallback = $state<boolean>(false);
	let loadError = $state<string | null>(null);
	let theme = $state<LabTheme>('dark');

	onMount(async () => {
		const params = new URLSearchParams(window.location.search);
		if (
			params.get('canvas') === 'off' ||
			params.get('webgl') === 'off' ||
			params.get('fallback') === '1'
		) {
			forceStaticFallback = true;
			return;
		}

		try {
			const mod = await import('./VortexStreetApp.svelte');
			AppComponent = mod.default;
		} catch (err) {
			loadError =
				err instanceof Error
					? err.message
					: 'The interactive Vortex Street Chamber could not be loaded.';
		}
	});
</script>

<section
	class="vsc-shell article-breakout not-prose"
	data-vsc-theme={theme}
	aria-label="The Vortex Street Chamber interactive 2D incompressible Navier-Stokes fluid laboratory"
	data-testid="vortex-street-chamber-shell"
	data-tts-exclude
>
	<header class="vsc-intro">
		<div class="vsc-intro__top">
			<h1 class="vsc-intro__title">The Vortex Street Chamber</h1>
			<p class="vsc-intro__meta">
				By <a href={resolve('/resume')} rel="author">Suvro Ghosh</a>
				<span aria-hidden="true">·</span>
				Published <time datetime="2026-11-29">29 November 2026</time>
				<span aria-hidden="true">·</span>
				Updated <time datetime="2026-11-29">29 November 2026</time>
			</p>
		</div>

		<p class="vsc-intro__lead">
			Why does a smooth stream break into alternating swirls behind a stone — and what happens when
			you turn off incompressibility?
		</p>
		<p class="vsc-intro__sub">
			Solve the 2D incompressible Navier–Stokes equations live on a staggered MAC grid. Vary the
			Reynolds number, inspect vorticity and pressure fields on fixed scales, measure the Strouhal
			shedding rhythm at the wake probe, or switch off Helmholtz–Hodge pressure projection and watch
			the stream pile straight into the obstacle nose.
		</p>
	</header>

	{#if AppComponent && !forceStaticFallback}
		<AppComponent {theme} onThemeChange={(next) => (theme = next)} />
	{:else}
		<div class="vsc-fallback" data-testid="vortex-street-static-fallback">
			<p style="margin: 0; font-weight: 700; color: var(--vsc-text);">
				Why does a smooth stream break into alternating swirls behind a stone — and what happens
				when you turn off incompressibility?
			</p>
			<p style="margin: 0; color: var(--vsc-text-soft); font-size: 0.92rem; line-height: 1.55;">
				On a 160 × 68 staggered Marker-and-Cell grid with second-order MacCormack advection and
				Helmholtz–Hodge pressure projection, low-Reynolds flow (Re ≈ 6) glides symmetrically past
				the cylinder, moderate flow (Re ≈ 24) forms twin steady attached eddies, and supercritical
				flow (Re ≈ 180) spontaneously sheds an alternating Kármán vortex street at Strouhal number
				St ≈ 0.20 while maintaining divergence residual max |∇·u| &lt; 10⁻³. Disabling pressure
				projection breaks incompressibility immediately: divergence jumps by three orders of
				magnitude and passive tracer particles pile into a compressed wedge at the obstacle nose.
			</p>

			{#if loadError}
				<p role="alert" style="margin: 0; color: var(--vsc-amber); font-weight: 600;">
					Interactive simulation unavailable ({loadError}). Showing the verified solver snapshot
					below.
				</p>
			{/if}

			<img
				src="/images/visualizations/the-vortex-street-chamber/poster.png"
				alt="Computed Vortex Street Chamber snapshot comparing a periodic Re = 180 Kármán vortex street in cyan and amber dye streaks against an uncompressed pressure-projection-off run where tracers pile up at the cylinder nose."
				width="1200"
				height="630"
				loading="eager"
				decoding="async"
			/>
		</div>
	{/if}

	<noscript>
		<p
			style="padding: 0 1.75rem 1.25rem; margin: 0; font-size: 0.88rem; color: var(--vsc-text-muted);"
		>
			Enable JavaScript to run the live 2D staggered-MAC Navier–Stokes solver, switch flow regimes,
			sketch obstacles, and inspect the wake-probe Strouhal trace.
		</p>
	</noscript>
</section>
