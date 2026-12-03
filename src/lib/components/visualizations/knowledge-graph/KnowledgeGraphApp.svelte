<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import './styles.css';
	import DocumentUploader from './DocumentUploader.svelte';
	import GraphControls from './GraphControls.svelte';
	import GraphVisualizer from './GraphVisualizer.svelte';
	import NodeDetailsPanel from './NodeDetailsPanel.svelte';
	import ExportManagerMenu from './ExportManagerMenu.svelte';
	import EmbedIntegrationModal from './EmbedIntegrationModal.svelte';
	import {
		DEFAULT_GENERATION_OPTIONS,
		ENTITY_CATEGORIES,
		type EntityCategory,
		type GenerationOptions,
		type GenerationProgress,
		type GraphLayoutMode,
		type KnowledgeGraphResult
	} from '$lib/visualizations/knowledge-graph/types';
	import { computeDocumentMetrics } from '$lib/visualizations/knowledge-graph/textProcessor';
	import { generateKnowledgeGraph } from '$lib/visualizations/knowledge-graph/knowledgeGraphGenerator';
	import {
		DEFAULT_SAMPLE_DOCUMENT,
		SAMPLE_DOCUMENTS
	} from '$lib/visualizations/knowledge-graph/samples';
	import type {
		WorkerRequestMessage,
		WorkerResponseMessage
	} from '$lib/visualizations/knowledge-graph/graph.worker';

	interface Props {
		embedMode?: boolean;
		initialTheme?: 'dark' | 'light';
		initialSampleId?: string;
		hideInputByDefault?: boolean;
		showBackLink?: boolean;
	}

	let {
		embedMode = false,
		initialTheme = 'dark',
		initialSampleId = DEFAULT_SAMPLE_DOCUMENT.id,
		hideInputByDefault = false,
		showBackLink = true
	}: Props = $props();

	const initialSample = $derived(
		SAMPLE_DOCUMENTS.find((s) => s.id === initialSampleId) ?? DEFAULT_SAMPLE_DOCUMENT
	);

	let rootEl: HTMLElement;
	let uploaderRef: DocumentUploader | undefined;
	let visualizerRef: GraphVisualizer | undefined;

	let theme = $state<'dark' | 'light'>('dark');
	let text = $state(DEFAULT_SAMPLE_DOCUMENT.text);
	let fileName = $state(DEFAULT_SAMPLE_DOCUMENT.fileName);
	let activeSampleId = $state<string | null>(DEFAULT_SAMPLE_DOCUMENT.id);
	let options = $state<GenerationOptions>({ ...DEFAULT_GENERATION_OPTIONS });

	let result = $state.raw<KnowledgeGraphResult | null>(null);
	let busy = $state(false);
	let progress = $state<GenerationProgress | null>(null);
	let error = $state<string | null>(null);

	let searchQuery = $state('');
	let activeCategories = $state<Set<EntityCategory>>(new Set(ENTITY_CATEGORIES));
	let hiddenRelationTypes = $state<Set<string>>(new Set());
	let activeClusterId = $state<number | null>(null);
	let layout = $state<GraphLayoutMode>('force');
	let showEdgeLabels = $state(true);
	let showClusterHulls = $state(true);

	let selectedNodeId = $state<string | null>(null);
	let selectedEdgeId = $state<string | null>(null);
	let leftCollapsed = $state(false);
	let rightCollapsed = $state(false);
	let mobileTab = $state<'document' | 'graph' | 'inspector'>('graph');
	let isFullscreen = $state(false);
	let embedModalOpen = $state(false);
	let originUrl = $state('https://www.suvroghosh.in');

	let fitTrigger = $state(0);
	let resetTrigger = $state(0);
	let focusNodeRequest = $state<{ nodeId: string; serial: number } | null>(null);

	let worker: Worker | null = null;
	let activeJobId = 0;
	let workerReady = false;
	let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

	const metrics = $derived(computeDocumentMetrics(text, fileName));

	const visibleNodes = $derived.by(() => {
		if (!result) return [];
		return result.nodes.filter((n) => {
			if (!activeCategories.has(n.category)) return false;
			if (activeClusterId !== null && n.clusterId !== activeClusterId) return false;
			return true;
		});
	});

	const visibleNodeIdSet = $derived(new Set(visibleNodes.map((n) => n.id)));

	const visibleEdges = $derived.by(() => {
		if (!result) return [];
		return result.edges.filter(
			(e) =>
				visibleNodeIdSet.has(e.source) &&
				visibleNodeIdSet.has(e.target) &&
				!hiddenRelationTypes.has(e.type)
		);
	});

	const selectedNode = $derived(
		selectedNodeId && result ? (result.nodes.find((n) => n.id === selectedNodeId) ?? null) : null
	);

	const selectedEdge = $derived(
		selectedEdgeId && result ? (result.edges.find((e) => e.id === selectedEdgeId) ?? null) : null
	);

	function clearFallbackTimer() {
		if (fallbackTimer !== null) {
			clearTimeout(fallbackTimer);
			fallbackTimer = null;
		}
	}

	function ensureWorker(): Worker | null {
		if (typeof Worker === 'undefined') return null;
		if (worker) return worker;
		try {
			worker = new Worker(
				new URL('../../../visualizations/knowledge-graph/graph.worker.ts', import.meta.url),
				{ type: 'module' }
			);
			worker.onmessage = (event: MessageEvent<WorkerResponseMessage>) => {
				workerReady = true;
				clearFallbackTimer();
				const msg = event.data;
				if (msg.jobId !== activeJobId) return;
				if (msg.kind === 'progress') {
					progress = msg.progress;
				} else if (msg.kind === 'result') {
					result = msg.result;
					busy = false;
					progress = null;
					error = null;
					selectedNodeId = null;
					selectedEdgeId = null;
					activeClusterId = null;
					activeCategories = new Set(ENTITY_CATEGORIES);
					hiddenRelationTypes = new Set();
					mobileTab = 'graph';
				} else if (msg.kind === 'error') {
					busy = false;
					progress = null;
					error = msg.error;
				}
			};
			const fallbackOnError = () => {
				clearFallbackTimer();
				worker?.terminate();
				worker = null;
				workerReady = false;
				if (busy) runSynchronously();
			};
			worker.onerror = fallbackOnError;
			worker.onmessageerror = fallbackOnError;
			return worker;
		} catch {
			return null;
		}
	}

	function runSynchronously() {
		try {
			const generated = generateKnowledgeGraph(text, fileName, options, (p) => {
				progress = p;
			});
			result = generated;
			busy = false;
			progress = null;
			error = null;
			selectedNodeId = null;
			selectedEdgeId = null;
			activeClusterId = null;
			activeCategories = new Set(ENTITY_CATEGORIES);
			hiddenRelationTypes = new Set();
			mobileTab = 'graph';
		} catch (err) {
			busy = false;
			progress = null;
			error = err instanceof Error ? err.message : 'Unable to generate knowledge graph.';
		}
	}

	function triggerGenerate() {
		error = null;
		busy = true;
		progress = {
			stage: 'validating',
			percent: 8,
			message: 'Preparing plain-text document…'
		};

		const jobId = ++activeJobId;
		clearFallbackTimer();
		const w = ensureWorker();
		if (w) {
			const request: WorkerRequestMessage = {
				jobId,
				text,
				fileName,
				options: { ...options }
			};
			if (!workerReady) {
				fallbackTimer = setTimeout(() => {
					if (busy && activeJobId === jobId && !workerReady) {
						worker?.terminate();
						worker = null;
						runSynchronously();
					}
				}, 3000);
			}
			w.postMessage(request);
		} else {
			runSynchronously();
		}
	}

	function handleTextChange(nextText: string, nextFileName?: string) {
		text = nextText;
		if (nextFileName) {
			fileName = nextFileName;
		} else if (activeSampleId !== null) {
			fileName = 'pasted-document.txt';
		}
		activeSampleId = null;
		error = null;
	}

	function handleSelectSample(sampleId: string) {
		const sample = SAMPLE_DOCUMENTS.find((s) => s.id === sampleId);
		if (!sample) return;
		activeSampleId = sample.id;
		text = sample.text;
		fileName = sample.fileName;
		error = null;
		triggerGenerate();
	}

	function handleClear() {
		text = '';
		fileName = 'pasted-document.txt';
		activeSampleId = null;
		result = null;
		selectedNodeId = null;
		selectedEdgeId = null;
		error = null;
	}

	function handleSelectNode(nodeId: string | null) {
		selectedNodeId = nodeId;
		selectedEdgeId = null;
		if (nodeId) {
			if (rightCollapsed) rightCollapsed = false;
			focusNodeRequest = {
				nodeId,
				serial: (focusNodeRequest?.serial ?? 0) + 1
			};
			if (typeof window !== 'undefined' && window.innerWidth <= 880) {
				mobileTab = 'inspector';
			}
		}
	}

	function handleSelectEdge(edgeId: string | null) {
		selectedEdgeId = edgeId;
		selectedNodeId = null;
		if (edgeId) {
			if (rightCollapsed) rightCollapsed = false;
			if (typeof window !== 'undefined' && window.innerWidth <= 880) {
				mobileTab = 'inspector';
			}
		}
	}

	function toggleCategory(cat: EntityCategory) {
		activeCategories = activeCategories.has(cat)
			? new Set([...activeCategories].filter((c) => c !== cat))
			: new Set([...activeCategories, cat]);
	}

	function toggleRelationType(relType: string) {
		hiddenRelationTypes = hiddenRelationTypes.has(relType)
			? new Set([...hiddenRelationTypes].filter((r) => r !== relType))
			: new Set([...hiddenRelationTypes, relType]);
	}

	function handleResetView() {
		searchQuery = '';
		activeCategories = new Set(ENTITY_CATEGORIES);
		hiddenRelationTypes = new Set();
		activeClusterId = null;
		selectedNodeId = null;
		selectedEdgeId = null;
		resetTrigger += 1;
	}

	async function toggleFullscreen() {
		if (typeof document === 'undefined' || !rootEl) return;
		try {
			if (!document.fullscreenElement) {
				await rootEl.requestFullscreen();
			} else {
				await document.exitFullscreen();
			}
		} catch {
			// Fullscreen unavailable in restricted iframe
		}
	}

	onMount(() => {
		theme = initialTheme;
		leftCollapsed = hideInputByDefault;
		text = initialSample.text;
		fileName = initialSample.fileName;
		activeSampleId = initialSample.id;

		if (typeof window !== 'undefined') {
			originUrl = window.location.origin;

			// Support embed query parameters (?theme=light&sample=...&panel=collapsed)
			if (embedMode) {
				const params = new URLSearchParams(window.location.search);
				const qTheme = params.get('theme');
				if (qTheme === 'light' || qTheme === 'dark') theme = qTheme;
				if (params.get('panel') === 'collapsed') leftCollapsed = true;
				const qSample = params.get('sample');
				if (qSample) {
					const found = SAMPLE_DOCUMENTS.find((s) => s.id === qSample);
					if (found) {
						text = found.text;
						fileName = found.fileName;
						activeSampleId = found.id;
					}
				}
			}

			const onFsChange = () => {
				isFullscreen = Boolean(document.fullscreenElement);
			};
			document.addEventListener('fullscreenchange', onFsChange);

			// Allow same-origin parent page to pass text into an embedded instance via postMessage
			const onMessage = (event: MessageEvent) => {
				if (event.origin !== window.location.origin) return;
				const data = event.data as { type?: string; text?: string; fileName?: string } | null;
				if (data?.type === 'skg:load-text' && typeof data.text === 'string' && data.text.trim()) {
					handleTextChange(
						data.text,
						typeof data.fileName === 'string' ? data.fileName : 'embedded.txt'
					);
					triggerGenerate();
				}
			};
			window.addEventListener('message', onMessage);

			// Live-process the initial sample TXT through the real SelfGraph pipeline
			triggerGenerate();

			return () => {
				document.removeEventListener('fullscreenchange', onFsChange);
				window.removeEventListener('message', onMessage);
			};
		}
	});

	onDestroy(() => {
		clearFallbackTimer();
		worker?.terminate();
		worker = null;
	});
</script>

<section
	bind:this={rootEl}
	class="skg-root"
	data-skg-theme={theme}
	data-skg-embed={embedMode ? 'true' : 'false'}
	aria-label="Knowledge Graph Studio"
>
	<header class="skg-header">
		<div class="skg-brand">
			<div class="skg-logo-mark" aria-hidden="true">
				<svg
					width="19"
					height="19"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
				>
					<circle cx="6" cy="6" r="2.7" />
					<circle cx="18" cy="7" r="2.7" />
					<circle cx="12" cy="18" r="2.7" />
					<line x1="8.3" y1="6.3" x2="15.3" y2="6.8" />
					<line x1="7.4" y1="8.3" x2="10.7" y2="15.6" />
					<line x1="16.7" y1="9.3" x2="13.3" y2="15.6" />
				</svg>
			</div>
			<div class="skg-brand-text">
				{#if embedMode}
					<p class="skg-brand-title">SelfGraph Studio</p>
				{:else}
					<h1 class="skg-brand-title">SelfGraph Studio</h1>
				{/if}
				<p class="skg-brand-sub">
					TXT-to-Knowledge-Graph · 100% Browser-Local · Powered by SelfGraph Core
				</p>
			</div>
		</div>

		<div class="skg-header-actions">
			{#if !embedMode && showBackLink}
				<a href={resolve('/blog/apps')} class="skg-btn skg-btn-ghost"> ← Apps </a>
			{/if}

			<button
				type="button"
				class="skg-btn skg-btn-primary"
				onclick={() => {
					if (leftCollapsed) leftCollapsed = false;
					mobileTab = 'document';
					uploaderRef?.openFilePicker();
				}}
			>
				Upload TXT
			</button>

			<button
				type="button"
				class="skg-btn skg-desktop-only"
				aria-pressed={!leftCollapsed}
				onclick={() => (leftCollapsed = !leftCollapsed)}
				title="Show or hide document input panel"
			>
				{leftCollapsed ? 'Show Input' : 'Input'}
			</button>

			<button
				type="button"
				class="skg-btn skg-desktop-only"
				aria-pressed={!rightCollapsed}
				onclick={() => (rightCollapsed = !rightCollapsed)}
				title="Show or hide node details inspector"
			>
				{rightCollapsed ? 'Show Details' : 'Details'}
			</button>

			<ExportManagerMenu
				{result}
				{visibleNodes}
				{visibleEdges}
				getSvgSnapshot={() => visualizerRef?.exportSvgString() ?? ''}
			/>

			{#if !embedMode}
				<button type="button" class="skg-btn" onclick={() => (embedModalOpen = true)}>
					Embed
				</button>
			{/if}

			<button
				type="button"
				class="skg-btn skg-btn-icon"
				onclick={() => (theme = theme === 'dark' ? 'light' : 'dark')}
				aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
				title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
			>
				{#if theme === 'dark'}
					☀
				{:else}
					☾
				{/if}
			</button>

			<button
				type="button"
				class="skg-btn skg-btn-icon"
				onclick={toggleFullscreen}
				aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
				title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
			>
				{isFullscreen ? '⤢' : '⛶'}
			</button>
		</div>
	</header>

	<!-- Mobile Panel Switcher -->
	<div class="skg-mobile-tabs" role="tablist" aria-label="Workspace sections">
		<button
			type="button"
			role="tab"
			class="skg-mobile-tab"
			aria-selected={mobileTab === 'document'}
			onclick={() => (mobileTab = 'document')}
		>
			Document
		</button>
		<button
			type="button"
			role="tab"
			class="skg-mobile-tab"
			aria-selected={mobileTab === 'graph'}
			onclick={() => (mobileTab = 'graph')}
		>
			Graph ({visibleNodes.length})
		</button>
		<button
			type="button"
			role="tab"
			class="skg-mobile-tab"
			aria-selected={mobileTab === 'inspector'}
			onclick={() => (mobileTab = 'inspector')}
		>
			Details
		</button>
	</div>

	<div
		class="skg-workspace"
		data-left-collapsed={leftCollapsed ? 'true' : 'false'}
		data-right-collapsed={rightCollapsed ? 'true' : 'false'}
		data-mobile-tab={mobileTab}
	>
		<aside class="skg-pane skg-pane-left" aria-label="Document input panel">
			<DocumentUploader
				bind:this={uploaderRef}
				{text}
				{fileName}
				{metrics}
				samples={SAMPLE_DOCUMENTS}
				{activeSampleId}
				{options}
				{busy}
				{progress}
				{error}
				warnings={result?.warnings ?? []}
				onTextChange={handleTextChange}
				onSelectSample={handleSelectSample}
				onClear={handleClear}
				onOptionsChange={(next) => (options = next)}
				onGenerate={triggerGenerate}
			/>
		</aside>

		<div class="skg-center-stage">
			<GraphControls
				{theme}
				{searchQuery}
				nodes={result?.nodes ?? []}
				clusters={result?.clusters ?? []}
				categoryCounts={result?.stats.categoryCounts ?? {
					Person: 0,
					Organization: 0,
					Technology: 0,
					Concept: 0,
					Location: 0,
					Event: 0,
					Topic: 0,
					Entity: 0
				}}
				relationTypeCounts={result?.stats.relationTypeCounts ?? {}}
				{activeCategories}
				{hiddenRelationTypes}
				{activeClusterId}
				{layout}
				{showEdgeLabels}
				{showClusterHulls}
				onSearchChange={(q) => (searchQuery = q)}
				onSelectNode={(id) => handleSelectNode(id)}
				onToggleCategory={toggleCategory}
				onResetCategories={() => (activeCategories = new Set(ENTITY_CATEGORIES))}
				onToggleRelationType={toggleRelationType}
				onSetHiddenRelations={(next) => (hiddenRelationTypes = next)}
				onSelectCluster={(cid) => {
					activeClusterId = cid;
					fitTrigger += 1;
				}}
				onLayoutChange={(next) => (layout = next)}
				onToggleEdgeLabels={() => (showEdgeLabels = !showEdgeLabels)}
				onToggleClusterHulls={() => (showClusterHulls = !showClusterHulls)}
				onFitView={() => (fitTrigger += 1)}
				onResetView={handleResetView}
			/>

			<GraphVisualizer
				bind:this={visualizerRef}
				{theme}
				{busy}
				nodes={visibleNodes}
				edges={visibleEdges}
				clusters={result?.clusters ?? []}
				{layout}
				{selectedNodeId}
				{selectedEdgeId}
				{searchQuery}
				{showEdgeLabels}
				{showClusterHulls}
				{fitTrigger}
				{resetTrigger}
				{focusNodeRequest}
				onSelectNode={handleSelectNode}
				onSelectEdge={handleSelectEdge}
			/>
		</div>

		<aside class="skg-pane skg-pane-right" aria-label="Node details panel">
			<NodeDetailsPanel
				{theme}
				{result}
				{selectedNode}
				{selectedEdge}
				onSelectNode={(id) => handleSelectNode(id)}
				onSelectEdge={handleSelectEdge}
				onClearSelection={() => {
					selectedNodeId = null;
					selectedEdgeId = null;
				}}
				onSelectCluster={(cid) => {
					activeClusterId = cid;
					fitTrigger += 1;
				}}
			/>
		</aside>
	</div>

	<EmbedIntegrationModal
		open={embedModalOpen}
		{originUrl}
		onClose={() => (embedModalOpen = false)}
	/>
</section>

<style>
	@media (max-width: 880px) {
		.skg-desktop-only {
			display: none;
		}
	}
</style>
