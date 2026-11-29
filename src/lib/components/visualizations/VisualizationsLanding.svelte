<script lang="ts">
	import { resolve } from '$app/paths';
	import ArtificialLifeLab from './artificial-life/ArtificialLifeLab.svelte';
	import type { BlogPostSummary } from '$lib/content/posts';
	import { visualizationSummaries } from '$lib/visualizations/registry';

	type Props = {
		posts: BlogPostSummary[];
		totalResults: number;
	};

	let { posts, totalResults }: Props = $props();
	const postSubjects: Record<string, readonly string[]> = {
		'binaural-acoustic-soundboard': visualizationSummaries['binaural-acoustic-soundboard'].subjects,
		'circuit-bench': visualizationSummaries['circuit-bench'].subjects,
		'post-to-uml': visualizationSummaries['post-to-uml'].subjects,
		'knowledge-gap-atlas': visualizationSummaries['knowledge-gap-atlas'].subjects,
		'strange-matter': visualizationSummaries['strange-matter'].subjects,
		'through-a-different-glass': visualizationSummaries['through-a-different-glass'].subjects,
		'between-a-click-and-a-page': visualizationSummaries['between-a-click-and-a-page'].subjects,
		'prompt-atlas': visualizationSummaries['prompt-atlas'].subjects,
		'a-place-for-every-idea': visualizationSummaries['a-place-for-every-idea'].subjects,
		'build-one-build-a-thousand': visualizationSummaries['build-one-build-a-thousand'].subjects,
		'the-six-week-shadow': visualizationSummaries['the-six-week-shadow'].subjects,
		'the-museum-of-almost': visualizationSummaries['the-museum-of-almost'].subjects,
		'the-patient-between-the-systems':
			visualizationSummaries['the-patient-between-the-systems'].subjects,
		'the-piano-that-forgives': visualizationSummaries['the-piano-that-forgives'].subjects,
		'the-scale-elevator-from-ion-to-city':
			visualizationSummaries['the-scale-elevator-from-ion-to-city'].subjects,
		'hello-fragment-your-first-shader-from-scratch':
			visualizationSummaries['hello-fragment'].subjects,
		'ray-marching-fragment-shader-from-scratch':
			visualizationSummaries['ray-marching-cathedral'].subjects,
		'hello-observable-your-first-living-d3-visualization': ['Mathematics'],
		'artificial-life-lab-evolve-a-digital-ecosystem-in-your-browser': [
			'Biology',
			'Computer Science'
		],
		'monte-carlo-laboratory': ['Mathematics', 'Statistics', 'Scientific Computing'],
		'create-art-living-pigment-studio': ['Generative Art', 'Chemistry', 'Computer Science'],
		'domain-coloring-complex-functions-explorer': ['Mathematics', 'Scientific Computing'],
		'the-neuron-zoo': ['Biology', 'Mathematics', 'Scientific Computing'],
		'lightning-atlas': ['Physics', 'Scientific Computing'],
		'reaction-diffusion-atlas': visualizationSummaries['reaction-diffusion-atlas'].subjects,
		'belousov-zhabotinsky-laboratory':
			visualizationSummaries['belousov-zhabotinsky-laboratory'].subjects,
		'the-prior-authorization-machine':
			visualizationSummaries['prior-authorization-machine'].subjects,
		'human-ai-icu-prediction-laboratory':
			visualizationSummaries['human-ai-icu-prediction-laboratory'].subjects,
		'the-profile-that-knows-almost-nothing-about-you':
			visualizationSummaries['the-profile-that-knows-almost-nothing-about-you'].subjects,
		'the-strange-attractor-orchestra':
			visualizationSummaries['the-strange-attractor-orchestra'].subjects,
		'the-living-aperture': visualizationSummaries['the-living-aperture'].subjects,
		'fertilization-calcium-clock': visualizationSummaries['fertilization-calcium-clock'].subjects,
		'static-equilibrium-illusion': visualizationSummaries['static-equilibrium-illusion'].subjects,
		'the-matrix-is-random-why-does-it-have-a-shape':
			visualizationSummaries['the-matrix-is-random'].subjects,
		'how-spots-and-stripes-form': visualizationSummaries['how-spots-and-stripes-form'].subjects,
		'a-skin-that-paints-itself': visualizationSummaries['a-skin-that-paints-itself'].subjects,
		'how-fingerprints-form': visualizationSummaries['how-fingerprints-form'].subjects,
		'ink-that-follows-a-scent': visualizationSummaries['ink-that-follows-a-scent'].subjects,
		'the-epidemic-mosaic': visualizationSummaries['the-epidemic-mosaic'].subjects,
		'the-predator-prey-loom': visualizationSummaries['the-predator-prey-loom'].subjects,
		'why-two-aqi-apps-show-different-numbers':
			visualizationSummaries['why-two-aqi-apps-show-different-numbers'].subjects,
		'bengali-life-through-impressionist-brushstrokes-essay':
			visualizationSummaries['bengali-life-through-impressionist-brushstrokes-essay'].subjects,
		'piet-mondrian-a-pioneer-of-abstract-art':
			visualizationSummaries['piet-mondrian-a-pioneer-of-abstract-art'].subjects,
		'pointillism-san-antonio-and-texas-in-dots-of-color':
			visualizationSummaries['pointillism-san-antonio-and-texas-in-dots-of-color'].subjects,
		'abstract-expressionist-drip-painting-corruption-in-india':
			visualizationSummaries['abstract-expressionist-drip-painting-corruption-in-india'].subjects,
		'exploded-human-skull': visualizationSummaries['exploded-human-skull'].subjects,
		'the-little-city-of-wonders': visualizationSummaries['the-little-city-of-wonders'].subjects,
		'four-fundamental-subspaces-3d':
			visualizationSummaries['four-fundamental-subspaces-3d'].subjects,
		'the-room-that-remembers-every-clap':
			visualizationSummaries['the-room-that-remembers-every-clap'].subjects,
		'color-field-painting-color-edges-and-space':
			visualizationSummaries['color-field-painting-color-edges-and-space'].subjects,
		'the-vortex-street-chamber': visualizationSummaries['the-vortex-street-chamber'].subjects,
		'the-golden-angle-chamber': visualizationSummaries['the-golden-angle-chamber'].subjects
	};
	const subjects = [
		'All',
		'Design',
		'Entrepreneurship',
		'Psychology',
		'Learning',
		'Physics',
		'Chemistry',
		'Biology',
		'Healthcare',
		'Mathematics',
		'Statistics',
		'Algorithms',
		'Computer Science',
		'Machine Learning',
		'Scientific Computing',
		'Generative Art'
	] as const;
	const upcoming = [
		{
			title: 'Double-pendulum chaos',
			subject: 'Physics',
			detail: 'Release two almost-identical pendulums and watch predictability split apart.'
		},
		{
			title: 'Gradient descent landscapes',
			subject: 'Machine Learning',
			detail: 'Move a starting point and follow an optimiser down a changing loss surface.'
		}
	] as const;

	let selectedSubject = $state<(typeof subjects)[number]>('All');
	let visiblePosts = $derived(
		selectedSubject === 'All'
			? posts
			: posts.filter((post) =>
					[...(post.tags ?? []), ...(postSubjects[post.slug] ?? [])].some(
						(tag) => tag.toLocaleLowerCase('en') === selectedSubject.toLocaleLowerCase('en')
					)
				)
	);

	function seriesLabel(post: BlogPostSummary) {
		const labels = [...(post.series ?? [])];
		if (post.seriesPart !== undefined) {
			labels.push(`Part ${post.seriesPart}${post.seriesChapter ? ` · ${post.seriesChapter}` : ''}`);
		}
		return labels.join(' · ');
	}
</script>

<div class="visualizations-landing page-enter mx-auto max-w-6xl pb-8">
	<section
		class="relative overflow-hidden rounded-2xl border border-neutral-700 bg-neutral-950 px-5 py-10 text-white shadow-2xl shadow-neutral-950/20 sm:px-8 sm:py-14 md:px-12"
		data-route-scene="lab"
	>
		<div class="pointer-events-none absolute inset-0 opacity-70" aria-hidden="true">
			<div class="absolute -top-24 -left-20 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl"></div>
			<div
				class="absolute -right-16 -bottom-28 h-80 w-80 rounded-full bg-fuchsia-500/20 blur-3xl"
			></div>
			<div class="visualization-grid absolute inset-0 opacity-20"></div>
			<div class="lab-orbits">
				<span></span>
				<span></span>
				<span></span>
			</div>
		</div>
		<div class="relative max-w-4xl">
			<a
				href={resolve('/blog')}
				class="mb-7 inline-flex min-h-11 items-center text-sm font-bold text-neutral-300 underline decoration-neutral-500 underline-offset-4 hover:text-white"
			>
				<span aria-hidden="true">←</span>&nbsp;All writing
			</a>
			<p class="mb-3 text-xs font-bold tracking-[0.2em] !text-cyan-300 uppercase">
				Interactive science gallery
			</p>
			<h1
				class="mb-5 text-4xl leading-none font-black tracking-tight !text-white sm:text-6xl md:text-7xl"
			>
				Visualizations
			</h1>
			<p class="mb-0 max-w-3xl text-left text-lg leading-relaxed !text-neutral-200 sm:text-xl">
				An interactive laboratory for exploring science, mathematics, statistics, algorithms,
				computer science, healthcare systems, and machine learning with D3, Observable notebooks,
				p5.js, Canvas, SVG, GLSL, and WebGL.
			</p>
			<div class="mt-6 flex flex-wrap gap-3">
				<a
					href={resolve('/blog/apps')}
					class="inline-flex min-h-11 items-center rounded-full border border-cyan-300/50 px-5 py-2 text-sm font-bold !text-cyan-200 underline-offset-4 hover:underline"
				>
					Looking for a useful tool? Browse Apps <span class="ml-2" aria-hidden="true">→</span>
				</a>
				<a
					href={resolve('/blog/visualizations/post-to-uml')}
					class="inline-flex min-h-11 items-center rounded-full border border-blue-400/60 bg-blue-500/15 px-5 py-2 text-sm font-bold !text-blue-200 underline-offset-4 hover:underline"
				>
					Post to UML: Draw in 14 UML Views <span class="ml-2" aria-hidden="true">→</span>
				</a>
			</div>
		</div>
	</section>

	<section class="mt-10" aria-labelledby="splat-studio-heading">
		<a
			href={resolve('/tools/splat-studio')}
			class="group grid overflow-hidden rounded-2xl border border-neutral-700 bg-neutral-950 text-white no-underline shadow-xl shadow-neutral-950/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-500 md:grid-cols-2"
		>
			<div class="overflow-hidden bg-black">
				<img
					src="/images/visualizations/splat-studio/social.png"
					alt="Cyan, violet, pink and gold splats trace the luminous ribbons of Aurora Knot against a dark background"
					width="1136"
					height="730"
					loading="lazy"
					class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transform-none"
				/>
			</div>
			<div class="flex flex-col justify-center p-6 sm:p-8 md:p-10">
				<p class="mb-3 text-xs font-bold tracking-[0.15em] !text-cyan-300 uppercase">
					Generative art studio
				</p>
				<h2 id="splat-studio-heading" class="m-0 text-3xl !text-white sm:text-4xl">Splat Studio</h2>
				<p class="mt-4 mb-0 text-left text-base leading-relaxed !text-neutral-300">
					Sculpt a little universe from light and colour. Explore six abstract 3D forms, change the
					splats and set them in motion, then share your scene or keep it as an image.
				</p>
				<p class="mt-5 mb-0 font-mono text-xs !text-neutral-400">
					6 forms · 6 splat styles · yours to shape
				</p>
				<span class="mt-6 inline-flex items-center text-sm font-bold !text-cyan-200">
					Open studio <span
						class="ml-2 transition-transform group-hover:translate-x-1 motion-reduce:transform-none"
						aria-hidden="true">→</span
					>
				</span>
			</div>
		</a>
	</section>

	<section class="mt-10" aria-labelledby="mondrian-studio-heading">
		<a
			href={resolve('/tools/mondrian-studio')}
			class="group grid overflow-hidden rounded-2xl border border-neutral-300 bg-[#f3efe3] text-[#171714] no-underline shadow-xl shadow-neutral-950/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#245294] md:grid-cols-2 dark:border-neutral-700"
		>
			<div class="overflow-hidden bg-[#dedad0]">
				<img
					src="/images/visualizations/mondrian-studio/social.png"
					alt="Fourteen warm-white, red, yellow, and blue rectangles separated by near-black horizontal and vertical boundaries with directional oil brushwork"
					width="1200"
					height="630"
					loading="lazy"
					class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transform-none"
				/>
			</div>
			<div class="flex flex-col justify-center p-6 sm:p-8 md:p-10">
				<p class="mb-3 text-xs font-bold tracking-[0.15em] !text-[#245294] uppercase">
					Algorithmic painting studio
				</p>
				<h2 id="mondrian-studio-heading" class="m-0 text-3xl !text-[#171714] sm:text-4xl">
					Mondrian Studio
				</h2>
				<p class="mt-4 mb-0 text-left text-base leading-relaxed !text-[#35342e]">
					Change the spacing, color, and paint. Watch a new rectilinear composition take shape
					through layered oil brushwork, read the companion essay on Piet Mondrian, and export a
					clean high-resolution painting.
				</p>
				<p class="mt-5 mb-0 font-mono text-xs !text-[#4a4840]">
					6–30 panels · seeded oil-on-canvas · 4096 px export
				</p>
				<span class="mt-6 inline-flex items-center text-sm font-bold !text-[#c83b30]">
					Open studio <span
						class="ml-2 transition-transform group-hover:translate-x-1 motion-reduce:transform-none"
						aria-hidden="true">→</span
					>
				</span>
			</div>
		</a>
	</section>

	<section class="mt-10" aria-labelledby="pointillism-studio-heading">
		<a
			href={resolve('/tools/pointillism-studio')}
			class="group grid overflow-hidden rounded-2xl border border-neutral-300 bg-[#f4efe4] text-[#191815] no-underline shadow-xl shadow-neutral-950/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#265c73] md:grid-cols-2 dark:border-neutral-700"
		>
			<div class="overflow-hidden bg-[#dedad0]">
				<img
					src="/images/visualizations/pointillism-studio/social.png"
					alt="An interpreted San Antonio river path scene painted from thousands of small colored oil dabs showing walkers beside a shaded limestone path, an arched stone bridge, mature bald cypress and live oak trees, and reflected river water"
					width="1200"
					height="630"
					loading="lazy"
					class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transform-none"
				/>
			</div>
			<div class="flex flex-col justify-center p-6 sm:p-8 md:p-10">
				<p class="mb-3 text-xs font-bold tracking-[0.15em] !text-[#265c73] uppercase">
					Algorithmic painting studio
				</p>
				<h2 id="pointillism-studio-heading" class="m-0 text-3xl !text-[#191815] sm:text-4xl">
					Pointillism Studio
				</h2>
				<p class="mt-4 mb-0 text-left text-base leading-relaxed !text-[#38362f]">
					Choose a Texas scene. Change the dots and colors. Watch everyday San Antonio river paths,
					neighborhood porches, market plazas, and Hill Country creeks emerge from thousands of oil
					dabs, inspect the painted ground close up, and save a 4096 px PNG.
				</p>
				<p class="mt-5 mb-0 font-mono text-xs !text-[#4a4840]">
					4 Texas scene families · close-up dab inspection · 4096 px export
				</p>
				<span class="mt-6 inline-flex items-center text-sm font-bold !text-[#b85238]">
					Open studio <span
						class="ml-2 transition-transform group-hover:translate-x-1 motion-reduce:transform-none"
						aria-hidden="true">→</span
					>
				</span>
			</div>
		</a>
	</section>

	<section class="mt-10" aria-labelledby="drip-painting-studio-heading">
		<a
			href={resolve('/tools/drip-painting-studio')}
			class="group grid overflow-hidden rounded-2xl border border-neutral-300 bg-[#f3efe3] text-[#1c1b1a] no-underline shadow-xl shadow-neutral-950/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1e526b] md:grid-cols-2 dark:border-neutral-700"
		>
			<div class="overflow-hidden bg-[#dedad0]">
				<img
					src="/images/visualizations/drip-painting-studio/social.png"
					alt="A non-figurative Abstract Expressionist drip painting on warm unbleached cotton-duck cloth showing sweeping ribbons, matte slow-turn pools, and spatter droplets in carbon-stamp black, file-tape red, ledger ochre, and lime-whitewash"
					width="1200"
					height="630"
					loading="lazy"
					class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transform-none"
				/>
			</div>
			<div class="flex flex-col justify-center p-6 sm:p-8 md:p-10">
				<p class="mb-3 text-xs font-bold tracking-[0.15em] !text-[#1e526b] uppercase">
					Algorithmic painting studio
				</p>
				<h2 id="drip-painting-studio-heading" class="m-0 text-3xl !text-[#1c1b1a] sm:text-4xl">
					Drip Painting Studio
				</h2>
				<p class="mt-4 mb-0 text-left text-base leading-relaxed !text-[#38362f]">
					Hold the path steady. Change the flow, passes, sweep, and layers—and watch single gestures
					tangle into an opaque web across four non-figurative studies on woven cotton-duck cloth.
				</p>
				<p class="mt-5 mb-0 font-mono text-xs !text-[#4a4840]">
					4 non-figurative studies · conformal relief · 4096 px export
				</p>
				<span class="mt-6 inline-flex items-center text-sm font-bold !text-[#a8342a]">
					Open studio <span
						class="ml-2 transition-transform group-hover:translate-x-1 motion-reduce:transform-none"
						aria-hidden="true">→</span
					>
				</span>
			</div>
		</a>
	</section>

	<section class="mt-10" aria-labelledby="color-field-studio-heading">
		<a
			href={resolve('/tools/color-field-studio')}
			class="group grid overflow-hidden rounded-2xl border border-neutral-300 bg-[#f3efe3] text-[#1c1b1a] no-underline shadow-xl shadow-neutral-950/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1e526b] md:grid-cols-2 dark:border-neutral-700"
		>
			<div class="overflow-hidden bg-[#dedad0]">
				<img
					src="/images/visualizations/color-field-studio/social.png"
					alt="A non-figurative Color Field painting on warm unbleached cotton-duck canvas showing softly feathered horizontal areas of charcoal umber, Venetian maroon, and pale gold haze layered with translucent glazes"
					width="1200"
					height="630"
					loading="lazy"
					class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transform-none"
				/>
			</div>
			<div class="flex flex-col justify-center p-6 sm:p-8 md:p-10">
				<p class="mb-3 text-xs font-bold tracking-[0.15em] !text-[#1e526b] uppercase">
					Algorithmic painting studio
				</p>
				<h2 id="color-field-studio-heading" class="m-0 text-3xl !text-[#1c1b1a] sm:text-4xl">
					Color Field Studio
				</h2>
				<p class="mt-4 mb-0 text-left text-base leading-relaxed !text-[#38362f]">
					Vary color areas, area size, edge softness, and paint transparency. Watch broad passes and
					translucent glazes build quiet depth over woven cotton-duck canvas, inspect the surface
					close up, and export a 4096 px PNG.
				</p>
				<p class="mt-5 mb-0 font-mono text-xs !text-[#4a4840]">
					5 studies · edge &amp; glaze controls · 4096 px export
				</p>
				<span class="mt-6 inline-flex items-center text-sm font-bold !text-[#6e2326]">
					Open studio <span
						class="ml-2 transition-transform group-hover:translate-x-1 motion-reduce:transform-none"
						aria-hidden="true">→</span
					>
				</span>
			</div>
		</a>
	</section>

	<section
		class="mt-10"
		aria-labelledby="featured-experiment-heading"
		data-local-animation-owner="artificial-life"
	>
		<div class="mb-5 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
			<div>
				<p
					class="mb-1 text-xs font-bold tracking-[0.15em] text-neutral-500 uppercase dark:text-neutral-400"
				>
					Now exhibiting
				</p>
				<h2
					id="featured-experiment-heading"
					class="m-0 text-2xl text-neutral-950 sm:text-3xl dark:text-white"
				>
					An ecosystem that writes its own history
				</h2>
			</div>
			<p class="m-0 text-left text-sm text-neutral-600 dark:text-neutral-400">
				Change resources and inheritance; watch selection emerge.
			</p>
		</div>

		<ArtificialLifeLab
			title="Evolving Microbe Garden — gallery preview"
			compact={true}
			controls={false}
			caption="The complete exhibit adds scientific presets, 13 numeric controls, trait distributions, and an annotated source walkthrough."
		/>
	</section>

	<section class="mt-14" aria-labelledby="published-experiments-heading">
		<div class="mb-5 border-b border-neutral-300 pb-5 dark:border-neutral-700">
			<div class="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
				<div>
					<p
						class="mb-1 text-xs font-bold tracking-[0.15em] text-neutral-500 uppercase dark:text-neutral-400"
					>
						The collection
					</p>
					<h2
						id="published-experiments-heading"
						class="m-0 text-2xl text-neutral-950 sm:text-3xl dark:text-white"
					>
						Published experiments
					</h2>
				</div>
				<p class="m-0 text-left text-sm text-neutral-600 dark:text-neutral-400">
					{totalResults}
					{totalResults === 1 ? 'exhibit' : 'exhibits'} and growing
				</p>
			</div>
		</div>

		<div class="mb-7 flex flex-wrap gap-2" aria-label="Filter experiments by subject">
			{#each subjects as subject (subject)}
				<button
					type="button"
					onclick={() => (selectedSubject = subject)}
					aria-pressed={selectedSubject === subject}
					class="min-h-11 rounded-full border px-4 py-2 text-sm font-bold {selectedSubject ===
					subject
						? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-950'
						: 'border-neutral-300 bg-neutral-100 text-neutral-700 hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300'}"
				>
					{subject}
				</button>
			{/each}
		</div>

		{#if visiblePosts.length > 0}
			<div class="grid gap-5 sm:grid-cols-2">
				{#each visiblePosts as post (post.slug)}
					<a
						href={resolve('/blog/[category]/[slug]', {
							category: post.categorySlug ?? 'visualizations',
							slug: post.slug
						})}
						class="group overflow-hidden rounded-xl border border-neutral-300 bg-neutral-100 no-underline shadow-sm transition-transform hover:-translate-y-1 hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-600 dark:border-neutral-700 dark:bg-neutral-900 dark:focus-visible:outline-neutral-300"
					>
						<div class="aspect-video overflow-hidden bg-neutral-950">
							{#if post.thumbnail}
								<img
									src={post.thumbnail}
									alt={post.thumbnailAlt ?? ''}
									class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transform-none"
									loading="lazy"
								/>
							{:else}
								<div
									class="visualization-card-placeholder grid h-full place-items-center p-6 text-center"
									role="img"
									aria-label={`Interactive preview placeholder for ${post.title}`}
								>
									<div>
										<span
											class="mb-2 block font-mono text-xs tracking-[0.2em] text-cyan-300 uppercase"
											>Live notebook</span
										>
										<strong class="block text-xl text-white">Observable × D3</strong>
									</div>
								</div>
							{/if}
						</div>
						<div class="p-5">
							{#if seriesLabel(post)}
								<p
									class="mb-2 text-xs font-bold tracking-[0.12em] text-cyan-700 uppercase dark:text-cyan-300"
								>
									{seriesLabel(post)}
								</p>
							{/if}
							<div class="mb-3 flex flex-wrap gap-2">
								{#each [...(postSubjects[post.slug] ?? []), ...(post.tags ?? [])]
									.filter((tag, index, values) => subjects.includes(tag as (typeof subjects)[number]) && values.indexOf(tag) === index)
									.slice(0, 2) as tag (tag)}
									<span
										class="rounded-full border border-neutral-300 px-2.5 py-1 text-xs font-bold text-neutral-500 dark:border-neutral-700 dark:text-neutral-400"
										>{tag}</span
									>
								{/each}
							</div>
							<h3
								class="m-0 text-xl leading-snug text-neutral-950 group-hover:text-neutral-600 dark:text-white dark:group-hover:text-neutral-300"
							>
								{post.title}
							</h3>
							<p
								class="mt-3 mb-0 text-left text-sm leading-relaxed text-neutral-600 dark:text-neutral-400"
							>
								{post.description}
							</p>
							<span
								class="mt-5 inline-flex text-sm font-bold text-neutral-800 dark:text-neutral-200"
								>Enter exhibit <span
									class="ml-1 transition-transform group-hover:translate-x-1"
									aria-hidden="true">→</span
								></span
							>
						</div>
					</a>
				{/each}
			</div>
		{:else}
			<p
				class="rounded-xl border border-dashed border-neutral-400 p-7 text-center text-neutral-600 dark:border-neutral-600 dark:text-neutral-400"
			>
				No {selectedSubject} exhibit has opened yet. The backlog is ready; the gallery is growing one
				careful experiment at a time.
			</p>
		{/if}
	</section>

	<section
		class="mt-16 border-t border-neutral-300 pt-10 dark:border-neutral-700"
		aria-labelledby="coming-soon-heading"
	>
		<p
			class="mb-1 text-xs font-bold tracking-[0.15em] text-neutral-500 uppercase dark:text-neutral-400"
		>
			Behind the next doors
		</p>
		<h2
			id="coming-soon-heading"
			class="mt-0 mb-6 text-2xl text-neutral-950 sm:text-3xl dark:text-white"
		>
			Experiments in preparation
		</h2>
		<div class="grid gap-4 md:grid-cols-3">
			{#each upcoming as exhibit, index (exhibit.title)}
				<article
					class="relative overflow-hidden rounded-xl border border-neutral-300 bg-neutral-100 p-5 dark:border-neutral-700 dark:bg-neutral-900"
				>
					<span class="absolute top-4 right-4 font-mono text-xs text-neutral-400">0{index + 2}</span
					>
					<p
						class="mb-3 text-xs font-bold tracking-wide text-neutral-500 uppercase dark:text-neutral-400"
					>
						{exhibit.subject}
					</p>
					<h3 class="mt-0 mb-3 pr-8 text-lg text-neutral-950 dark:text-white">{exhibit.title}</h3>
					<p class="m-0 text-left text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
						{exhibit.detail}
					</p>
				</article>
			{/each}
		</div>
	</section>
</div>

<style>
	.visualization-grid {
		background-image:
			linear-gradient(rgba(255, 255, 255, 0.18) 1px, transparent 1px),
			linear-gradient(90deg, rgba(255, 255, 255, 0.18) 1px, transparent 1px);
		background-size: 3rem 3rem;
		mask-image: radial-gradient(circle at 35% 45%, black, transparent 78%);
	}

	.lab-orbits {
		position: absolute;
		inset: -22% -10% -25% 38%;
	}

	.lab-orbits span {
		position: absolute;
		inset: 12%;
		border: 1px solid rgb(103 232 249 / 24%);
		border-right-color: transparent;
		border-radius: 50%;
		transform: rotate(-12deg);
	}

	.lab-orbits span:nth-child(2) {
		inset: 25% 4% 4% 25%;
		border-color: rgb(232 121 249 / 22%);
		border-bottom-color: transparent;
		transform: rotate(18deg);
	}

	.lab-orbits span:nth-child(3) {
		inset: 38% 18% 18% 38%;
		border-color: rgb(255 255 255 / 18%);
		border-left-color: transparent;
		transform: rotate(42deg);
	}

	.visualization-card-placeholder {
		background-image:
			linear-gradient(rgba(34, 211, 238, 0.12) 1px, transparent 1px),
			linear-gradient(90deg, rgba(34, 211, 238, 0.12) 1px, transparent 1px),
			radial-gradient(circle at 50% 55%, rgba(217, 70, 239, 0.28), transparent 48%);
		background-size:
			2rem 2rem,
			2rem 2rem,
			auto;
	}

	:global(html[data-theme='high-contrast']) .lab-orbits {
		display: none;
	}

	@media (forced-colors: active), print {
		.lab-orbits {
			display: none;
		}
	}
</style>
