import type { VisualizationDefinition, VisualizationSummary } from './types';
import { helloFragmentMetadata } from './experiments/hello-fragment/metadata';
import { rayMarchingMetadata } from './experiments/ray-marching/metadata';

const visualizationLoaders = {
	'hello-fragment': () =>
		import('./experiments/hello-fragment').then((module) => module.helloFragment)
} satisfies Record<string, () => Promise<VisualizationDefinition>>;

const dedicatedShaderLoaders = {
	'ray-marching-cathedral': () =>
		import('./experiments/ray-marching').then((module) => module.rayMarchingCathedral)
};

export type VisualizationId = keyof typeof visualizationLoaders;
export type DedicatedShaderId = keyof typeof dedicatedShaderLoaders;

export const visualizationSummaries = {
	'binaural-acoustic-soundboard': {
		id: 'binaural-acoustic-soundboard',
		title: 'Binaural Acoustic Soundboard',
		description:
			'Mix steady rain, a quiet fan, distant city ambience, soft noise and optional stereo binaural tones. Save a mix you like, or set it to stop after 15, 30 or 60 minutes.',
		subjects: ['Physics', 'Design', 'Computer Science'],
		poster: '/images/visualizations/binaural-acoustic-soundboard/social.png',
		posterAlt:
			"Binaural Acoustic Soundboard's matte graphite mixer panel with amber status display, five channel faders, master rotary dial and sleep timer controls",
		href: '/blog/visualizations/binaural-acoustic-soundboard',
		status: 'published'
	},
	'circuit-bench': {
		id: 'circuit-bench',
		title: 'Circuit Bench: What Changes When You Change a Component?',
		description:
			'Build small electronic circuits, change component values, run a transient simulation and inspect voltage and current on an oscilloscope.',
		subjects: ['Physics', 'Computer Science', 'Scientific Computing'],
		poster: '/images/visualizations/circuit-bench/social.png',
		posterAlt:
			'Dark graphite Circuit Bench simulator showing a 5 V RC charging schematic, component inspector with rotary dial, and dual-channel oscilloscope traces',
		href: '/blog/visualizations/circuit-bench',
		status: 'published'
	},
	'fractal-trip': {
		id: 'fractal-trip',
		title: 'Fractal Trip: Change a Number, Follow the Pattern',
		description:
			'Change the equations behind colourful fractals. Follow a Mandelbrot zoom, explore a three-dimensional form and save the view you discover.',
		subjects: ['Mathematics', 'Generative Art', 'Computer Science'],
		poster: '/images/visualizations/fractal-trip/poster.png',
		posterAlt:
			'Copper, cream and turquoise three-dimensional Mandelbulb ridges and cavities in the Fractal Trip explorer',
		href: '/blog/visualizations/fractal-trip',
		status: 'published'
	},
	'why-soap-bubbles-change-colour': {
		id: 'why-soap-bubbles-change-colour',
		title: 'Why Soap Bubbles Change Colour',
		description:
			'Change a soap bubble’s wall thickness, then look around its flowing surface. Explore the colours made by a thin film of liquid.',
		subjects: ['Physics', 'Generative Art'],
		poster: '/images/visualizations/soap-film/poster.png',
		posterAlt:
			'A round soap bubble with bright flowing bands of reflected colour against a black background',
		href: '/blog/visualizations/why-soap-bubbles-change-colour',
		status: 'published'
	},
	'patient-x-depression-bipolar': {
		id: 'patient-x-depression-bipolar',
		title: 'Depression, bipolar disorder, and what the scores leave out',
		description:
			'Follow one fictional person through three questionnaires. See what changed, inspect the answers and understand what the scores cannot tell you.',
		subjects: ['Mental Health', 'Data Visualization'],
		poster: '/images/visualizations/patient-x/social.png',
		posterAlt:
			'Three separate questionnaire score timelines for a fictional person over twelve weeks, with depression, elevated mood and activity, and well-being shown independently.',
		href: '/blog/visualizations/patient-x-depression-bipolar',
		status: 'published'
	},
	'mindmap-studio': {
		id: 'mindmap-studio',
		title: 'Mindmap Studio: Read Deeply, See the Connections',
		description:
			'Turn articles, transcripts and PDF excerpts into editable mind maps and knowledge graphs, with evidence to follow and ideas to refine.',
		subjects: ['Learning', 'Data Visualization', 'Computer Science'],
		poster: '/images/visualizations/mindmap-studio/social.png',
		posterAlt:
			'Mindmap Studio with a central inquiry branching into six coloured themes and source-linked ideas on warm paper',
		href: '/blog/visualizations/mindmap-studio',
		status: 'published'
	},
	'post-to-uml': {
		id: 'post-to-uml',
		title: 'Post to UML: Draw in UML from Any Text or Article',
		description:
			'Paste an article or load a blog post, generate editable PlantUML code across all 14 concrete UML 2.5 diagram types, and export rendered figures with captions.',
		subjects: ['Computer Science', 'Design', 'Data Visualization'],
		poster: '/images/visualizations/post-to-uml/social.png',
		posterAlt:
			'Post to UML studio showing a five-stage pipeline from article prose to editable PlantUML source, deterministic SVG diagrams across 14 UML types, and blog embeds.',
		href: '/blog/visualizations/post-to-uml',
		status: 'published'
	},
	'knowledge-gap-atlas': {
		id: 'knowledge-gap-atlas',
		title: 'Knowledge Gap Atlas',
		description:
			'Turn essays and research notes into topic islands. Follow the source evidence, compare coverage and collect questions worth investigating, entirely in your browser.',
		subjects: ['Learning', 'Data Visualization', 'Computer Science'],
		poster: '/images/visualizations/knowledge-gap-atlas/social.png',
		posterAlt:
			'Knowledge Gap Atlas showing eight coloured topic islands, 59 concepts and full-input indexing statistics for a city-heat research example',
		href: '/blog/visualizations/knowledge-gap-atlas',
		status: 'published'
	},
	'strange-matter': {
		id: 'strange-matter',
		title: 'Strange Matter: Make Something Impossible',
		description:
			'Make iridescent sculptures, alien blooms and luminous worlds with a few simple controls. Discover, rotate and export your own generative artwork.',
		subjects: ['Generative Art', 'Computer Science', 'Design'],
		poster: '/images/visualizations/strange-matter/poster.png',
		posterAlt:
			'An iridescent folded sculpture suspended in the dark Strange Matter generative art studio',
		href: '/blog/visualizations/strange-matter',
		status: 'published'
	},
	'living-systems': {
		id: 'living-systems',
		title: 'Living Systems: Small Rules, Unexpected Worlds',
		description:
			'Paint a cellular world, follow Langton’s ant, release a drop of dye and discover the statistics behind a wandering crowd.',
		subjects: ['Mathematics', 'Computer Science', 'Scientific Computing', 'Generative Art'],
		poster: '/images/visualizations/living-systems/social.png',
		posterAlt:
			'A scientific instrument showing a cellular simulation beside transport controls and measured population statistics',
		href: '/blog/visualizations/living-systems',
		status: 'published'
	},
	'anatomy-of-an-essay': {
		id: 'anatomy-of-an-essay',
		title: 'The Anatomy of an Essay',
		description:
			'Read an essay as a living body: paragraph organs, sentence ribs, repeated-word neural knots and long-sentence coils.',
		subjects: ['Literature', 'Data Visualization'],
		poster: '/images/visualizations/anatomy-of-an-essay/social.png',
		posterAlt:
			'A literary organism with shaded paragraph chambers, articulated sentence ribs, branching vessels and winding long-sentence coils',
		href: '/blog/visualizations/anatomy-of-an-essay',
		status: 'published'
	},
	'through-a-different-glass': {
		id: 'through-a-different-glass',
		title: 'Through a Different Glass: The Lens and Mirror Lab',
		description:
			'Compare an original image with adjustable lens and mirror distortions. Explore five illustrated samples or process a bounded personal image entirely in your browser.',
		subjects: ['Physics', 'Computer Science', 'Generative Art'],
		poster: '/images/visualizations/through-a-different-glass/poster.png',
		posterAlt:
			'The optical workbench comparing an original calibration grid with adjustable barrel distortion.',
		href: '/blog/visualizations/through-a-different-glass',
		status: 'published'
	},
	'between-a-click-and-a-page': {
		id: 'between-a-click-and-a-page',
		title: 'Between a Click and a Page',
		description:
			'Follow one HTTPS request through DNS, TCP, TLS and a web server. Lose a piece, reuse a connection and see where the waiting goes.',
		subjects: ['Computer Science'],
		poster: '/images/visualizations/between-a-click-and-a-page/social.png',
		posterAlt:
			'A fitted isometric request bench with an address index, connection couplings, transport tracks, receiving trays and a server rack',
		href: '/blog/visualizations/between-a-click-and-a-page',
		status: 'published'
	},
	'prompt-atlas': {
		id: 'prompt-atlas',
		title: 'Prompt Atlas: See the Structure Inside Your Prompt',
		description:
			'Count characters, inspect evidence and uncertainty, and explore your prompt as a mind map, workflow or supported data model in your browser.',
		subjects: ['Computer Science', 'Design', 'Learning'],
		poster: '/images/visualizations/prompt-atlas/social.png',
		posterAlt:
			'Prompt Atlas with a prompt editor, a character count and a branching mind map of the prompt’s task, subject and constraints',
		href: '/blog/visualizations/prompt-atlas',
		status: 'published'
	},
	'a-place-for-every-idea': {
		id: 'a-place-for-every-idea',
		title: 'A Place for Every Idea: Build Your Own Memory Palace',
		description:
			'Turn words or a paragraph into editable scenes along a Calcutta house route, then practise recalling the material before revealing it.',
		subjects: ['Psychology', 'Learning'],
		poster: '/images/visualizations/memory-palace/social.png',
		posterAlt:
			'An isometric Calcutta house with twelve numbered landmarks for a memory palace route',
		href: '/blog/visualizations/a-place-for-every-idea',
		status: 'published'
	},
	'build-one-build-a-thousand': {
		id: 'build-one-build-a-thousand',
		title: 'Build One. Now Build a Thousand.',
		description:
			'Make a wooden phone stand, grow the order and discover the work behind a repeatable promise in a declared teaching model.',
		subjects: ['Design', 'Entrepreneurship'],
		poster: '/images/visualizations/build-one-build-a-thousand/social.png',
		posterAlt:
			'A dimensional wooden phone-stand workshop with cutting, assembly and packing areas, captured from the illustrative model',
		href: '/blog/visualizations/build-one-build-a-thousand',
		status: 'published'
	},
	'the-six-week-shadow': {
		id: 'the-six-week-shadow',
		title: 'The Six-Week Shadow of a Ten-Minute Idea',
		description:
			'Move a fictional lamp button and follow the work, waiting and parallel preparation before a revised batch can leave.',
		subjects: ['Design', 'Entrepreneurship'],
		poster: '/images/visualizations/the-six-week-shadow/social.png',
		posterAlt:
			'A desk lamp and foldout workshop with a ruler showing the modelled work and waiting caused by moving its button',
		href: '/blog/visualizations/the-six-week-shadow',
		status: 'published'
	},
	'the-museum-of-almost': {
		id: 'the-museum-of-almost',
		title: 'The Museum of Almost',
		description:
			'Open four fictional specimen drawers and separate what happened, what might explain it and what can be supported afterwards.',
		subjects: ['Design', 'Entrepreneurship'],
		poster: '/images/visualizations/the-museum-of-almost/social.png',
		posterAlt:
			'A four-drawer specimen cabinet labelled as a demonstration collection of fictional projects and evidence',
		href: '/blog/visualizations/the-museum-of-almost',
		status: 'published'
	},
	'the-patient-between-the-systems': {
		id: 'the-patient-between-the-systems',
		title: 'The Patient Between the Systems',
		description:
			'Follow one fictional patient through OpenHIE identity, terminology, permissions and a shared clinical record, including the points where an honest exchange must stop.',
		subjects: ['Healthcare', 'Computer Science'],
		poster: '/images/visualizations/openhie/openhie-social.png',
		posterAlt:
			'A dimensional exchange instrument with an identity indexing drum, terminology reference wheel, routing turntable and shared-record archive',
		href: '/blog/visualizations/the-patient-between-the-systems',
		status: 'published'
	},
	'the-shape-of-waiting': {
		id: 'the-shape-of-waiting',
		title: 'The Shape of Waiting: An Interactive Queue-Distribution Laboratory',
		description:
			'Change staffing and queue rules, follow the oldest ticket, and compare the same synthetic day through a replayable waiting receipt.',
		subjects: ['Statistics', 'Mathematics', 'Scientific Computing'],
		poster: '/images/visualizations/shape-of-waiting/shape-of-waiting-social.png',
		posterAlt:
			'A warm-paper queue laboratory with a curling line of teal, amber and red waiting tickets beside mean, median and tail-wait readouts',
		href: '/blog/visualizations/the-shape-of-waiting',
		status: 'published'
	},
	'the-music-of-missing-data': {
		id: 'the-music-of-missing-data',
		title: 'The Music of Missing Data: A Missingness-Pattern Explorer',
		description:
			'Change how measurements disappear, compare estimates and clearly marked imputations, and download a reproducible missingness fingerprint.',
		subjects: ['Statistics', 'Scientific Computing', 'Generative Art'],
		poster: '/images/visualizations/missing-data/missing-data-social.png',
		posterAlt:
			'A dropout-over-time fingerprint with a stepped dark frontier across a teal and coral participant-by-visit matrix, labelled 40 per cent missing and seed 1847',
		href: '/blog/visualizations/the-music-of-missing-data',
		status: 'published'
	},
	'the-piano-that-forgives': {
		id: 'the-piano-that-forgives',
		title: 'The Piano That Forgives: Painting Jazz with Probability',
		description:
			'Play an impressionist piano that guides each press towards a nearby jazz possibility, and see the exact probabilities behind every note.',
		subjects: ['Generative Art', 'Mathematics', 'Statistics'],
		poster: '/images/visualizations/probabilistic-piano/piano-social.jpg',
		posterAlt:
			'Painted ivory and violet piano keys floating over a moonlit pond, with nearby notes and their probabilities',
		href: '/blog/visualizations/the-piano-that-forgives',
		status: 'published'
	},
	'the-scale-elevator-from-ion-to-city': {
		id: 'the-scale-elevator-from-ion-to-city',
		title: 'The Scale Elevator — From Ion to City',
		description:
			'Follow oxygen through eleven scales, from a haem iron binding site to a fictional city supply network, and discover why a quantity needs a context.',
		subjects: ['Biology', 'Chemistry', 'Healthcare', 'Scientific Computing'],
		poster: '/images/visualizations/scale-elevator/scale-elevator-social.jpg',
		posterAlt:
			'Eleven illustrated views connect an iron binding site, haemoglobin, a membrane, a cell, tissue, a heart, a person, a bed, a ward, a hospital and a fictional city',
		href: '/blog/visualizations/the-scale-elevator-from-ion-to-city',
		status: 'published'
	},
	'hello-fragment': {
		...helloFragmentMetadata,
		href: '/blog/visualizations/hello-fragment-your-first-shader-from-scratch',
		status: 'published'
	},
	'ray-marching-cathedral': {
		...rayMarchingMetadata,
		href: '/blog/visualizations/ray-marching-fragment-shader-from-scratch',
		status: 'published'
	},
	'reaction-diffusion-atlas': {
		id: 'reaction-diffusion-atlas',
		title: 'The Chemistry That Draws Without a Hand: A Reaction–Diffusion Atlas',
		description:
			'Paint two virtual chemicals, cross the Gray–Scott feed–kill plane, inspect every PDE term, and test whether a pattern deserves belief.',
		subjects: ['Chemistry', 'Mathematics', 'Scientific Computing'],
		poster: '/images/reaction-diffusion-atlas.png',
		posterAlt:
			'A simulated Gray–Scott reaction–diffusion field in which pale spots divide and merge into branching labyrinths beside a small feed–kill parameter map',
		href: '/blog/visualizations/reaction-diffusion-atlas',
		status: 'published'
	},
	'belousov-zhabotinsky-laboratory': {
		id: 'belousov-zhabotinsky-laboratory',
		title: 'The Clock That Escaped Into Space: A Belousov–Zhabotinsky Laboratory',
		description:
			'An interactive WebGL laboratory for chemical clocks, target waves, spiral cores, and the crucial difference between BZ waves and Turing patterns.',
		subjects: ['Chemistry', 'Mathematics', 'Scientific Computing'],
		poster: '/images/visualizations/belousov-zhabotinsky/v2/bz-v2-visualization-card.png',
		posterAlt:
			'A luminous red and violet solver-generated Oregonator spiral curling through a circular dish beside the words Chemical waves with receipts',
		href: '/blog/visualizations/belousov-zhabotinsky-laboratory',
		status: 'published'
	},
	'prior-authorization-machine': {
		id: 'prior-authorization-machine',
		title:
			'The Prior Authorization Machine: a patient, an MRI, and the invisible decisions between them',
		description:
			'Follow one synthetic MRI request through portal, fax, CRD, DTR, PAS, three clocks, and four consequential failure paths.',
		subjects: ['Healthcare', 'Computer Science'],
		poster: '/images/visualizations/prior-authorization-machine.png',
		posterAlt:
			'A split prior-authorization journey for Maya Sen, comparing portal and fax work with a FHIR-enabled route across twelve milestones and three clocks',
		href: '/blog/visualizations/the-prior-authorization-machine',
		status: 'published'
	},
	'human-ai-icu-prediction-laboratory': {
		id: 'human-ai-icu-prediction-laboratory',
		title: 'Human + AI ICU Prediction Laboratory',
		description:
			'A wholly synthetic forecast laboratory showing when clinician–model probability ensembles improve—and when shared error or population shift defeats the average.',
		subjects: ['Healthcare', 'Statistics', 'Machine Learning'],
		poster:
			'/images/visualizations/human-ai-icu-prediction-laboratory/human-ai-icu-prediction-laboratory.webp',
		posterAlt:
			'Graphic labelled Synthetic educational simulation, with a blue circle-marked probability stream and amber square-marked stream entering a weighted mixer, a violet diamond-marked ensemble leaving it, and a small reliability diagonal',
		href: '/blog/visualizations/human-ai-icu-prediction-laboratory',
		status: 'published'
	},
	'the-profile-that-knows-almost-nothing-about-you': {
		id: 'the-profile-that-knows-almost-nothing-about-you',
		title: 'The Profile That Knows Almost Nothing About You',
		description:
			'Expose how broad claims, many guesses, direct echoes, and feedback can manufacture the feeling of personal insight.',
		subjects: ['Statistics'],
		poster:
			'/images/visualizations/barnum-lab/the-profile-that-knows-almost-nothing-about-you.webp',
		posterAlt:
			'An editorial profile card separating into labelled sentence fragments above a backstage assumption ledger',
		href: '/blog/visualizations/the-profile-that-knows-almost-nothing-about-you',
		status: 'published'
	},
	'the-strange-attractor-orchestra': {
		id: 'the-strange-attractor-orchestra',
		title: 'The Strange Attractor Orchestra: When Chaos Learns to Sing',
		description:
			'Strange attractors become audiovisual instruments as deterministic chaos passes through coherent noise and emerges as music in the browser.',
		subjects: ['Mathematics', 'Scientific Computing', 'Generative Art'],
		poster:
			'/images/visualizations/strange-attractor-orchestra/the-strange-attractor-orchestra.png',
		posterAlt:
			'A copper and mineral-cyan Langford attractor braided through a restrained curl-noise field on charcoal, with its faint canonical orbit still visible',
		href: '/blog/visualizations/the-strange-attractor-orchestra',
		status: 'published'
	},
	'the-living-aperture': {
		id: 'the-living-aperture',
		title: 'The Living Aperture: A Gastropod Shell Laboratory',
		description:
			'Grow deterministic shells aperture by aperture, sculpt logarithmic coiling and finite ornament, and inspect the boundary between geometry, kinematics, and reduced mechanics.',
		subjects: ['Biology', 'Mathematics', 'Scientific Computing', 'Generative Art'],
		poster: '/images/visualizations/gastropod-shell-lab/the-living-aperture.png',
		posterAlt:
			'The Living Aperture laboratory showing a cream-coloured variced shell between specimen drawers, a Three.js viewport, and mathematical sculpting controls',
		href: '/blog/visualizations/the-living-aperture',
		status: 'published'
	},
	'fertilization-calcium-clock': {
		id: 'fertilization-calcium-clock',
		title: 'Before You Had a Heartbeat, You Were a Rhythm',
		description:
			'Compare literature-based calcium waves and pulse trains across fertilization studies, with every measurement tied to its evidence and limits.',
		subjects: ['Biology', 'Scientific Computing'],
		poster: '/images/visualizations/fertilization-calcium-clock/fertilization-calcium-clock.svg',
		posterAlt:
			'A schematic calcium wave crossing an egg beside a luminous time-series trace with one large first rise and smaller repeated pulses',
		href: '/blog/visualizations/fertilization-calcium-clock',
		status: 'published'
	},
	'static-equilibrium-illusion': {
		id: 'static-equilibrium-illusion',
		title: 'The Static-Equilibrium Illusion: Life Refuses to Hold Still',
		description:
			'Open a time microscope, perturb delayed feedback, and test an ecological intervention while measurements, models, and disputed inferences remain visibly distinct.',
		subjects: ['Biology', 'Healthcare', 'Mathematics', 'Scientific Computing'],
		poster: '/images/visualizations/static-equilibrium-illusion/static-equilibrium-illusion.svg',
		posterAlt:
			'Editorial diagram in which a perturbed line returns, rings, and opens into a closed orbit beside the title The Static-Equilibrium Illusion',
		href: '/blog/visualizations/static-equilibrium-illusion',
		status: 'published'
	},
	'the-matrix-is-random': {
		id: 'the-matrix-is-random',
		title: 'The Matrix Is Random. Why Does It Have a Shape?',
		description:
			'Generate one seeded matrix, inspect its entries, spectrum and singular values, then watch circles, semicircles, ridges and signals emerge across an ensemble.',
		subjects: ['Mathematics', 'Statistics', 'Scientific Computing'],
		poster: '/images/visualizations/random-matrix-shape/the-matrix-is-random.png',
		posterAlt:
			'An interactive random-matrix instrument showing a blue-and-amber matrix heatmap, a circular cloud of complex eigenvalues and a descending singular-value profile',
		href: '/blog/visualizations/the-matrix-is-random-why-does-it-have-a-shape',
		status: 'published'
	},
	'the-meaning-connection-map': {
		id: 'the-meaning-connection-map',
		title: 'The Meaning & Connection Map: A Visual Encyclopedia of Ideas',
		description:
			'Explore a deeply interconnected map of 50+ ideas — probability, feedback loops, LLMs, Bayesian inference — with plain-English explanations and concrete examples.',
		subjects: ['Epistemology', 'Computer Science', 'Data Science', 'Systems Thinking'],
		poster: '/images/meaning-connection-map.png',
		posterAlt:
			'A dense, readable concept map showing 50+ ideas connected by 100+ labelled relationships against a dark background',
		href: '/blog/visualizations/the-meaning-connection-map',
		status: 'published'
	},
	'how-spots-and-stripes-form': {
		id: 'how-spots-and-stripes-form',
		title: 'How spots and stripes form',
		description:
			'Grow spots and stripes from tiny random disturbances, then repeat the exact experiment with equal signal spreading rates to see why patterns vanish.',
		subjects: ['Biology', 'Mathematics', 'Scientific Computing'],
		poster: '/images/visualizations/how-spots-and-stripes-form/social.png',
		posterAlt:
			'Computed reaction-diffusion panels comparing isolated spots, labyrinthine stripes, inverse spots, and a uniform equal-spreading control.',
		href: '/blog/visualizations/how-spots-and-stripes-form',
		status: 'published'
	},
	'a-skin-that-paints-itself': {
		id: 'a-skin-that-paints-itself',
		title: 'A Skin That Paints Itself',
		description:
			'Change the width of a patch and compare the pattern that forms inside it with a finished pattern squeezed to fit the same shape.',
		subjects: ['Biology', 'Mathematics', 'Scientific Computing'],
		poster: '/images/visualizations/a-skin-that-paints-itself/social.png',
		posterAlt:
			'Two computed ivory and charcoal patterns in matching narrow strips, one formed inside the strip and one fitted from a broad patch.',
		href: '/blog/visualizations/a-skin-that-paints-itself',
		status: 'published'
	},
	'how-fingerprints-form': {
		id: 'how-fingerprints-form',
		title: 'How fingerprints form',
		description:
			'Grow a synthetic fingerprint and see how ridge spacing, the places where ridges begin, and their timing change the result.',
		subjects: ['Biology', 'Mathematics', 'Scientific Computing'],
		poster: '/images/visualizations/how-fingerprints-form/social.png',
		posterAlt: 'A synthetic loop print with dark curving ridges on a warm pale field.',
		href: '/blog/visualizations/how-fingerprints-form',
		status: 'published'
	},
	'ink-that-follows-a-scent': {
		id: 'ink-that-follows-a-scent',
		title: 'Ink That Follows a Scent',
		description:
			'Paint an invisible chemical landscape and watch thousands of wandering particles reveal it through accumulated trails and a paired sensing comparison.',
		subjects: ['Biology', 'Mathematics', 'Scientific Computing', 'Generative Art'],
		poster: '/images/visualizations/ink-that-follows-a-scent/social.png',
		posterAlt:
			'Computed chemotaxis comparison showing dense warm ink trails gathered around a chemical source when sensing is on beside uniform wandering trails when sensing is off.',
		href: '/blog/visualizations/ink-that-follows-a-scent',
		status: 'published'
	},
	'the-epidemic-mosaic': {
		id: 'the-epidemic-mosaic',
		title: 'The Epidemic Mosaic',
		description:
			'Explore how a single contact bridge between two communities and the placement of a fixed vaccine budget alter stochastic epidemic spread across a 36-region Voronoi city.',
		subjects: ['Biology', 'Healthcare', 'Mathematics', 'Statistics', 'Scientific Computing'],
		poster: '/images/visualizations/the-epidemic-mosaic/social.png',
		posterAlt:
			'Side-by-side Voronoi mosaic comparing epidemic spread with and without a single bridge connecting two 18-region communities.',
		href: '/blog/visualizations/the-epidemic-mosaic',
		status: 'published'
	},
	'the-predator-prey-loom': {
		id: 'the-predator-prey-loom',
		title: 'The Predator–Prey Loom',
		description:
			'Explore why predator numbers peak after prey numbers and how increasing the food available to prey can turn steady coexistence into larger population swings.',
		subjects: ['Biology', 'Mathematics', 'Scientific Computing', 'Data Visualization'],
		poster: '/images/visualizations/the-predator-prey-loom/social.png',
		posterAlt:
			'Dark graphite Predator–Prey Loom instrument comparing phase portrait trajectories at K = 1.5, K = 3.0, and K = 4.0 alongside aligned mint-green prey and warm-amber predator time histories.',
		href: '/blog/visualizations/the-predator-prey-loom',
		status: 'published'
	},
	'why-two-aqi-apps-show-different-numbers': {
		id: 'why-two-aqi-apps-show-different-numbers',
		title: 'Why two AQI apps show different numbers',
		description:
			'Compare Indian CPCB and US EPA PM2.5 bands, 24-hour vs hourly averaging, dominant-pollutant rules, and the 500 endpoint on identical measurements.',
		subjects: ['Healthcare', 'Statistics', 'Scientific Computing'],
		poster: '/images/visualizations/why-two-aqi-apps-show-different-numbers/social.png',
		posterAlt:
			'Side-by-side comparison of the same 60 micrograms per cubic metre 24-hour PM2.5 concentration producing PM2.5 score 100 (Satisfactory) on India CPCB and 154 (Unhealthy) on Current US EPA.',
		href: '/blog/visualizations/why-two-aqi-apps-show-different-numbers',
		status: 'published'
	},
	'bengali-life-through-impressionist-brushstrokes-essay': {
		id: 'bengali-life-through-impressionist-brushstrokes-essay',
		title: 'Bengali Life Through Impressionist Brushstrokes',
		description:
			'Paint a Calcutta lane or a Bengal landscape, then change the brushwork and light while the scene stays fixed.',
		subjects: ['Design', 'Generative Art', 'Computer Science'],
		poster: '/images/visualizations/bengali-impressionism/street-fine.webp',
		posterAlt:
			'A pedestrian carrying a shopping bag past a produce stall in a painted Calcutta lane',
		href: '/blog/visualizations/bengali-life-through-impressionist-brushstrokes-essay',
		status: 'published'
	},
	'piet-mondrian-a-pioneer-of-abstract-art': {
		id: 'piet-mondrian-a-pioneer-of-abstract-art',
		title: 'Piet Mondrian: A Pioneer of Abstract Art',
		description:
			'Explore how Piet Mondrian shaped geometric abstraction by adjusting proportions, primary color balance, line weight, and oil brushwork in the browser.',
		subjects: ['Generative Art', 'Design', 'Algorithms', 'Computer Science'],
		poster: '/images/visualizations/mondrian-studio/social.png',
		posterAlt:
			'A procedurally painted composition of fourteen warm-white, red, yellow, and blue rectangles separated by near-black horizontal and vertical boundaries with directional oil brushwork.',
		href: '/blog/visualizations/piet-mondrian-a-pioneer-of-abstract-art',
		status: 'published'
	},
	'pointillism-san-antonio-and-texas-in-dots-of-color': {
		id: 'pointillism-san-antonio-and-texas-in-dots-of-color',
		title: 'Pointillism: San Antonio and Texas in Dots of Color',
		description:
			'Generate everyday San Antonio and Texas Hill Country scenes painted from thousands of individual oil-paint dabs, inspect separate marks up close, and save a clean PNG.',
		subjects: ['Generative Art', 'Design', 'Algorithms', 'Computer Science'],
		poster: '/images/visualizations/pointillism-studio/social.png',
		posterAlt:
			'An interpreted San Antonio river path scene painted from thousands of small colored oil dabs showing walkers beside a shaded limestone path, an arched stone bridge, mature bald cypress and live oak trees, and reflected river water.',
		href: '/blog/visualizations/pointillism-san-antonio-and-texas-in-dots-of-color',
		status: 'published'
	},
	'abstract-expressionist-drip-painting-corruption-in-india': {
		id: 'abstract-expressionist-drip-painting-corruption-in-india',
		title:
			'Abstract Expressionist Drip Painting: Corruption in India — Gesture, Chance, and Control',
		description:
			'Explore four non-figurative drip-painting studies on unprimed cotton-duck cloth by varying passes, paint flow, sweep width, and paint layers without rerolling paths.',
		subjects: ['Generative Art', 'Design', 'Algorithms', 'Computer Science'],
		poster: '/images/visualizations/drip-painting-studio/social.png',
		posterAlt:
			'A non-figurative Abstract Expressionist drip painting on warm unbleached cotton-duck cloth showing sweeping ribbons, matte slow-turn pools, and spatter droplets in carbon-stamp black, file-tape red, ledger ochre, and lime-whitewash.',
		href: '/blog/visualizations/abstract-expressionist-drip-painting-corruption-in-india',
		status: 'published'
	},
	'exploded-human-skull': {
		id: 'exploded-human-skull',
		title: 'Exploded Human Skull Museum',
		description:
			'Interactive 3D Beauchene osteology exhibit of the 22 human cranial and facial bones, associated hyoid, and 28 permanent teeth with directional explosion, sutural relief, and anatomical inspection.',
		subjects: ['Biology', 'Healthcare', 'Scientific Computing', 'Design'],
		poster: '/images/visualizations/exploded-human-skull/social.png',
		posterAlt:
			'Interactive 3D exploded human skull osteology exhibit showing separate ivory cranial and facial bones suspended against a dark museum background.',
		href: '/blog/visualizations/exploded-human-skull',
		status: 'published'
	},
	'the-little-city-of-wonders': {
		id: 'the-little-city-of-wonders',
		title: 'The Little City of Wonders',
		description:
			'Wander a handcrafted 3D stop-motion miniature city of crooked townhouses, cliffside lighthouses, giant teapot homes, lantern crags, colorful corner shops, and floating sky-bridges.',
		subjects: ['Generative Art', 'Design', 'Computer Science'],
		poster: '/images/visualizations/the-little-city-of-wonders/social.png',
		posterAlt:
			'Aerial twilight view of The Little City of Wonders handcrafted 3D diorama showing weathered townhouses, a coastal lighthouse, giant blue teapot homes, glowing lantern spires, colorful corner shops, and floating sky-bridges.',
		href: '/blog/visualizations/the-little-city-of-wonders',
		status: 'published'
	},
	'four-fundamental-subspaces-3d': {
		id: 'four-fundamental-subspaces-3d',
		title: 'The Four Fundamental Subspaces in 3D: An Interactive Geometry Laboratory',
		description:
			'Rotate, slice, and morph the column space, nullspace, row space, and left nullspace in 3D across twelve canonical matrices with live SVD and RREF.',
		subjects: ['Mathematics', 'Scientific Computing', 'Data Visualization'],
		poster: '/images/visualizations/four-fundamental-subspaces-3d/social.png',
		posterAlt:
			'Linked 3D Domain and Codomain viewports showing a teal tilted Row Space plane perpendicular to an amber Nullspace line, bridged to a differently tilted cobalt Column Space plane and rose Left Nullspace line with least-squares projection.',
		href: '/blog/visualizations/four-fundamental-subspaces-3d',
		status: 'published'
	},
	'the-room-that-remembers-every-clap': {
		id: 'the-room-that-remembers-every-clap',
		title: 'The Room That Remembers Every Clap',
		description:
			'Sketch walls, absorbers, and acoustic lenses in a live 2D wave chamber, watch Chladni sand gather at nodes, and hear any sound inside the room you built.',
		subjects: ['Physics', 'Design', 'Scientific Computing', 'Generative Art'],
		poster: '/images/visualizations/acoustic-wavefield/social.png',
		posterAlt:
			'A dark slate 2D acoustic wavefield chamber showing copper and cyan circular pressure fringes focusing inside an elliptical stone gallery with settled bone-ivory Chladni sand along nodal curves and a Room Impulse Response oscillogram below.',
		href: '/blog/visualizations/the-room-that-remembers-every-clap',
		status: 'published'
	},
	'color-field-painting-color-edges-and-space': {
		id: 'color-field-painting-color-edges-and-space',
		title: 'Color Field Painting — Color, Edges, and Space',
		description:
			'Layer broad fields of pigment over woven cotton-duck canvas, soften boundaries from crisp edges to atmospheric halos, and adjust glaze transparency.',
		subjects: ['Generative Art', 'Design', 'Algorithms', 'Computer Science'],
		poster: '/images/visualizations/color-field-studio/social.png',
		posterAlt:
			'A non-figurative Color Field painting on warm unbleached cotton-duck canvas showing softly feathered horizontal areas of charcoal umber, Venetian maroon, and pale gold haze layered with translucent glazes.',
		href: '/blog/visualizations/color-field-painting-color-edges-and-space',
		status: 'published'
	},
	'the-vortex-street-chamber': {
		id: 'the-vortex-street-chamber',
		title: 'The Vortex Street Chamber',
		description:
			'Explore why a smooth stream breaks into alternating Kármán vortices behind a stone, and what breaks when you switch off incompressibility.',
		subjects: ['Physics', 'Mathematics', 'Scientific Computing'],
		poster: '/images/visualizations/the-vortex-street-chamber/social.png',
		posterAlt:
			'Computed Vortex Street Chamber instrument comparing a periodic Re = 180 Kármán vortex street in cyan and amber dye streaks alongside a pressure-projection-off run with tracer pile-up at the cylinder nose and a live wake-probe oscillogram.',
		href: '/blog/visualizations/the-vortex-street-chamber',
		status: 'published'
	},
	'the-golden-angle-chamber': {
		id: 'the-golden-angle-chamber',
		title: 'The Golden Angle Chamber: Why Sunflowers Count in Fibonacci',
		description:
			'Sweep the divergence angle around 137.508° to watch bounded Voronoi seed packing lock into Fibonacci spirals or collapse into rational spoke gaps.',
		subjects: ['Biology', 'Mathematics', 'Scientific Computing', 'Generative Art'],
		poster: '/images/visualizations/the-golden-angle-chamber/social.png',
		posterAlt:
			'Golden Angle Chamber visualization of 377 Vogel phyllotaxis primordia at 137.508 degrees showing uniform bounded Voronoi territories and interlocking amber and teal Fibonacci contact spirals.',
		href: '/blog/visualizations/the-golden-angle-chamber',
		status: 'published'
	}
} satisfies Record<string, VisualizationSummary>;

export type RegisteredVisualizationId = keyof typeof visualizationSummaries;

export function isVisualizationId(id: string): id is VisualizationId {
	return id in visualizationLoaders;
}

export function isRegisteredVisualizationId(id: string): id is RegisteredVisualizationId {
	return id in visualizationSummaries;
}

export function isDedicatedShaderId(id: string): id is DedicatedShaderId {
	return id in dedicatedShaderLoaders;
}

export async function loadVisualization(id: string) {
	if (!isVisualizationId(id)) throw new Error(`Unknown visualization: ${id}`);
	return visualizationLoaders[id]();
}

export async function loadDedicatedShader(id: string) {
	if (!isDedicatedShaderId(id)) throw new Error(`Unknown dedicated shader: ${id}`);
	return dedicatedShaderLoaders[id]();
}

export function visualizationSummary(id: string) {
	return isRegisteredVisualizationId(id) ? visualizationSummaries[id] : null;
}
