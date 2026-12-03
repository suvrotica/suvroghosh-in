<script lang="ts">
	import type {
		KnowledgeEdge,
		KnowledgeGraphResult,
		KnowledgeNode
	} from '$lib/visualizations/knowledge-graph/types';
	import {
		buildExportPayload,
		type ExportFormat
	} from '$lib/visualizations/knowledge-graph/exportManager';

	interface Props {
		result: KnowledgeGraphResult | null;
		visibleNodes: readonly KnowledgeNode[];
		visibleEdges: readonly KnowledgeEdge[];
		getSvgSnapshot: () => string;
	}

	let { result, visibleNodes, visibleEdges, getSvgSnapshot }: Props = $props();

	let open = $state(false);
	let feedback = $state<string | null>(null);

	function triggerDownload(fileName: string, content: string, mimeType: string) {
		const blob = new Blob([content], { type: mimeType });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = fileName;
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}

	function handleExport(format: ExportFormat) {
		if (!result) return;
		if (format === 'svg') {
			const svg = getSvgSnapshot();
			if (!svg) return;
			triggerDownload(
				`${result.document.sourceId || 'knowledge-graph'}.svg`,
				svg,
				'image/svg+xml;charset=utf-8'
			);
			feedback = 'Downloaded SVG';
		} else {
			const payload = buildExportPayload(format, result, visibleNodes, visibleEdges);
			triggerDownload(payload.fileName, payload.content, payload.mimeType);
			feedback = `Downloaded ${payload.fileName}`;
		}
		open = false;
		setTimeout(() => (feedback = null), 2400);
	}

	async function copySelfGraphFacts() {
		if (!result) return;
		const payload = buildExportPayload('selfgraph-facts', result, visibleNodes, visibleEdges);
		try {
			await navigator.clipboard.writeText(payload.content);
			feedback = 'Copied SelfGraph Facts JSON';
			open = false;
			setTimeout(() => (feedback = null), 2400);
		} catch {
			handleExport('selfgraph-facts');
		}
	}

	const OPTIONS: readonly {
		format: ExportFormat;
		title: string;
		ext: string;
		desc: string;
	}[] = [
		{
			format: 'selfgraph-facts',
			title: 'SelfGraph Facts JSON',
			ext: '.selfgraph.json',
			desc: 'Compatible with hydra-db/selfgraph insert.facts()'
		},
		{
			format: 'graphml',
			title: 'GraphML XML',
			ext: '.graphml',
			desc: 'Open in Gephi, Cytoscape, yEd, or NetworkX'
		},
		{
			format: 'graph-json',
			title: 'Full Graph JSON',
			ext: '.graph.json',
			desc: 'Filtered nodes, edges, clusters, metrics & excerpts'
		},
		{
			format: 'mermaid',
			title: 'Mermaid Flowchart',
			ext: '.mmd',
			desc: 'Paste into Markdown docs or GitHub'
		},
		{
			format: 'dot',
			title: 'Graphviz DOT',
			ext: '.dot',
			desc: 'Render with dot / neato / sfdp'
		},
		{
			format: 'obsidian',
			title: 'Obsidian Vault Bundle',
			ext: '.obsidian.json',
			desc: 'SelfGraph-format Markdown notes with [[wikilinks]]'
		},
		{
			format: 'svg',
			title: 'Vector Snapshot',
			ext: '.svg',
			desc: 'Scalable SVG rendering of the current view'
		}
	];
</script>

<div class="skg-popover-wrap">
	<button
		type="button"
		class="skg-btn"
		aria-expanded={open}
		aria-haspopup="menu"
		disabled={!result || visibleNodes.length === 0}
		onclick={() => (open = !open)}
	>
		<svg
			width="14"
			height="14"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			aria-hidden="true"
		>
			<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
			<polyline points="7 10 12 15 17 10" />
			<line x1="12" y1="15" x2="12" y2="3" />
		</svg>
		<span>{feedback ?? 'Export'}</span>
	</button>

	{#if open && result}
		<div class="skg-popover skg-export-popover" role="menu" aria-label="Export knowledge graph">
			{#each OPTIONS as opt (opt.format)}
				<button
					type="button"
					class="skg-popover-item skg-export-item"
					role="menuitem"
					onclick={() => handleExport(opt.format)}
				>
					<span class="skg-exp-main">
						<strong>{opt.title}</strong>
						<span class="skg-exp-desc">{opt.desc}</span>
					</span>
					<span class="skg-pill skg-mono">{opt.ext}</span>
				</button>
			{/each}
			<div class="skg-exp-divider"></div>
			<button type="button" class="skg-popover-item" role="menuitem" onclick={copySelfGraphFacts}>
				<span>Copy SelfGraph Facts JSON to clipboard</span>
			</button>
		</div>
	{/if}
</div>

<style>
	.skg-export-popover {
		min-width: 310px;
	}
	.skg-export-item {
		align-items: flex-start;
	}
	.skg-exp-main {
		display: flex;
		flex-direction: column;
		gap: 1px;
	}
	.skg-exp-desc {
		font-size: 11px;
		color: var(--skg-ink-faint);
	}
	.skg-exp-divider {
		height: 1px;
		background: var(--skg-border);
		margin: 4px 0;
	}
</style>
