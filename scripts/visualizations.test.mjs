import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = process.cwd();
const read = (...segments) =>
	fs.readFileSync(path.join(root, ...segments), 'utf8').replace(/\r\n/g, '\n');

test('the visualization registry keeps experiment and p5 code behind dynamic imports', () => {
	const registry = read('src', 'lib', 'visualizations', 'registry.ts');
	const shell = read('src', 'lib', 'components', 'visualizations', 'VisualizationShell.svelte');
	const p5Sketch = read('src', 'lib', 'components', 'visualizations', 'P5Sketch.svelte');

	assert.match(registry, /import\('\.\/experiments\/hello-fragment'\)/);
	assert.doesNotMatch(shell, /from ['"]p5['"]/);
	assert.match(p5Sketch, /await import\('p5'\)/);
});

test('the visualization registry can publish a laboratory summary without forcing it into the shader shell', () => {
	const types = read('src', 'lib', 'visualizations', 'types.ts');
	const registry = read('src', 'lib', 'visualizations', 'registry.ts');

	assert.match(types, /export type VisualizationSummary/);
	assert.match(types, /export type VisualizationDefinition = VisualizationSummary &/);
	assert.match(registry, /'reaction-diffusion-atlas':\s*\{/);
	assert.match(registry, /href: '\/blog\/visualizations\/reaction-diffusion-atlas'/);
	assert.match(registry, /status: 'published'/);
	assert.match(registry, /isRegisteredVisualizationId/);
	assert.doesNotMatch(registry, /import\('\.\/reaction-diffusion/);
});

test('the reaction-diffusion atlas is a substantial published exhibit rather than an upcoming card', () => {
	const post = read('src', 'lib', 'posts', 'reaction-diffusion-atlas.md');
	const landing = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'VisualizationsLanding.svelte'
	);

	assert.match(
		post,
		/title: "The Chemistry That Draws Without a Hand: A Reaction–Diffusion Atlas"/
	);
	assert.match(post, /date: "2026-08-07"/);
	assert.match(post, /dateModified: "2026-08-07"/);
	assert.match(post, /category: "Visualizations"/);
	assert.match(post, /published: true/);
	assert.match(post, /interactiveFirst: true/);
	assert.match(post, /thumbnail: "\/images\/reaction-diffusion-atlas\.png"/);
	assert.match(post, /<TTS \/>/);

	for (const component of [
		'GuidedReactionDiffusion',
		'ReactionDiffusionExhibit',
		'MorphospaceAtlas',
		'StabilityInspector',
		'ReactionMicroscope',
		'SpatialSpectrum',
		'NumericalHonesty'
	]) {
		assert.match(
			post,
			new RegExp(
				`import ${component} from '\\$lib/components/visualizations/reaction-diffusion/${component}\\.svelte'`
			)
		);
		assert.match(post, new RegExp(`<${component} \\/>`));
	}

	for (const doi of [
		'10.1098/rstb.1952.0012',
		'10.1126/science.261.5118.189',
		'10.1038/369215a0',
		'10.1103/RevModPhys.65.851',
		'10.1126/science.1179047'
	]) {
		assert.ok(post.includes(doi), `missing source DOI ${doi}`);
	}

	for (const relatedSlug of [
		'brownian-motion-laboratory',
		'artificial-life-lab-evolve-a-digital-ecosystem-in-your-browser',
		'double-pendulum-chaos',
		'gradient-descent-landscapes'
	]) {
		assert.match(post, new RegExp(`/blog/visualizations/${relatedSlug}`));
	}

	assert.equal((post.match(/^\d+\. \*\*/gm) ?? []).length, 10);
	assert.match(post, /There is no gene regulation/);
	assert.match(post, /does not validate those equations against nature/);
	assert.match(
		landing,
		/'reaction-diffusion-atlas': visualizationSummaries\['reaction-diffusion-atlas'\]\.subjects/
	);
	assert.doesNotMatch(landing, /title: 'Reaction–diffusion patterns'/);
});

test('the Belousov–Zhabotinsky laboratory is a separate, reproducible production exhibit', () => {
	const post = read('src', 'lib', 'posts', 'belousov-zhabotinsky-laboratory.md');
	const registry = read('src', 'lib', 'visualizations', 'registry.ts');
	const landing = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'VisualizationsLanding.svelte'
	);
	const solver = read('src', 'lib', 'visualizations', 'bz', 'solver.ts');
	const presets = read('src', 'lib', 'visualizations', 'bz', 'presets.ts');
	const gpu = read('src', 'lib', 'visualizations', 'bz', 'gpu', 'simulation.ts');
	const legacyCalibration = JSON.parse(read('static', 'data', 'bz-preset-calibration.json'));

	assert.match(
		post,
		/title: "The Clock That Escaped Into Space: A Belousov–Zhabotinsky Laboratory"/
	);
	assert.match(post, /date: "2026-08-08"/);
	assert.match(post, /published: true/);
	assert.match(post, /interactiveFirst: true/);
	assert.match(
		post,
		/thumbnail: "\/images\/visualizations\/belousov-zhabotinsky\/v2\/bz-v2-visualization-card\.png"/
	);
	assert.equal((post.match(/^ {2}- question:/gm) ?? []).length, 12);
	for (const component of [
		'BZExperienceV2',
		'BZEquationLedger',
		'BZTuringInspector',
		'BZNumericalChecks',
		'BZSpiralDiagram',
		'BZPipelineDiagram'
	]) {
		assert.match(
			post,
			new RegExp(
				`import ${component} from '\\$lib/components/visualizations/bz/${component}\\.svelte'`
			)
		);
		assert.match(post, new RegExp(`<${component} \\/>`));
	}
	assert.doesNotMatch(post, /BZGuidedExperiments/);
	for (const doi of [
		'10.1021/ja00780a001',
		'10.1038/237390a0',
		'10.1063/1.1681288',
		'10.1063/1.440418',
		'10.1126/science.175.4022.634',
		'10.1098/rstb.1952.0012',
		'10.1073/pnas.1322005111'
	]) {
		assert.ok(post.includes(doi), `missing BZ source DOI ${doi}`);
	}
	assert.match(solver, /class BZCpuSolver/);
	assert.match(solver, /heunBZStepInto/);
	assert.match(solver, /activeTerms/);
	assert.match(presets, /'broken-front-spiral'/);
	assert.match(presets, /'collision-annihilation'/);
	assert.match(presets, /'diffusion-driven-spots'/);
	assert.match(presets, /id: 'zhabotinsky-dish',\s*title: 'One Finite Outward Front'/);
	assert.equal(
		legacyCalibration.calibrations.find(
			(calibration) => calibration.sourcePresetId === 'zhabotinsky-dish'
		)?.title,
		'One Finite Outward Front'
	);
	assert.match(gpu, /class BZGpuEngine/);
	assert.match(gpu, /oregonatorPredictorFragmentSource/);
	assert.match(gpu, /schnakenbergCorrectorFragmentSource/);
	assert.match(gpu, /EXT_color_buffer_float|createBZGpuContext/);
	assert.match(registry, /'belousov-zhabotinsky-laboratory':\s*\{/);
	assert.match(registry, /href: '\/blog\/visualizations\/belousov-zhabotinsky-laboratory'/);
	assert.match(
		registry,
		/poster: '\/images\/visualizations\/belousov-zhabotinsky\/v2\/bz-v2-visualization-card\.png'/
	);
	assert.match(
		registry,
		/posterAlt:\s*'A luminous red and violet solver-generated Oregonator spiral curling through a circular dish beside the words Chemical waves with receipts'/
	);
	assert.match(
		landing,
		/'belousov-zhabotinsky-laboratory':\s*visualizationSummaries\['belousov-zhabotinsky-laboratory'\]\.subjects/
	);
	// The existing Gray–Scott Atlas must remain independently published.
	assert.match(registry, /'reaction-diffusion-atlas':\s*\{/);
	assert.ok(fs.existsSync(path.join(root, 'src', 'lib', 'posts', 'reaction-diffusion-atlas.md')));
});

test('the first exhibit has real shaders, controls, presets, and a fallback poster', () => {
	const fragment = read(
		'src',
		'lib',
		'visualizations',
		'experiments',
		'hello-fragment',
		'fragment.glsl'
	);
	const metadata = read(
		'src',
		'lib',
		'visualizations',
		'experiments',
		'hello-fragment',
		'metadata.ts'
	);
	const poster = path.join(root, 'static', 'images', 'visualizations', 'hello-fragment-poster.jpg');

	for (const uniform of [
		'u_resolution',
		'u_mouse',
		'u_time',
		'u_speed',
		'u_scale',
		'u_rings',
		'u_warp',
		'u_glow',
		'u_palette',
		'u_cellular'
	]) {
		assert.match(fragment, new RegExp(`uniform[^;]+${uniform}`));
	}
	for (const preset of ['Calm Field', 'Electric Interference', 'Cellular Pulse']) {
		assert.match(metadata, new RegExp(preset));
	}
	assert.ok(fs.existsSync(poster));
	assert.ok(fs.statSync(poster).size < 750 * 1024);
});

test('the Markdown exhibit uses the normal publishing pipeline', () => {
	const post = read('src', 'lib', 'posts', 'hello-fragment-your-first-shader-from-scratch.md');

	assert.match(post, /category: "Visualizations"/);
	assert.match(post, /published: true/);
	assert.match(post, /<TTS \/>/);
	assert.match(post, /<Visualization[\s\S]*sketch="hello-fragment"/);
	assert.match(post, /<CodeWalkthrough sketch="hello-fragment"/);
});

test('the framework exposes a deterministic no-WebGL test path', () => {
	const webgl = read('src', 'lib', 'visualizations', 'webgl.ts');
	assert.match(webgl, /get\('webgl'\) === 'off'/);
});

test('the shader maths and teaching copy keep the corrected technical invariants', () => {
	const fragment = read(
		'src',
		'lib',
		'visualizations',
		'experiments',
		'hello-fragment',
		'fragment.glsl'
	);
	const stages = read('src', 'lib', 'visualizations', 'experiments', 'hello-fragment', 'stages.ts');
	const post = read('src', 'lib', 'posts', 'hello-fragment-your-first-shader-from-scratch.md');
	const teachingCopy = `${post}\n${stages}`;

	assert.match(fragment, /uv \*= u_scale;\s+mouse \*= u_scale;/);
	assert.match(fragment, /colour \*= 1\.0 - smoothstep\(0\.18, 1\.15, length\(uv\) \* 0\.72\);/);
	assert.doesNotMatch(teachingCopy, /pixel address|distance-field habit|dark cancellation lanes/);
	assert.doesNotMatch(teachingCopy, /smoothstep\(1\.15, 0\.18/);
	assert.match(teachingCopy, /window space, measured in framebuffer pixels/);
	assert.match(
		teachingCopy,
		/Bright ridges trace places where the combined field passes through zero/
	);
	assert.match(post, /does not solve a physical wave equation/);
});

test('Observable and D3 stay behind a client-only component boundary', () => {
	const component = read('src', 'lib', 'components', 'visualizations', 'ObservableNotebook.svelte');

	assert.match(component, /onMount\(\(\) =>/);
	assert.match(component, /import\('@observablehq\/runtime'\)/);
	assert.match(component, /import\('d3'\)/);
	assert.doesNotMatch(component, /^\s*import\s+\{?[^;]+from ['"]d3['"]/m);
	assert.match(component, /runtime\?\.dispose\(\)/);
	assert.match(component, /removeEventListener\('change', updateMotion\)/);
	assert.match(component, /intersectionObserver\?\.disconnect\(\)/);
	assert.match(component, /get\('motion'\) === 'reduce'/);
	assert.match(component, /redefine\('reducedMotion', reducedMotionRequested\(\)\)/);
});

test('the first Observable notebook has staged D3 cells, reactive controls, and cleanup', () => {
	const notebook = read(
		'src',
		'lib',
		'visualizations',
		'notebooks',
		'hello-observable',
		'notebook.ts'
	);

	for (const cell of [
		'firstSvg',
		'firstMark',
		'dataMarks',
		'scaledWave',
		'viewof controls',
		'controls',
		'waveData',
		'finalWave'
	]) {
		assert.match(notebook, new RegExp(`observer\\('${cell}'\\)`));
	}
	assert.match(notebook, /\.data\(data\)\s*\.join\('circle'\)/);
	assert.match(notebook, /d3\.scaleLinear/);
	assert.match(notebook, /d3\.timer/);
	assert.match(notebook, /invalidation\.then\(\(\) => timer\.stop\(\)\)/);
	assert.match(notebook, /form\.removeEventListener\('input', signal\)/);
	assert.match(notebook, /prefers reduced motion|reduced motion is preferred/i);
});

test('the Observable tutorial uses normal post metadata and live named cells', () => {
	const post = read(
		'src',
		'lib',
		'posts',
		'hello-observable-your-first-living-d3-visualization.md'
	);

	assert.match(post, /category: "Visualizations"/);
	assert.match(post, /published: true/);
	assert.match(post, /<TTS \/>/);
	assert.match(post, /<Pi[\s\S]*src=""/);
	assert.match(post, /<ObservableNotebook[\s\S]*'viewof controls'[\s\S]*'finalWave'/);
	assert.match(post, /Complete executable notebook source/);
	for (const topic of [
		'Observable',
		'D3',
		'JavaScript',
		'Data Visualization',
		'Interactive Learning'
	]) {
		assert.match(post, new RegExp(`"${topic}"`));
	}
});

test('the existing Visualizations project links both native visualization tutorials', () => {
	const projects = read('src', 'lib', 'content', 'professional-projects.ts');
	const landing = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'VisualizationsLanding.svelte'
	);

	assert.match(projects, /hello-fragment-your-first-shader-from-scratch/);
	assert.match(projects, /hello-observable-your-first-living-d3-visualization/);
	for (const technology of ['D3', 'Observable', 'p5.js', 'GLSL', 'Canvas', 'SVG', 'WebGL']) {
		assert.match(projects, new RegExp(technology.replace('.', '\\.')));
	}
	assert.match(landing, /Observable × D3/);
});

test('wide article visualizations share the viewport-centred breakout contract', () => {
	const appCss = read('src', 'app.css');
	const components = [
		['artificial-life', 'ArtificialLifeLab.svelte'],
		['living-pigment', 'LivingPigmentStudio.svelte'],
		['monte-carlo', 'MonteCarloLab.svelte'],
		['spacetime-laboratory', 'SpacetimeLaboratory.svelte'],
		['domain-coloring', 'DomainColoringExplorer.svelte'],
		['why-two-aqi-apps-show-different-numbers', 'AqiExplainer.svelte']
	];

	assert.match(
		appCss,
		/\.article-breakout\s*\{[\s\S]*?left:\s*calc\(50% \+ var\(--article-breakout-offset, 0rem\)\)/
	);
	assert.match(appCss, /@media \(min-width: 80rem\)[\s\S]*?--article-breakout-offset:\s*10rem/);

	for (const [directory, filename] of components) {
		const component = read('src', 'lib', 'components', 'visualizations', directory, filename);
		assert.match(component, /class="[^"]*\barticle-breakout\b/);
	}
});

test('the domain-colouring exhibit uses a safe parser, GPU renderer, fallback, and normal post route', () => {
	const expression = read('src', 'lib', 'visualizations', 'domain-coloring', 'expression.ts');
	const renderer = read('src', 'lib', 'visualizations', 'domain-coloring', 'renderer.ts');
	const glsl = read('src', 'lib', 'visualizations', 'domain-coloring', 'glsl.ts');
	const field2d = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'domain-coloring',
		'DomainColoring2D.svelte'
	);
	const post = read('src', 'lib', 'posts', 'domain-coloring-complex-functions-explorer.md');
	const poster = path.join(root, 'static', 'images', 'domain-coloring-explorer.svg');

	assert.doesNotMatch(expression, /\beval\s*\(|new Function/);
	assert.match(expression, /maximumExpressionLength/);
	assert.match(renderer, /expressionToGlsl/);
	assert.match(glsl, /logMagnitude \/ log\(2\.0\)/);
	assert.match(field2d, /onpointerdown/);
	assert.match(field2d, /onwheel/);
	assert.match(field2d, /explorer\.overlays\.grid/);
	assert.match(post, /category: "Visualizations"/);
	assert.match(post, /<DomainColoringExplorer \/>/);
	assert.ok(fs.existsSync(poster));
});

test('the Neuron Zoo article uses the normal publishing pipeline and preserves its scientific contract', () => {
	const post = read('src', 'lib', 'posts', 'the-neuron-zoo.md');
	const landing = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'VisualizationsLanding.svelte'
	);

	assert.match(post, /category: "Visualizations"/);
	assert.match(post, /published: true/);
	assert.match(post, /thumbnail: "\/images\/neuron-zoo-social\.jpg"/);
	assert.match(
		post,
		/import NeuronZoo from '\$lib\/components\/visualizations\/neuron-zoo\/NeuronZoo\.svelte'/
	);
	assert.match(post, /<TTS \/>/);
	assert.match(post, /<NeuronZoo \/>/);
	assert.match(post, /\\Delta t=0\.025\\ \\text\{ms\}/);
	assert.match(post, /I_\{LIF\}=500\\,s\(t\)\\ \\text\{pA\}/);
	assert.match(post, /I_\{HH\}=20\\,s\(t\)\\ \\mu\\text\{A\}\/\\text\{cm\}\^2/);
	assert.match(post, /Biological energy: not identifiable from this model’s state equations/);
	assert.match(post, /modern absolute-voltage convention/);
	assert.match(post, /Q_\{excess\}=\\max\(Q_\{stimulus\}-Q_\{baseline\},0\)/);

	for (const model of [
		'McCulloch–Pitts',
		'Leaky integrate-and-fire',
		'Izhikevich',
		'FitzHugh–Nagumo',
		'Hodgkin–Huxley'
	]) {
		assert.match(post, new RegExp(model));
	}

	for (const doi of [
		'10.1007/BF02478259',
		'10.1113/jphysiol.1952.sp004764',
		'10.1016/S0006-3495(61)86902-6',
		'10.1109/JRPROC.1962.288235',
		'10.1109/TNN.2003.820440'
	]) {
		assert.match(post, new RegExp(doi.replace(/[./()]/g, '\\$&'), 'i'));
	}

	assert.match(landing, /'the-neuron-zoo': \['Biology', 'Mathematics', 'Scientific Computing'\]/);
});

test('the Bias Archipelago preserves its hybrid, deterministic, and accessible publishing contract', () => {
	const post = read('src', 'lib', 'posts', 'the-bias-archipelago.md');
	const shell = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'bias-archipelago',
		'BiasArchipelago.svelte'
	);
	const terrain = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'bias-archipelago',
		'BiasTerrain.svelte'
	);
	const staticIndex = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'bias-archipelago',
		'BiasStaticIndex.svelte'
	);
	const labels = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'bias-archipelago',
		'BiasLabels.svelte'
	);
	const compare = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'bias-archipelago',
		'BiasCompare.svelte'
	);
	const scenarioRail = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'bias-archipelago',
		'BiasScenarioRail.svelte'
	);
	const literalRoute = read(
		'src',
		'routes',
		'blog',
		'visualizations',
		'the-bias-archipelago',
		'+page.server.ts'
	);
	const genericRoute = read('src', 'routes', 'blog', '[category]', '[slug]', '+page.server.ts');
	const biases = JSON.parse(read('src', 'lib', 'data', 'bias-archipelago', 'biases.json'));
	const relations = JSON.parse(read('src', 'lib', 'data', 'bias-archipelago', 'relations.json'));
	const mechanisms = JSON.parse(read('src', 'lib', 'data', 'bias-archipelago', 'mechanisms.json'));
	const sources = JSON.parse(read('src', 'lib', 'data', 'bias-archipelago', 'sources.json'));
	const layout = JSON.parse(
		read('src', 'lib', 'data', 'bias-archipelago', 'layout.generated.json')
	);
	const thumbnail = path.join(root, 'static', 'images', 'bias-archipelago.png');

	assert.match(post, /category: "Visualizations"/);
	assert.match(post, /published: true/);
	assert.match(post, /thumbnailAlt:/);
	assert.match(post, /<BiasArchipelago>[\s\S]*<TTS \/>[\s\S]*<\/BiasArchipelago>/);
	assert.match(post, /<TTS \/>/);
	assert.match(post, /Research lineage contributes \*\*0%\*\* to the position/);
	assert.match(post, /Terrain height means density of related constructs/);
	assert.match(post, /racism, sexism, caste discrimination, and institutional inequity/);

	assert.match(terrain, /<canvas/);
	assert.match(terrain, /<svg/);
	assert.match(terrain, /export function focusBias/);
	assert.match(terrain, /'bias-archipelago-view\.svg'/);
	assert.match(terrain, /vectorTerrainGroup/);
	assert.match(terrain, /makeContours/);
	assert.doesNotMatch(terrain, /canvas\.toDataURL|<image/);
	assert.match(terrain, /touch-action: pan-y/);
	assert.match(terrain, /event\.type === 'wheel'.*!event\.ctrlKey/s);
	assert.match(terrain, /object-fit: contain/);
	assert.match(labels, /layout\.formations/);
	assert.match(compare, /terrainHeight/);
	assert.match(compare, /position: fixed/);
	assert.match(shell, /searchParams\.set\('bias'/);
	assert.match(shell, /searchParams\.set\('compare'/);
	assert.match(shell, /searchParams\.set\('scenario'/);
	assert.match(shell, /searchParams\.set\(\s*'step'/);
	assert.match(shell, /pushState\(resolve\(route\)/);
	assert.match(shell, /window\.addEventListener\('popstate'/);
	assert.match(shell, /scenario-\$\{restored\.scenarioId\}-step-\$\{restored\.step \+ 1\}/);
	assert.match(shell, /Copy view/);
	assert.match(shell, /Vector SVG/);
	assert.match(shell, /44dvh/);
	assert.match(shell, /focusMapPeak\(selectedId\)/);
	assert.match(shell, /prefers-reduced-motion: reduce/);
	assert.match(staticIndex, /Open the complete 90-entry field guide/);
	assert.match(scenarioRail, /scenario-\$\{scenario\.id\}-step-\$\{stepIndex \+ 1\}/);
	assert.match(scenarioRail, /aria-current=\{[\s\S]*?\? 'step'/);
	assert.match(literalRoute, /export const prerender = false/);
	assert.match(literalRoute, /loadPublishedBlogPost\('visualizations', 'the-bias-archipelago'\)/);
	assert.match(genericRoute, /slug !== 'the-bias-archipelago'/);

	assert.equal(biases.length, 90);
	assert.equal(sources.length, 139);
	const registeredSources = new Set(sources.map((source) => source.url));
	for (const source of biases.flatMap((bias) => bias.canonicalSources ?? [])) {
		assert.ok(registeredSources.has(source), `missing bias-source metadata for ${source}`);
	}
	for (const source of relations.flatMap((relation) => relation.sourceIds ?? [])) {
		assert.ok(registeredSources.has(source), `missing relation-source metadata for ${source}`);
	}
	assert.ok(relations.length >= 60);
	assert.ok(relations.some((relation) => relation.type === 'cascade'));
	assert.equal(mechanisms.formations.length, 9);
	assert.equal(layout.formations.length, 9);
	assert.ok(fs.existsSync(thumbnail));
	assert.ok(fs.statSync(thumbnail).size < 750 * 1024);
});

test('the prior-authorization machine is a published, reproducible healthcare exhibit', () => {
	const post = read('src', 'lib', 'posts', 'the-prior-authorization-machine.md');
	const registry = read('src', 'lib', 'visualizations', 'registry.ts');
	const landing = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'VisualizationsLanding.svelte'
	);
	const shell = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'prior-authorization',
		'PriorAuthorizationMachine.svelte'
	);
	const engine = read(
		'src',
		'lib',
		'visualizations',
		'prior-authorization',
		'engine',
		'compile-scenario.ts'
	);
	const poster = path.join(
		root,
		'static',
		'images',
		'visualizations',
		'prior-authorization-machine.png'
	);
	const fhirDownload = path.join(
		root,
		'static',
		'data',
		'prior-authorization',
		'maya-lumbar-mri-fhir-r4.json'
	);

	assert.match(
		post,
		/title: "The Prior Authorization Machine: a patient, an MRI, and the invisible decisions between them"/
	);
	assert.match(post, /category: "Visualizations"/);
	assert.match(post, /published: true/);
	assert.match(post, /interactiveFirst: true/);
	assert.match(post, /thumbnail: "\/images\/visualizations\/prior-authorization-machine\.png"/);
	assert.match(post, /PriorAuthorizationMachine/);
	assert.match(post, /<TTS \/>/);
	assert.match(post, /\/blog\/healthcare-it\/fhir-the-universal-language-of-health-data/);
	assert.match(post, /\/blog\/healthcare-it\/explaining-the-healthcare-it-gap-as-continuity/);
	assert.match(post, /\/consulting/);

	assert.match(registry, /'prior-authorization-machine':\s*\{/);
	assert.match(registry, /subjects: \['Healthcare', 'Computer Science'\]/);
	assert.match(registry, /href: '\/blog\/visualizations\/the-prior-authorization-machine'/);
	assert.match(
		landing,
		/'the-prior-authorization-machine':\s*visualizationSummaries\['prior-authorization-machine'\]\.subjects/
	);
	assert.match(landing, /'Healthcare'/);

	assert.match(shell, /CompactJourney/);
	assert.match(shell, /import\('\.\/MachineStage\.svelte'\)/);
	assert.match(engine, /compilePriorAuthorizationScenario/);
	assert.ok(fs.existsSync(poster), 'missing deterministic prior-authorization poster');
	assert.ok(fs.existsSync(fhirDownload), 'missing downloadable synthetic FHIR fixture');
	assert.ok(fs.statSync(poster).size < 750 * 1024, 'poster exceeds 750 kB');

	const fhir = JSON.parse(fs.readFileSync(fhirDownload, 'utf8'));
	assert.equal(fhir.resourceType, 'Bundle');
	assert.equal(
		fhir.meta?.tag?.some((tag) => tag.code === 'synthetic'),
		true
	);
});

test('the Strange Attractor Orchestra publishes one consistent route and artwork path contract', () => {
	const slug = 'the-strange-attractor-orchestra';
	const articleRoute = `/blog/visualizations/${slug}`;
	const socialPath =
		'/images/visualizations/strange-attractor-orchestra/the-strange-attractor-orchestra.png';
	const posterPath = '/images/visualizations/strange-attractor-orchestra/langford-poster.png';
	const post = read('src', 'lib', 'posts', `${slug}.md`);
	const registry = read('src', 'lib', 'visualizations', 'registry.ts');
	const landing = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'VisualizationsLanding.svelte'
	);
	const stage = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'strange-attractor-orchestra',
		'AttractorStage.svelte'
	);
	const portrait = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'strange-attractor-orchestra',
		'PortraitListeningMode.svelte'
	);
	const genericRoute = read('src', 'routes', 'blog', '[category]', '[slug]', '+page.server.ts');
	const social = path.join(root, 'static', ...socialPath.split('/').filter(Boolean));
	const poster = path.join(root, 'static', ...posterPath.split('/').filter(Boolean));

	assert.match(post, /title: "The Strange Attractor Orchestra: When Chaos Learns to Sing"/);
	assert.match(post, /date: "2026-08-09"/);
	assert.match(post, /dateModified: "2026-08-09"/);
	assert.match(post, /category: "Visualizations"/);
	assert.match(post, /published: true/);
	assert.match(post, /interactiveFirst: true/);
	assert.match(post, /immersiveLead: true/);
	assert.ok(post.includes(`thumbnail: "${socialPath}"`));
	assert.match(post, /thumbnailAlt: "[^"]+"/);
	assert.match(
		post,
		/import StrangeAttractorOrchestra from '\$lib\/components\/visualizations\/strange-attractor-orchestra\/StrangeAttractorOrchestra\.svelte'/
	);
	assert.match(post, /<StrangeAttractorOrchestra \/>/);
	assert.match(post, /<TTS \/>/);

	assert.match(registry, new RegExp(`'${slug}':\\s*\\{`));
	assert.match(registry, new RegExp(`id: '${slug}'`));
	assert.ok(registry.includes(`poster:\n\t\t\t'${socialPath}'`));
	assert.ok(registry.includes(`href: '${articleRoute}'`));
	assert.match(registry, /status: 'published'/);
	assert.match(
		landing,
		/'the-strange-attractor-orchestra':\s*visualizationSummaries\['the-strange-attractor-orchestra'\]\.subjects/
	);
	assert.ok(stage.includes(`src="${posterPath}"`));
	assert.ok(portrait.includes(`src="${posterPath}"`));
	assert.match(genericRoute, /loadPublishedBlogPost\(params\.category, params\.slug\)/);
	assert.doesNotMatch(genericRoute, new RegExp(`slug\\s*!==?\\s*['"]${slug}['"]`));

	assert.ok(fs.existsSync(social), 'missing Strange Attractor Orchestra social image');
	assert.ok(fs.existsSync(poster), 'missing Strange Attractor Orchestra portrait poster');
	const pngDimensions = (file) => {
		const header = fs.readFileSync(file).subarray(0, 24);
		assert.deepEqual(Array.from(header.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
		return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
	};
	assert.deepEqual(pngDimensions(social), { width: 1200, height: 630 });
	assert.deepEqual(pngDimensions(poster), { width: 1440, height: 1080 });
	assert.ok(fs.statSync(social).size < 750 * 1024, 'social image exceeds 750 kB');
});

test('The Living Aperture is a native, scoped, scientifically guarded visualization article', () => {
	const slug = 'the-living-aperture';
	const post = read('src', 'lib', 'posts', `${slug}.md`);
	const registry = read('src', 'lib', 'visualizations', 'registry.ts');
	const landing = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'VisualizationsLanding.svelte'
	);
	const lab = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'gastropod-shell-lab',
		'LivingApertureLab.svelte'
	);
	const styles = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'gastropod-shell-lab',
		'living-aperture-lab.css'
	);
	const worker = read(
		'src',
		'lib',
		'visualizations',
		'gastropod-shell-lab',
		'workers',
		'geometry-broker.ts'
	);
	const poster = path.join(
		root,
		'static',
		'images',
		'visualizations',
		'gastropod-shell-lab',
		'the-living-aperture.png'
	);

	assert.match(post, /category: "Visualizations"/);
	assert.match(post, /published: true/);
	assert.match(post, /interactiveFirst: true/);
	assert.match(post, /immersiveLead: true/);
	assert.match(post, /<LivingApertureLab \/>/);
	assert.match(post, /<TTS \/>/);
	assert.match(post, /Nautilus is an extant cephalopod/);
	assert.match(post, /not automatically a globally self-similar object/);
	assert.match(post, /Nothing in that equation requires the golden ratio/);
	assert.match(post, /fractal-like/);
	assert.match(post, /no preset has been fitted to a specimen/i);

	assert.match(registry, /'the-living-aperture':\s*\{/);
	assert.match(registry, /href: '\/blog\/visualizations\/the-living-aperture'/);
	assert.match(
		landing,
		/'the-living-aperture': visualizationSummaries\['the-living-aperture'\]\.subjects/
	);
	assert.match(lab, /article-breakout not-prose/);
	assert.match(lab, /data-lab-theme/);
	assert.match(lab, /labRoot\.addEventListener\('keydown'/);
	assert.doesNotMatch(lab, /document\.documentElement|<svelte:head>|<svelte:window[^>]+onkeydown/);
	assert.match(styles, /^\.living-aperture-lab\s*\{/);
	assert.match(worker, /new Worker\(/);
	assert.ok(fs.existsSync(poster));
	assert.ok(fs.statSync(poster).size < 750 * 1024);
});

test('the random-matrix laboratory is published, deterministic, worker-isolated, and scientifically sourced', () => {
	const slug = 'the-matrix-is-random-why-does-it-have-a-shape';
	const post = read('src', 'lib', 'posts', `${slug}.md`);
	const registry = read('src', 'lib', 'visualizations', 'registry.ts');
	const landing = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'VisualizationsLanding.svelte'
	);
	const instrument = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'random-matrix',
		'RandomMatrixInstrument.svelte'
	);
	const generator = read('src', 'lib', 'visualizations', 'random-matrix', 'matrix.ts');
	const workerClient = read('src', 'lib', 'visualizations', 'random-matrix', 'worker', 'client.ts');
	const poster = path.join(
		root,
		'static',
		'images',
		'visualizations',
		'random-matrix-shape',
		'the-matrix-is-random.png'
	);

	assert.match(post, /title: "The Matrix Is Random\. Why Does It Have a Shape\?"/);
	assert.match(post, /category: "Visualizations"/);
	assert.match(post, /published: true/);
	assert.match(post, /interactiveFirst: true/);
	assert.match(post, /<RandomMatrixInstrument \/>/);
	assert.match(post, /<TTS \/>/);
	assert.match(post, /What the picture can—and cannot—prove/);
	for (const doi of [
		'10.1214/10-AOP534',
		'10.2307/1970079',
		'10.1070/SM1967v001n04ABEH001994',
		'10.1214/009117905000000233',
		'10.1016/j.aim.2011.02.007',
		'10.1137/S0036144595295284'
	]) {
		assert.ok(post.includes(doi), `missing random-matrix source DOI ${doi}`);
	}

	assert.match(registry, /'the-matrix-is-random':\s*\{/);
	assert.match(registry, new RegExp(`href: '\\/blog\\/visualizations\\/${slug}'`));
	assert.match(
		landing,
		/'the-matrix-is-random-why-does-it-have-a-shape':\s*visualizationSummaries\['the-matrix-is-random'\]\.subjects/
	);
	assert.match(instrument, /data-testid="random-matrix-instrument"/);
	assert.match(instrument, /createRandomMatrixWorkerClient/);
	assert.match(workerClient, /new Worker\(/);
	assert.doesNotMatch(generator, /Math\.random\(/);
	assert.ok(fs.existsSync(poster), 'missing deterministic random-matrix social image');
	const header = fs.readFileSync(poster).subarray(0, 24);
	assert.deepEqual(Array.from(header.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
	assert.deepEqual(
		{ width: header.readUInt32BE(16), height: header.readUInt32BE(20) },
		{ width: 1200, height: 630 }
	);
	assert.ok(fs.statSync(poster).size < 750 * 1024, 'random-matrix social image exceeds 750 kB');
});

test('the fertilization calcium atlas is published, provenance-first, and resilient', () => {
	const slug = 'fertilization-calcium-clock';
	const post = read('src', 'lib', 'posts', `${slug}.md`);
	const registry = read('src', 'lib', 'visualizations', 'registry.ts');
	const landing = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'VisualizationsLanding.svelte'
	);
	const atlas = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'fertilization-calcium-clock',
		'FertilizationCalciumAtlas.svelte'
	);
	const profiles = read(
		'src',
		'lib',
		'visualizations',
		'fertilization-calcium-atlas',
		'profiles.ts'
	);
	const types = read('src', 'lib', 'visualizations', 'fertilization-calcium-atlas', 'types.ts');
	const poster = path.join(
		root,
		'static',
		'images',
		'visualizations',
		'fertilization-calcium-clock',
		'fertilization-calcium-clock.svg'
	);

	assert.match(post, /title: "Before You Had a Heartbeat, You Were a Rhythm"/);
	assert.match(post, /category: "Visualizations"/);
	assert.match(post, /published: true/);
	assert.match(post, /<FertilizationCalciumAtlas \/>/);
	assert.match(post, /<TTS \/>/);
	assert.match(post, /Before the embryo acquired a shape, it acquired a rhythm\./);
	assert.match(post, /## Fertilization calcium method/);

	for (const doi of [
		'10.1093/oxfordjournals.humrep.a137999',
		'10.1006/dbio.1999.9388',
		'10.1006/dbio.1999.9573',
		'10.1016/0012-1606(86)90093-X',
		'10.1083/jcb.100.4.1325',
		'10.1016/0012-1606(89)90168-1',
		'10.1083/jcb.103.6.2333',
		'10.3389/fcell.2018.00036',
		'10.1016/bs.ctdb.2024.12.002',
		'10.1006/dbio.2002.0788',
		'10.1016/j.ydbio.2006.08.041',
		'10.1242/dev.150227'
	]) {
		assert.ok(`${post}\n${profiles}`.includes(doi), `missing fertilization source DOI ${doi}`);
	}

	for (const evidenceStatus of [
		'reported',
		'reported-range',
		'reported-maximum',
		'derived',
		'schematic'
	]) {
		assert.match(types, new RegExp(`'${evidenceStatus}'`));
	}
	for (const speciesId of [
		'human',
		'mouse',
		'hamster',
		'xenopus',
		'phallusia',
		'ciona',
		'sea-urchin'
	]) {
		assert.match(profiles, new RegExp(`id: '${speciesId}'`));
	}

	assert.match(
		atlas,
		/Literature-based schematic generated from published summary measurements; not a raw\s+experimental recording\./
	);
	assert.match(atlas, /Actual time/);
	assert.match(atlas, /Normalized replay/);
	assert.match(atlas, /type="range"/);
	assert.match(atlas, /<table>/);
	assert.match(atlas, /prefers-reduced-motion: reduce/);
	assert.match(atlas, /\['still', 'reduce'\]\.includes/);
	assert.match(atlas, /new IntersectionObserver/);
	assert.match(atlas, /aria-live="polite"/);
	assert.doesNotMatch(atlas, /\bfetch\s*\(/);
	assert.doesNotMatch(profiles, /Math\.random\s*\(/);

	assert.match(registry, /'fertilization-calcium-clock':\s*\{/);
	assert.match(registry, /href: '\/blog\/visualizations\/fertilization-calcium-clock'/);
	assert.match(
		landing,
		/'fertilization-calcium-clock': visualizationSummaries\['fertilization-calcium-clock'\]\.subjects/
	);
	assert.ok(fs.existsSync(poster), 'missing fertilization calcium social poster');
	const svg = fs.readFileSync(poster, 'utf8');
	assert.match(svg, /<svg[\s\S]*width="1200"[\s\S]*height="630"/);
	assert.match(svg, /<title id="poster-title">/);
	assert.match(svg, /<desc id="poster-description">/);
	assert.doesNotMatch(svg, /<image\b|\bhref=/);
});

test('the Barnum laboratory is published as a private, sourced five-step experiment', () => {
	const slug = 'the-profile-that-knows-almost-nothing-about-you';
	const articlePath = `/blog/visualizations/${slug}`;
	const posterPath = `/images/visualizations/barnum-lab/${slug}.webp`;
	const post = read('src', 'lib', 'posts', `${slug}.md`);
	const registry = read('src', 'lib', 'visualizations', 'registry.ts');
	const landing = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'VisualizationsLanding.svelte'
	);
	const poster = path.join(root, 'static', ...posterPath.split('/').filter(Boolean));
	const posterSource = path.join(
		root,
		'static',
		'images',
		'visualizations',
		'barnum-lab',
		`${slug}.svg`
	);

	assert.match(post, /title: "The Profile That Knows Almost Nothing About You"/);
	assert.match(post, /category: "Visualizations"/);
	assert.match(post, /published: true/);
	assert.match(post, /interactiveFirst: true/);
	assert.ok(post.includes(`thumbnail: "${posterPath}"`));
	assert.match(
		post,
		/import BarnumLab from '\$lib\/visualizations\/barnum-lab\/components\/BarnumLab\.svelte'/
	);
	assert.match(post, /<BarnumLab \/>/);
	assert.match(post, /<noscript>[\s\S]*The reading, without the machinery[\s\S]*<\/noscript>/);
	assert.match(post, /Fit is not distinctiveness\./);
	assert.match(post, /1 − \(1 − <var>p<\/var>\)<sup><var>n<\/var><\/sup>/);
	assert.equal((post.match(/<noscript>[\s\S]*?<\/noscript>/)?.[0].match(/<li>/g) ?? []).length, 10);
	for (const doi of [
		'10.1037/h0059240',
		'10.2466/pr0.1985.57.2.367',
		'10.1177/00986283241240454'
	]) {
		assert.ok(post.includes(doi), `missing Barnum source DOI ${doi}`);
	}
	assert.ok(post.includes('https://www.apa.org/ethics/code'));
	assert.match(post, /Paul Rogers and Janice Soule/);
	assert.match(post, /uses no runtime AI or external API, and stores no selections or ratings/);
	assert.match(post, /copy button copies only this generic checklist/);

	assert.match(registry, new RegExp(`'${slug}':\\s*\\{`));
	assert.ok(registry.includes(`poster:\n\t\t\t'${posterPath}'`));
	assert.ok(registry.includes(`href: '${articlePath}'`));
	assert.match(registry, /status: 'published'/);
	assert.match(
		landing,
		/'the-profile-that-knows-almost-nothing-about-you':\s*\n?\s*visualizationSummaries\['the-profile-that-knows-almost-nothing-about-you'\]\.subjects/
	);

	assert.ok(fs.existsSync(poster), 'missing Barnum laboratory social image');
	assert.ok(fs.statSync(poster).size < 750 * 1024, 'Barnum laboratory social image exceeds 750 kB');
	assert.ok(fs.existsSync(posterSource), 'missing accessible Barnum laboratory poster source');
	const svg = fs.readFileSync(posterSource, 'utf8');
	assert.match(svg, /<svg[\s\S]*width="1200"[\s\S]*height="800"/);
	assert.match(svg, /<title id="title">/);
	assert.match(svg, /<desc id="desc">/);
	assert.doesNotMatch(svg, /<image\b|\bhref=/);
});

test('the Barnum article has a literal route that cannot fan out across every post asset', () => {
	const slug = 'the-profile-that-knows-almost-nothing-about-you';
	const routeRoot = path.join('src', 'routes', 'blog', 'visualizations', slug);
	const universalLoad = read(routeRoot, '+page.ts');
	const serverLoad = read(routeRoot, '+page.server.ts');
	const page = read(routeRoot, '+page.svelte');
	const genericServerLoad = read(
		'src',
		'routes',
		'blog',
		'[category]',
		'[slug]',
		'+page.server.ts'
	);

	assert.match(
		universalLoad,
		/import\.meta\.glob<PostModule>\(\s*'\/src\/lib\/posts\/the-profile-that-knows-almost-nothing-about-you\.md'\s*\)/
	);
	assert.doesNotMatch(universalLoad, /posts\/\*\.md/);
	assert.match(
		serverLoad,
		/loadPublishedBlogPost\('visualizations', 'the-profile-that-knows-almost-nothing-about-you'\)/
	);
	assert.match(
		page,
		/import BlogPostPage from '\.\.\/\.\.\/\[category\]\/\[slug\]\/\+page\.svelte'/
	);
	assert.match(genericServerLoad, /slug !== 'the-profile-that-knows-almost-nothing-about-you'/);
});

test('How spots and stripes form is registered as a verified activator-inhibitor Turing workbench', () => {
	const slug = 'how-spots-and-stripes-form';
	const articlePath = `/blog/visualizations/${slug}`;
	const socialPath = `/images/visualizations/${slug}/social.png`;
	const post = read('src', 'lib', 'posts', `${slug}.md`);
	const registry = read('src', 'lib', 'visualizations', 'registry.ts');
	const landing = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'VisualizationsLanding.svelte'
	);
	const app = read('src', 'lib', 'components', 'visualizations', slug, 'SpotsAndStripesApp.svelte');
	const engine = read('src', 'lib', 'visualizations', slug, 'engine.ts');
	const socialFile = path.join(root, 'static', ...socialPath.split('/').filter(Boolean));
	const posterFile = path.join(root, 'static', 'images', 'visualizations', slug, 'poster.png');

	assert.match(post, /title: How spots and stripes form/);
	assert.match(post, /category: Visualizations/);
	assert.match(post, /published: true/);
	assert.match(post, /interactiveFirst: true/);
	assert.ok(post.includes(`thumbnail: ${socialPath}`));
	assert.match(post, /<SpotsAndStripesInstrument \/>/);
	assert.match(post, /## Three short suggested experiments/);
	assert.match(post, /Equations and implementation details/);
	assert.match(post, /\/blog\/visualizations\/reaction-diffusion-atlas/);

	assert.match(app, /Computed example\. Press Grow from noise to see how it forms\./);
	assert.match(app, /Grow from noise/);
	assert.match(app, /Compare equal spreading/);
	assert.match(app, /Different spreading rates/);
	assert.match(app, /Equal spreading rates/);
	assert.match(app, /Changes the balance between high- and low-signal regions\./);
	assert.match(app, /How quickly the inhibitor spreads compared with the activator\./);
	assert.match(app, /Changes the display, not the simulation\./);
	assert.match(app, /The signals spread inside the patch\. They do not cross its edges\./);
	assert.match(app, /prefers-reduced-motion: reduce/);
	assert.match(app, /new IntersectionObserver/);
	assert.match(app, /new ResizeObserver/);

	assert.doesNotMatch(engine, /svelte/);
	assert.doesNotMatch(engine, /Math\.random\s*\(/);

	assert.match(registry, new RegExp(`'${slug}':\\s*\\{`));
	assert.ok(registry.includes(`poster: '${socialPath}'`));
	assert.ok(registry.includes(`href: '${articlePath}'`));
	assert.match(
		landing,
		/'how-spots-and-stripes-form':\s*\n?\s*visualizationSummaries\['how-spots-and-stripes-form'\]\.subjects/
	);

	assert.ok(fs.existsSync(socialFile), 'missing how-spots-and-stripes-form social.png');
	assert.ok(fs.existsSync(posterFile), 'missing how-spots-and-stripes-form poster.png');
});

test('Ink That Follows a Scent is registered as a verified chemotaxis and biased random-walk workbench', () => {
	const slug = 'ink-that-follows-a-scent';
	const articlePath = `/blog/visualizations/${slug}`;
	const socialPath = `/images/visualizations/${slug}/social.png`;
	const post = read('src', 'lib', 'posts', `${slug}.md`);
	const registry = read('src', 'lib', 'visualizations', 'registry.ts');
	const landing = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'VisualizationsLanding.svelte'
	);
	const instrument = read(
		'src',
		'lib',
		'components',
		'visualizations',
		slug,
		'InkFollowsScentInstrument.svelte'
	);
	const app = read('src', 'lib', 'components', 'visualizations', slug, 'InkFollowsScentApp.svelte');
	const engine = read('src', 'lib', 'visualizations', slug, 'engine.ts');
	const field = read('src', 'lib', 'visualizations', slug, 'field.ts');
	const random = read('src', 'lib', 'visualizations', slug, 'random.ts');
	const socialFile = path.join(root, 'static', ...socialPath.split('/').filter(Boolean));
	const posterFile = path.join(root, 'static', 'images', 'visualizations', slug, 'poster.png');

	assert.match(post, /title: "?Ink That Follows a Scent"?/);
	assert.match(post, /category: "?Visualizations"?/);
	assert.match(post, /published: true/);
	assert.match(post, /interactiveFirst: true/);
	assert.match(post, /immersiveLead: true/);
	assert.ok(
		post.includes(`thumbnail: ${socialPath}`) || post.includes(`thumbnail: "${socialPath}"`)
	);
	assert.match(post, /<InkFollowsScentInstrument \/>/);
	assert.match(
		post,
		/How can thousands of wandering particles gather around a shape they cannot see\?/
	);
	assert.match(post, /Choose Compare from same start\./);
	assert.match(post, /https:\/\/link\.springer\.com\/chapter\/10\.1007\/978-0-387-22437-4_11/);

	assert.match(instrument, /Paint an invisible chemical trail\. Watch the particles respond\./);
	assert.match(
		instrument,
		/Each particle wanders randomly\. Sensing adds a small push towards stronger chemical\./
	);
	assert.match(app, /Same starting points\. Same random nudges\. Sensing on versus off\./);
	assert.match(app, /Sensing is now off\. Earlier movement is still visible\./);
	assert.match(app, /Average chemical at particle positions/);
	assert.match(app, /Higher means particles are currently in stronger chemical\./);
	assert.match(
		instrument,
		/The chemical landscape is drawn directly\.\s+This version does not simulate chemical\s+spreading or decay\./
	);
	assert.match(
		instrument,
		/https:\/\/link\.springer\.com\/chapter\/10\.1007\/978-0-387-22437-4_11/
	);
	assert.match(app, /prefers-reduced-motion: reduce/);
	assert.match(app, /new IntersectionObserver/);
	assert.match(app, /new ResizeObserver/);

	assert.doesNotMatch(engine, /svelte/);
	assert.doesNotMatch(engine, /Math\.random\s*\(/);
	assert.doesNotMatch(field, /Math\.random\s*\(/);
	assert.doesNotMatch(random, /Math\.random\s*\(/);

	assert.match(registry, new RegExp(`'${slug}':\\s*\\{`));
	assert.ok(registry.includes(`poster: '${socialPath}'`));
	assert.ok(registry.includes(`href: '${articlePath}'`));
	assert.match(
		landing,
		/'ink-that-follows-a-scent':\s*\n?\s*visualizationSummaries\['ink-that-follows-a-scent'\]\.subjects/
	);

	assert.ok(fs.existsSync(socialFile), 'missing ink-that-follows-a-scent social.png');
	assert.ok(fs.existsSync(posterFile), 'missing ink-that-follows-a-scent poster.png');
	assert.ok(fs.statSync(socialFile).size < 750 * 1024, 'social.png exceeds 750 KiB');
	assert.ok(fs.statSync(posterFile).size < 750 * 1024, 'poster.png exceeds 750 KiB');
});

test('The Epidemic Mosaic is registered as a verified stochastic network-epidemic and vaccination workbench', () => {
	const slug = 'the-epidemic-mosaic';
	const articlePath = `/blog/visualizations/${slug}`;
	const socialPath = `/images/visualizations/${slug}/social.png`;
	const post = read('src', 'lib', 'posts', `${slug}.md`);
	const registry = read('src', 'lib', 'visualizations', 'registry.ts');
	const landing = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'VisualizationsLanding.svelte'
	);
	const instrument = read(
		'src',
		'lib',
		'components',
		'visualizations',
		slug,
		'EpidemicMosaicInstrument.svelte'
	);
	const app = read('src', 'lib', 'components', 'visualizations', slug, 'EpidemicMosaicApp.svelte');
	const model = read('src', 'lib', 'visualizations', slug, 'model.ts');
	const city = read('src', 'lib', 'visualizations', slug, 'city.ts');
	const vaccination = read('src', 'lib', 'visualizations', slug, 'vaccination.ts');
	const random = read('src', 'lib', 'visualizations', slug, 'random.ts');
	const socialFile = path.join(root, 'static', ...socialPath.split('/').filter(Boolean));
	const posterFile = path.join(root, 'static', 'images', 'visualizations', slug, 'poster.png');

	assert.match(post, /title: "?The Epidemic Mosaic"?/);
	assert.match(post, /category: "?Visualizations"?/);
	assert.match(post, /published: true/);
	assert.match(post, /interactiveFirst: true/);
	assert.match(post, /immersiveLead: true/);
	assert.ok(
		post.includes(`thumbnail: ${socialPath}`) || post.includes(`thumbnail: "${socialPath}"`)
	);
	assert.match(post, /<EpidemicMosaicInstrument \/>/);
	assert.match(post, /What changes when two separate communities gain one connection\?/);
	assert.match(
		post,
		/With the same number of vaccine doses, does their placement change the outcome\?/
	);
	assert.match(
		post,
		/This is a synthetic city for exploring transmission\. It does not predict an outbreak in a real place\./
	);
	assert.match(post, /https:\/\/link\.springer\.com\/chapter\/10\.1007\/978-0-387-22437-4_10/);

	assert.match(
		instrument,
		/Two communities\. One infection\. Add a connection and see what changes\./
	);
	assert.match(
		instrument,
		/Each shape contains people\. Lines show contact between regions\. Sharing a border does not\s+create contact\./
	);
	assert.match(
		instrument,
		/Every region starts with 100 people[\s\S]*Polygon size does not represent population\./
	);
	assert.match(
		instrument,
		/Edges represent contact opportunities between residents\.\s+People remain assigned to their home regions; this is not a model of physical travel or migration\./
	);
	assert.match(
		app,
		/The bridge adds contact between these regions\. Existing contacts stay the same\./
	);
	assert.match(
		app,
		/In the disconnected scenario, Community B must remain uninfected\. In the connected scenario,\s+infection may reach it, but that outcome is not guaranteed\./
	);
	assert.match(app, /Vaccination gives immediate, complete protection in this model\./);
	assert.match(app, /prefers-reduced-motion: reduce/);
	assert.match(app, /new IntersectionObserver/);

	assert.doesNotMatch(model, /svelte/);
	assert.doesNotMatch(model, /Math\.random\s*\(/);
	assert.doesNotMatch(city, /Math\.random\s*\(/);
	assert.doesNotMatch(vaccination, /Math\.random\s*\(/);
	assert.doesNotMatch(random, /Math\.random\s*\(/);

	assert.match(registry, new RegExp(`'${slug}':\\s*\\{`));
	assert.ok(registry.includes(`poster: '${socialPath}'`));
	assert.ok(registry.includes(`href: '${articlePath}'`));
	assert.match(
		landing,
		/'the-epidemic-mosaic':\s*\n?\s*visualizationSummaries\['the-epidemic-mosaic'\]\.subjects/
	);

	assert.ok(fs.existsSync(socialFile), 'missing the-epidemic-mosaic social.png');
	assert.ok(fs.existsSync(posterFile), 'missing the-epidemic-mosaic poster.png');
	assert.ok(fs.statSync(socialFile).size < 750 * 1024, 'social.png exceeds 750 KiB');
	assert.ok(fs.statSync(posterFile).size < 750 * 1024, 'poster.png exceeds 750 KiB');
});

test('The Predator–Prey Loom is registered as a verified Rosenzweig–MacArthur phase-portrait and enrichment workbench', () => {
	const slug = 'the-predator-prey-loom';
	const articlePath = `/blog/visualizations/${slug}`;
	const socialPath = `/images/visualizations/${slug}/social.png`;
	const post = read('src', 'lib', 'posts', `${slug}.md`);
	const registry = read('src', 'lib', 'visualizations', 'registry.ts');
	const landing = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'VisualizationsLanding.svelte'
	);
	const instrument = read(
		'src',
		'lib',
		'components',
		'visualizations',
		slug,
		'PredatorPreyLoomInstrument.svelte'
	);
	const app = read(
		'src',
		'lib',
		'components',
		'visualizations',
		slug,
		'PredatorPreyLoomApp.svelte'
	);
	const model = read('src', 'lib', 'visualizations', slug, 'model.ts');
	const geometry = read('src', 'lib', 'visualizations', slug, 'geometry.ts');
	const socialFile = path.join(root, 'static', ...socialPath.split('/').filter(Boolean));
	const posterFile = path.join(root, 'static', 'images', 'visualizations', slug, 'poster.png');

	assert.match(post, /title: "?The Predator–Prey Loom"?/);
	assert.match(post, /category: "?Visualizations"?/);
	assert.match(post, /published: true/);
	assert.match(post, /interactiveFirst: true/);
	assert.match(post, /immersiveLead: true/);
	assert.ok(
		post.includes(`thumbnail: ${socialPath}`) || post.includes(`thumbnail: "${socialPath}"`)
	);
	assert.match(post, /<PredatorPreyLoomInstrument \/>/);
	assert.match(
		post,
		/Each point records the prey population and predator population at the same moment\./
	);
	assert.match(post, /https:\/\/link\.springer\.com\/book\/10\.1007\/b98868/);
	assert.match(post, /https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/5538935\//);
	assert.match(post, /https:\/\/pmc\.ncbi\.nlm\.nih\.gov\/articles\/PMC7848735\//);

	assert.match(
		instrument,
		/More food can support more prey\. That gives predators more to eat, but their population takes\s+time to respond\./
	);
	assert.match(
		app,
		/Right means more prey\. Up means more predators\. Follow the arrows to see what changes\s+next\./
	);
	assert.match(app, /Predators peak later/);
	assert.match(app, /Which combinations settle down, and which keep cycling\?/);
	assert.match(app, /prefers-reduced-motion: reduce/);
	assert.match(app, /new IntersectionObserver/);

	assert.doesNotMatch(model, /svelte/);
	assert.doesNotMatch(geometry, /svelte/);
	assert.doesNotMatch(model, /Math\.random\s*\(/);

	assert.match(registry, new RegExp(`'${slug}':\\s*\\{`));
	assert.ok(registry.includes(`poster: '${socialPath}'`));
	assert.ok(registry.includes(`href: '${articlePath}'`));
	assert.match(
		landing,
		/'the-predator-prey-loom':\s*\n?\s*visualizationSummaries\['the-predator-prey-loom'\]\.subjects/
	);

	assert.ok(fs.existsSync(socialFile), 'missing the-predator-prey-loom social.png');
	assert.ok(fs.existsSync(posterFile), 'missing the-predator-prey-loom poster.png');
	assert.ok(fs.statSync(socialFile).size < 750 * 1024, 'social.png exceeds 750 KiB');
	assert.ok(fs.statSync(posterFile).size < 750 * 1024, 'poster.png exceeds 750 KiB');
});

test('Why two AQI apps show different numbers is registered as an SSR-readable CPCB vs US EPA scale, averaging, and dominant-pollutant explainer', () => {
	const slug = 'why-two-aqi-apps-show-different-numbers';
	const articlePath = `/blog/visualizations/${slug}`;
	const socialPath = `/images/visualizations/${slug}/social.png`;
	const comparisonPath = `/images/visualizations/${slug}/default-comparison.png`;
	const post = read('src', 'lib', 'posts', `${slug}.md`);
	const registry = read('src', 'lib', 'visualizations', 'registry.ts');
	const landing = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'VisualizationsLanding.svelte'
	);
	const explainer = read('src', 'lib', 'components', 'visualizations', slug, 'AqiExplainer.svelte');
	const model = read('src', 'lib', 'visualizations', slug, 'model.ts');
	const socialFile = path.join(root, 'static', ...socialPath.split('/').filter(Boolean));
	const comparisonFile = path.join(root, 'static', ...comparisonPath.split('/').filter(Boolean));

	assert.match(post, /title: "?Why two AQI apps show different numbers"?/);
	assert.match(post, /category: "?Visualizations"?/);
	assert.match(post, /published: true/);
	assert.match(post, /interactiveFirst: true/);
	assert.match(post, /immersiveLead: true/);
	assert.ok(
		post.includes(`thumbnail: ${socialPath}`) || post.includes(`thumbnail: "${socialPath}"`)
	);
	assert.match(post, /<AqiExplainer \/>/);
	assert.match(post, /<TTS \/>/);
	assert.match(post, /https:\/\/airquality\.cpcb\.gov\.in\/ccr_docs\/About_AQI\.pdf/);
	assert.match(
		post,
		/https:\/\/aqs\.epa\.gov\/aqsweb\/documents\/codetables\/aqi_breakpoints\.html/
	);
	assert.match(
		post,
		/https:\/\/document\.airnow\.gov\/technical-assistance-document-for-the-reporting-of-daily-air-quailty\.pdf/
	);

	const explainerFlat = explainer.replace(/\s+/g, ' ');
	assert.match(explainerFlat, /How can the same air produce two different AQI numbers\?/);
	assert.match(model, /Changing the scale changes the score\. It removes no pollution\./);
	assert.match(model, /A lower number on a different scale does not mean cleaner air\./);
	assert.match(
		explainerFlat,
		/A recent reading describes the smoky hours more closely\. A daily average includes the earlier hours too\./
	);
	assert.match(explainerFlat, /The highest pollutant score sets the overall number\./);

	assert.doesNotMatch(model, /svelte/);
	assert.doesNotMatch(model, /Math\.random\s*\(/);

	assert.match(registry, new RegExp(`'${slug}':\\s*\\{`));
	assert.ok(registry.includes(`poster: '${socialPath}'`));
	assert.ok(registry.includes(`href: '${articlePath}'`));
	assert.match(
		landing,
		/'why-two-aqi-apps-show-different-numbers':\s*\n?\s*visualizationSummaries\['why-two-aqi-apps-show-different-numbers'\]\.subjects/
	);

	assert.ok(fs.existsSync(socialFile), 'missing AQI explainer social.png');
	assert.ok(fs.existsSync(comparisonFile), 'missing AQI explainer default-comparison.png');
	assert.ok(fs.statSync(socialFile).size < 750 * 1024, 'social.png exceeds 750 KiB');
	assert.ok(
		fs.statSync(comparisonFile).size < 750 * 1024,
		'default-comparison.png exceeds 750 KiB'
	);
});

test('Exploded Human Skull Museum is a native BodyParts3D osteology exhibit with full registration and assets', () => {
	const slug = 'exploded-human-skull';
	const post = read('src', 'lib', 'posts', `${slug}.md`);
	const registry = read('src', 'lib', 'visualizations', 'registry.ts');
	const landing = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'VisualizationsLanding.svelte'
	);
	const museum = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'exploded-skull',
		'ExplodedSkullMuseum.svelte'
	);
	const styles = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'exploded-skull',
		'exploded-skull-museum.css'
	);
	const glbFile = path.join(root, 'static', 'data', 'exploded-human-skull', 'human-skull-bp3d.glb');
	const manifestFile = path.join(root, 'static', 'data', 'exploded-human-skull', 'manifest.json');
	const attributionFile = path.join(
		root,
		'static',
		'data',
		'exploded-human-skull',
		'ATTRIBUTION.md'
	);
	const socialFile = path.join(root, 'static', 'images', 'visualizations', slug, 'social.png');
	const posterFile = path.join(root, 'static', 'images', 'visualizations', slug, 'poster.png');

	assert.match(post, /category: "Visualizations"/);
	assert.match(post, /interactiveFirst: true/);
	assert.match(post, /immersiveLead: true/);
	assert.match(post, /<ExplodedSkullMuseum \/>/);
	assert.match(post, /<noscript>/);
	assert.match(post, /BodyParts3D/);

	assert.match(registry, new RegExp(`'${slug}':\\s*\\{`));
	assert.match(registry, new RegExp(`href: '/blog/visualizations/${slug}'`));
	assert.match(
		landing,
		/'exploded-human-skull': visualizationSummaries\['exploded-human-skull'\]\.subjects/
	);

	assert.match(museum, /article-breakout not-prose/);
	assert.doesNotMatch(
		museum,
		/document\.documentElement|<svelte:head>|<svelte:window[^>]+onkeydown/
	);
	assert.match(styles, /^\.esm-shell\s*\{/m);

	assert.ok(fs.existsSync(glbFile), 'missing human-skull-bp3d.glb');
	assert.ok(fs.existsSync(manifestFile), 'missing skull manifest.json');
	assert.ok(fs.existsSync(attributionFile), 'missing ATTRIBUTION.md');
	assert.ok(fs.existsSync(socialFile), 'missing social.png');
	assert.ok(fs.existsSync(posterFile), 'missing poster.png');
	assert.ok(fs.statSync(socialFile).size < 750 * 1024, 'social.png exceeds 750 KiB');
	assert.ok(fs.statSync(posterFile).size < 750 * 1024, 'poster.png exceeds 750 KiB');
});

test('The Little City of Wonders is a native 3D handcrafted miniature city exhibit with full registration and assets', () => {
	const slug = 'the-little-city-of-wonders';
	const post = read('src', 'lib', 'posts', `${slug}.md`);
	const registry = read('src', 'lib', 'visualizations', 'registry.ts');
	const landing = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'VisualizationsLanding.svelte'
	);
	const component = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'little-city-of-wonders',
		'LittleCityOfWonders.svelte'
	);
	const styles = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'little-city-of-wonders',
		'little-city-of-wonders.css'
	);
	const socialFile = path.join(root, 'static', 'images', 'visualizations', slug, 'social.png');
	const posterFile = path.join(root, 'static', 'images', 'visualizations', slug, 'poster.png');

	assert.match(post, /category: "Visualizations"/);
	assert.match(post, /interactiveFirst: true/);
	assert.match(post, /immersiveLead: true/);
	assert.match(post, /<LittleCityOfWonders \/>/);
	assert.match(post, /<noscript>/);

	assert.match(registry, new RegExp(`'${slug}':\\s*\\{`));
	assert.match(registry, new RegExp(`href: '/blog/visualizations/${slug}'`));
	assert.match(
		landing,
		/'the-little-city-of-wonders': visualizationSummaries\['the-little-city-of-wonders'\]\.subjects/
	);

	assert.match(component, /article-breakout not-prose/);
	assert.doesNotMatch(
		component,
		/document\.documentElement|<svelte:head>|<svelte:window[^>]+onkeydown/
	);
	assert.match(styles, /^\.lcw-shell\s*\{/m);

	assert.ok(fs.existsSync(socialFile), 'missing social.png');
	assert.ok(fs.existsSync(posterFile), 'missing poster.png');
	assert.ok(fs.statSync(socialFile).size < 750 * 1024, 'social.png exceeds 750 KiB');
	assert.ok(fs.statSync(posterFile).size < 750 * 1024, 'poster.png exceeds 750 KiB');
});

test('Four Fundamental Subspaces in 3D is a native, client-gated Three.js linear algebra laboratory with full registration and assets', () => {
	const slug = 'four-fundamental-subspaces-3d';
	const post = read('src', 'lib', 'posts', `${slug}.md`);
	const existingProsePost = path.join(root, 'src', 'lib', 'posts', 'four-fundamental-subspaces.md');
	const registry = read('src', 'lib', 'visualizations', 'registry.ts');
	const landing = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'VisualizationsLanding.svelte'
	);
	const lab = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'four-fundamental-subspaces',
		'FourFundamentalSubspacesLab.svelte'
	);
	const viewport = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'four-fundamental-subspaces',
		'DualSubspaceViewport.svelte'
	);
	const styles = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'four-fundamental-subspaces',
		'four-fundamental-subspaces.css'
	);
	const mathEngine = read('src', 'lib', 'visualizations', 'four-fundamental-subspaces', 'math.ts');
	const socialFile = path.join(root, 'static', 'images', 'visualizations', slug, 'social.png');
	const posterFile = path.join(root, 'static', 'images', 'visualizations', slug, 'poster.png');

	assert.ok(
		fs.existsSync(existingProsePost),
		'existing four-fundamental-subspaces.md must stay intact'
	);
	assert.match(post, /category: "Visualizations"/);
	assert.match(post, /published: true/);
	assert.match(post, /interactiveFirst: true/);
	assert.match(post, /immersiveLead: true/);
	assert.match(post, /<FourFundamentalSubspacesLab \/>/);
	assert.match(post, /<noscript>/);
	assert.match(post, /<TTS \/>/);
	assert.match(post, /10\.2307\/2324660/);
	assert.match(post, /\/blog\/mathematics\/four-fundamental-subspaces/);

	assert.match(registry, new RegExp(`'${slug}':\\s*\\{`));
	assert.match(registry, new RegExp(`href: '/blog/visualizations/${slug}'`));
	assert.match(
		registry,
		/subjects: \['Mathematics', 'Scientific Computing', 'Data Visualization'\]/
	);
	assert.match(
		landing,
		/'four-fundamental-subspaces-3d':\s*\n?\s*visualizationSummaries\['four-fundamental-subspaces-3d'\]\.subjects/
	);

	assert.match(lab, /article-breakout not-prose/);
	assert.doesNotMatch(lab, /document\.documentElement|<svelte:head>|<svelte:window[^>]+onkeydown/);
	assert.match(styles, /^\.ffs-shell\s*\{/m);

	// Strict client-only Three.js boundary & deterministic math engine
	assert.match(viewport, /supportsWebGL\(\)/);
	assert.match(viewport, /await import\([\s\S]*four-fundamental-subspaces\/renderer/);
	assert.doesNotMatch(viewport, /^\s*import\s+.*from ['"]three['"]/m);
	assert.doesNotMatch(mathEngine, /Math\.random\s*\(/);

	const pngDimensions = (file) => {
		const header = fs.readFileSync(file).subarray(0, 24);
		assert.deepEqual(Array.from(header.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
		return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
	};
	assert.ok(fs.existsSync(socialFile), 'missing social.png');
	assert.ok(fs.existsSync(posterFile), 'missing poster.png');
	assert.deepEqual(pngDimensions(socialFile), { width: 1200, height: 630 });
	assert.deepEqual(pngDimensions(posterFile), { width: 1200, height: 630 });
	assert.ok(fs.statSync(socialFile).size < 750 * 1024, 'social.png exceeds 750 KiB');
	assert.ok(fs.statSync(posterFile).size < 750 * 1024, 'poster.png exceeds 750 KiB');
});

test('The Room That Remembers Every Clap is a native, client-gated 2D FDTD acoustic wavefield and Web Audio convolution exhibit', () => {
	const slug = 'the-room-that-remembers-every-clap';
	const post = read('src', 'lib', 'posts', `${slug}.md`);
	const registry = read('src', 'lib', 'visualizations', 'registry.ts');
	const landing = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'VisualizationsLanding.svelte'
	);
	const chamber = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'acoustic-wavefield',
		'AcousticWavefieldChamber.svelte'
	);
	const viewport = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'acoustic-wavefield',
		'WavefieldViewport.svelte'
	);
	const styles = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'acoustic-wavefield',
		'acoustic-wavefield.css'
	);
	const solver = read('src', 'lib', 'visualizations', 'acoustic-wavefield', 'solver.ts');
	const metrics = read('src', 'lib', 'visualizations', 'acoustic-wavefield', 'metrics.ts');
	const audio = read('src', 'lib', 'visualizations', 'acoustic-wavefield', 'audio.ts');
	const worker = read(
		'src',
		'lib',
		'visualizations',
		'acoustic-wavefield',
		'rir-capture.worker.ts'
	);
	const socialFile = path.join(
		root,
		'static',
		'images',
		'visualizations',
		'acoustic-wavefield',
		'social.png'
	);
	const posterFile = path.join(
		root,
		'static',
		'images',
		'visualizations',
		'acoustic-wavefield',
		'poster.png'
	);

	assert.match(post, /category: "Visualizations"/);
	assert.match(post, /published: true/);
	assert.match(post, /interactiveFirst: true/);
	assert.match(post, /immersiveLead: true/);
	assert.match(post, /<AcousticWavefieldChamber \/>/);
	assert.match(post, /<noscript>/);
	assert.match(post, /<TTS \/>/);
	assert.match(post, /10\.1121\/1\.1909343/);

	assert.match(registry, new RegExp(`'${slug}':\\s*\\{`));
	assert.match(registry, new RegExp(`href: '/blog/visualizations/${slug}'`));
	assert.match(
		registry,
		/subjects: \['Physics', 'Design', 'Scientific Computing', 'Generative Art'\]/
	);
	assert.match(
		landing,
		/'the-room-that-remembers-every-clap':\s*\n?\s*visualizationSummaries\['the-room-that-remembers-every-clap'\]\.subjects/
	);

	assert.match(chamber, /article-breakout not-prose/);
	assert.match(chamber, /data-tts-exclude/);
	assert.doesNotMatch(
		chamber,
		/document\.documentElement\.(?:classList|setAttribute|style|dataset\s*=)|<svelte:head>|<svelte:window[^>]+onkeydown/
	);
	assert.match(styles, /^\.awc-shell\s*\{/m);

	// Client-only WebGL & Web Audio boundaries + calibrated convolver + deterministic physics
	assert.match(viewport, /supportsWebGL\(\)/);
	assert.match(viewport, /import\('\.\/webgl-renderer'\)/);
	assert.match(audio, /convolver\.normalize\s*=\s*false/);
	assert.doesNotMatch(solver, /Math\.random\s*\(/);
	assert.doesNotMatch(metrics, /Math\.random\s*\(/);
	assert.match(worker, /runSynchronousRirCapture/);

	const pngDimensions = (file) => {
		const header = fs.readFileSync(file).subarray(0, 24);
		assert.deepEqual(Array.from(header.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
		return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
	};
	assert.ok(fs.existsSync(socialFile), 'missing acoustic-wavefield social.png');
	assert.ok(fs.existsSync(posterFile), 'missing acoustic-wavefield poster.png');
	assert.deepEqual(pngDimensions(socialFile), { width: 1200, height: 630 });
	assert.deepEqual(pngDimensions(posterFile), { width: 1200, height: 630 });
	assert.ok(fs.statSync(socialFile).size < 750 * 1024, 'social.png exceeds 750 KiB');
	assert.ok(fs.statSync(posterFile).size < 750 * 1024, 'poster.png exceeds 750 KiB');
});

test('Color Field Studio and its companion essay follow the published studio, asset, and determinism contract', () => {
	const slug = 'color-field-painting-color-edges-and-space';
	const post = read('src', 'lib', 'posts', `${slug}.md`);
	const registry = read('src', 'lib', 'visualizations', 'registry.ts');
	const landing = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'VisualizationsLanding.svelte'
	);
	const studio = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'color-field-studio',
		'ColorFieldStudio.svelte'
	);
	const launch = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'color-field-studio',
		'ColorFieldArticleLaunch.svelte'
	);
	const pageTs = read('src', 'routes', 'tools', 'color-field-studio', '+page.ts');
	const layout = read('src', 'routes', '+layout.svelte');
	const routeBiomes = read('src', 'lib', 'motion', 'route-biomes.ts');

	// 1. Companion essay frontmatter, embeds, opening plates before first ##, editorial rubric, and deep links
	assert.match(post, /title: "Color Field Painting — Color, Edges, and Space"/);
	assert.match(post, /category: "Visualizations"/);
	assert.match(post, /published: true/);
	assert.match(post, /mediaReviewed: true/);
	assert.match(post, /interactiveFirst: true/);
	assert.match(post, /thumbnail: "\/images\/visualizations\/color-field-studio\/social\.png"/);
	assert.match(post, /thumbnailAlt:\s*"[^"]+"/);
	assert.match(
		post,
		/import ColorFieldArticleLaunch from '\$lib\/components\/visualizations\/color-field-studio\/ColorFieldArticleLaunch\.svelte';/
	);
	assert.match(post, /<ColorFieldArticleLaunch \/>/);
	assert.match(post, /<TTS \/>/);

	const sharpPlate = '/images/visualizations/color-field-studio/example-two-areas-sharp.png';
	const softPlate =
		'/images/visualizations/color-field-studio/example-two-areas-soft-translucent.png';
	const sharpIndex = post.indexOf(sharpPlate);
	const softIndex = post.indexOf(softPlate);
	const firstHeadingIndex = post.indexOf('\n## ');
	assert.ok(sharpIndex > -1, 'essay missing sharp opening plate');
	assert.ok(softIndex > -1, 'essay missing soft translucent opening plate');
	assert.ok(firstHeadingIndex > -1, 'essay missing ## section heading');
	assert.ok(sharpIndex < softIndex, 'sharp opening plate must precede soft translucent plate');
	assert.ok(
		softIndex < firstHeadingIndex,
		'both opening two-area plates must appear before the first ## heading'
	);

	assert.match(post, /Mark Rothko/i);
	assert.match(post, /Helen Frankenthaler/i);
	assert.match(post, /edge mask/i);
	assert.match(post, /transparent|transparency|glaze/i);
	assert.match(post, /scale/i);
	assert.match(post, /adjacen/i);

	const deepLinks = post.match(/\/tools\/color-field-studio\?[^\s)]+/g) ?? [];
	assert.ok(deepLinks.length >= 2, 'essay must provide >= 2 /tools/color-field-studio? deep links');

	// 2. Registry & VisualizationsLanding integration
	assert.match(registry, new RegExp(`'${slug}':\\s*\\{`));
	assert.match(registry, new RegExp(`href: '/blog/visualizations/${slug}'`));
	assert.match(registry, /poster: '\/images\/visualizations\/color-field-studio\/social\.png'/);
	assert.match(
		registry,
		/subjects: \['Generative Art', 'Design', 'Algorithms', 'Computer Science'\]/
	);
	assert.match(
		landing,
		/'color-field-painting-color-edges-and-space':\s*\n?\s*visualizationSummaries\['color-field-painting-color-edges-and-space'\]\.subjects/
	);
	assert.match(landing, /resolve\('\/tools\/color-field-studio'\)/);
	assert.match(landing, /src="\/images\/visualizations\/color-field-studio\/social\.png"/);

	// 3. Engine purity & M2 studio boundaries
	const engineFiles = [
		'types.ts',
		'prng.ts',
		'studies.ts',
		'fields.ts',
		'timeline.ts',
		'surface.ts',
		'state.ts',
		'export.ts'
	];
	for (const file of engineFiles) {
		const src = read('src', 'lib', 'visualizations', 'color-field-studio', file);
		assert.doesNotMatch(src, /from ['"]svelte/, `${file} must not import svelte`);
		assert.doesNotMatch(src, /Math\.random\s*\(/, `${file} must remain deterministic`);
	}
	assert.match(studio, /setContext\('color-field-studio-embedded-article',\s*true\)/);
	assert.match(studio, /import\.meta\.glob/);
	assert.doesNotMatch(
		studio,
		/document\.documentElement\.(?:classList|setAttribute|style|dataset\s*=)/
	);
	assert.match(launch, /getContext<boolean>\('color-field-studio-embedded-article'\)/);
	assert.match(launch, /resolve\('\/tools\/color-field-studio'\)/);
	assert.match(pageTs, /immersivePainting:\s*true/);
	assert.match(pageTs, /prerender\s*=\s*true/);
	assert.match(layout, /'\/tools\/color-field-studio'/);
	assert.match(routeBiomes, /color-field-studio/);

	// 4. Static assets & assets.json manifest verification
	const assetDir = path.join(root, 'static', 'images', 'visualizations', 'color-field-studio');
	const pngDimensions = (file) => {
		const header = fs.readFileSync(file).subarray(0, 24);
		assert.deepEqual(Array.from(header.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
		return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
	};
	const manifestPath = path.join(assetDir, 'assets.json');
	assert.ok(fs.existsSync(manifestPath), 'missing color-field-studio assets.json');
	const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
	assert.equal(typeof manifest.sourceHash, 'string');
	assert.ok(manifest.sourceHash.length > 0, 'assets.json sourceHash must be non-empty');
	assert.ok(Array.isArray(manifest.assets) && manifest.assets.length === 6);

	const expectedDims = {
		'social.png': { width: 1200, height: 630 },
		'example-two-areas-sharp.png': { width: 960, height: 640 },
		'example-two-areas-soft-translucent.png': { width: 960, height: 640 },
		'example-frankenthaler-layers.png': { width: 960, height: 640 },
		'example-scale-compact.png': { width: 960, height: 640 },
		'example-scale-expanded.png': { width: 960, height: 640 }
	};
	for (const entry of manifest.assets) {
		const filePath = path.join(assetDir, entry.file);
		assert.ok(fs.existsSync(filePath), `missing asset ${entry.file}`);
		assert.deepEqual(pngDimensions(filePath), expectedDims[entry.file]);
		assert.ok(fs.statSync(filePath).size < 750 * 1024, `${entry.file} exceeds 750 KiB`);
	}

	// 5. Tier 5 Contract Hardening: manifest schema, truecolor PNG IHDR, metric monotonicity, editorial non-emotion rule & UI purity
	assert.equal(manifest.generatorVersion, 1);
	assert.ok(typeof manifest.curatedSeed === 'number' && manifest.curatedSeed > 0);
	assert.deepEqual(Object.keys(manifest.curatedStudySeeds).sort(), [
		'cobalt-veil',
		'frankenthaler-wash',
		'ochre-horizon',
		'rothko-nocturne',
		'terra-stillness'
	]);

	const manifestById = new Map(manifest.assets.map((entry) => [entry.id, entry]));
	for (const entry of manifest.assets) {
		const filePath = path.join(assetDir, entry.file);
		const colorType = fs.readFileSync(filePath)[25];
		assert.ok(
			colorType === 2 || colorType === 6,
			`${entry.file} must be non-indexed truecolor PNG (IHDR colorType 2 or 6, got ${colorType})`
		);
		assert.ok(
			typeof entry.studioUrl === 'string' &&
				entry.studioUrl.startsWith('/tools/color-field-studio?'),
			`${entry.file} studioUrl must target /tools/color-field-studio?`
		);
	}

	const sharpEntry = manifestById.get('two-areas-sharp');
	const softEntry = manifestById.get('two-areas-soft-translucent');
	assert.ok(
		sharpEntry.metrics.meanBoundaryGradient > softEntry.metrics.meanBoundaryGradient,
		'sharp opening plate must have higher boundary gradient than soft translucent plate'
	);
	assert.ok(
		softEntry.metrics.canvasWeaveVisibility > sharpEntry.metrics.canvasWeaveVisibility,
		'soft translucent opening plate must reveal more canvas weave than sharp plate'
	);

	const compactEntry = manifestById.get('scale-compact');
	const expandedEntry = manifestById.get('scale-expanded');
	assert.ok(
		expandedEntry.metrics.paintedCoveragePct > compactEntry.metrics.paintedCoveragePct,
		'expanded scale plate must have higher painted coverage than compact scale plate'
	);

	assert.match(
		post,
		/does \*\*not\*\* assign universal emotional meanings|without assigning universal emotions|no fixed emotional/i
	);
	assert.match(post, /soak-stain/i);
	assert.doesNotMatch(
		studio,
		/Math\.random\s*\(/,
		'ColorFieldStudio.svelte must remain deterministic'
	);
	const pageSvelte = read('src', 'routes', 'tools', 'color-field-studio', '+page.svelte');
	assert.doesNotMatch(
		pageSvelte,
		/document\.documentElement\.(?:classList|setAttribute|style|dataset\s*=)/
	);
});

test('The Vortex Street Chamber follows the published exhibit, staggered MAC solver, and determinism contract', () => {
	const slug = 'the-vortex-street-chamber';
	const post = read('src', 'lib', 'posts', `${slug}.md`);
	const registry = read('src', 'lib', 'visualizations', 'registry.ts');
	const landing = read(
		'src',
		'lib',
		'components',
		'visualizations',
		'VisualizationsLanding.svelte'
	);
	const instrument = read(
		'src',
		'lib',
		'components',
		'visualizations',
		slug,
		'VortexStreetInstrument.svelte'
	);
	const app = read('src', 'lib', 'components', 'visualizations', slug, 'VortexStreetApp.svelte');

	assert.match(post, /title: "The Vortex Street Chamber"/);
	assert.match(post, /date: "2026-11-29"/);
	assert.match(post, /dateModified: "2026-11-29"/);
	assert.match(post, /category: "Visualizations"/);
	assert.match(post, /published: true/);
	assert.match(post, /interactiveFirst: true/);
	assert.match(post, /immersiveLead: true/);
	assert.match(post, /mediaReviewed: true/);
	assert.match(
		post,
		/thumbnail: "\/images\/visualizations\/the-vortex-street-chamber\/social\.png"/
	);
	assert.match(post, /<VortexStreetInstrument \/>/);
	assert.match(post, /<TTS \/>/);

	assert.match(registry, /'the-vortex-street-chamber':\s*\{/);
	assert.match(registry, /href: '\/blog\/visualizations\/the-vortex-street-chamber'/);
	assert.match(
		registry,
		/poster: '\/images\/visualizations\/the-vortex-street-chamber\/social\.png'/
	);
	assert.doesNotMatch(registry, /import\('\.\/the-vortex-street-chamber/);
	assert.match(
		landing,
		/'the-vortex-street-chamber':\s*\n?\s*visualizationSummaries\['the-vortex-street-chamber'\]\.subjects/
	);

	// Solver purity: zero svelte imports, zero Math.random(), no schema.ts
	const modelDir = path.join(root, 'src', 'lib', 'visualizations', slug);
	assert.equal(fs.existsSync(path.join(modelDir, 'schema.ts')), false);
	for (const file of [
		'types.ts',
		'prng.ts',
		'obstacles.ts',
		'presets.ts',
		'solver.ts',
		'diagnostics.ts',
		'render.ts'
	]) {
		const src = read('src', 'lib', 'visualizations', slug, file);
		assert.doesNotMatch(src, /from ['"]svelte/, `${file} must not import svelte`);
		assert.doesNotMatch(src, /Math\.random\s*\(/, `${file} must remain deterministic`);
	}

	// SSR shell discoverability, fallback, reduced motion, lifecycle & scoping invariants
	assert.match(instrument, /resolve\('\/resume'\)/);
	assert.match(instrument, /Published <time datetime="2026-11-29">/);
	assert.match(instrument, /Updated <time datetime="2026-11-29">/);
	assert.match(instrument, /data-tts-exclude/);
	assert.match(instrument, /not-prose/);
	assert.match(instrument, /import\('\.\/VortexStreetApp\.svelte'\)/);
	assert.match(app, /prefers-reduced-motion: reduce/);
	assert.match(app, /IntersectionObserver/);
	assert.match(app, /visibilitychange/);
	assert.doesNotMatch(
		app,
		/document\.documentElement\.(?:classList|setAttribute|style|dataset\s*=)/
	);

	// Asset budgets: 1200x630 truecolor PNG strictly under 750 KiB
	const socialFile = path.join(root, 'static', 'images', 'visualizations', slug, 'social.png');
	const posterFile = path.join(root, 'static', 'images', 'visualizations', slug, 'poster.png');
	const pngDimensions = (file) => {
		const header = fs.readFileSync(file).subarray(0, 24);
		assert.deepEqual(Array.from(header.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
		return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
	};
	assert.ok(fs.existsSync(socialFile));
	assert.ok(fs.existsSync(posterFile));
	assert.deepEqual(pngDimensions(socialFile), { width: 1200, height: 630 });
	assert.deepEqual(pngDimensions(posterFile), { width: 1200, height: 630 });
	assert.ok(fs.statSync(socialFile).size < 750 * 1024, 'social.png exceeds 750 KiB');
	assert.ok(fs.statSync(posterFile).size < 750 * 1024, 'poster.png exceeds 750 KiB');
});
