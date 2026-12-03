<script lang="ts">
	import type {
		EntityCategory,
		KnowledgeEdge,
		KnowledgeGraphResult,
		KnowledgeNode
	} from '$lib/visualizations/knowledge-graph/types';
	import {
		CATEGORY_SPECS,
		formatRelationLabel
	} from '$lib/visualizations/knowledge-graph/selfgraph/schema';

	interface Props {
		theme: 'dark' | 'light';
		result: KnowledgeGraphResult | null;
		selectedNode: KnowledgeNode | null;
		selectedEdge: KnowledgeEdge | null;
		onSelectNode: (nodeId: string) => void;
		onSelectEdge: (edgeId: string | null) => void;
		onClearSelection: () => void;
		onSelectCluster: (clusterId: number | null) => void;
	}

	let {
		theme,
		result,
		selectedNode,
		selectedEdge,
		onSelectNode,
		onSelectEdge,
		onClearSelection,
		onSelectCluster
	}: Props = $props();

	let copiedId = $state(false);

	const nodeById = $derived(new Map((result?.nodes ?? []).map((n) => [n.id, n])));

	const outgoingEdges = $derived(
		selectedNode && result ? result.edges.filter((e) => e.source === selectedNode.id) : []
	);

	const incomingEdges = $derived(
		selectedNode && result ? result.edges.filter((e) => e.target === selectedNode.id) : []
	);

	const relatedNodes = $derived.by(() => {
		if (!selectedNode || !result) return [];
		const directIds = new Set<string>([
			...outgoingEdges.map((e) => e.target),
			...incomingEdges.map((e) => e.source)
		]);
		const sameCluster = result.nodes.filter(
			(n) =>
				n.id !== selectedNode.id && (directIds.has(n.id) || n.clusterId === selectedNode.clusterId)
		);
		return sameCluster
			.sort((a, b) => {
				const aDirect = directIds.has(a.id) ? 1 : 0;
				const bDirect = directIds.has(b.id) ? 1 : 0;
				return bDirect - aDirect || b.degree - a.degree;
			})
			.slice(0, 12);
	});

	const topHubs = $derived(
		result
			? [...result.nodes]
					.sort((a, b) => b.degree - a.degree || b.mentionCount - a.mentionCount)
					.slice(0, 8)
			: []
	);

	function colorFor(cat: EntityCategory): string {
		return theme === 'dark' ? CATEGORY_SPECS[cat].darkColor : CATEGORY_SPECS[cat].lightColor;
	}

	function badgeBgFor(cat: EntityCategory): string {
		return theme === 'dark' ? CATEGORY_SPECS[cat].badgeBgDark : CATEGORY_SPECS[cat].badgeBgLight;
	}

	function splitHighlight(
		quote: string,
		terms: readonly string[]
	): Array<{ text: string; hit: boolean }> {
		const validTerms = terms
			.map((t) => t.trim())
			.filter((t) => t.length >= 2)
			.sort((a, b) => b.length - a.length);
		if (validTerms.length === 0) return [{ text: quote, hit: false }];
		const escaped = validTerms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
		const regex = new RegExp(`(${escaped})`, 'gi');
		return quote
			.split(regex)
			.filter((part) => part.length > 0)
			.map((part, idx) => ({ text: part, hit: idx % 2 === 1 }));
	}

	async function copyCanonicalId(id: string) {
		try {
			await navigator.clipboard.writeText(id);
			copiedId = true;
			setTimeout(() => (copiedId = false), 1500);
		} catch {
			// Clipboard unavailable
		}
	}
</script>

<div class="skg-pane-scroll" aria-label="Node and Graph Inspector">
	{#if selectedNode}
		<div class="skg-inspector-head">
			<span class="skg-section-title">Entity Details</span>
			<button type="button" class="skg-btn skg-btn-sm skg-btn-ghost" onclick={onClearSelection}>
				Overview
			</button>
		</div>

		<div class="skg-card">
			<div class="skg-badge-row">
				<span
					class="skg-cat-badge"
					style={`color: ${colorFor(selectedNode.category)}; background: ${badgeBgFor(selectedNode.category)}; border-color: ${colorFor(selectedNode.category)};`}
				>
					{selectedNode.category}
				</span>
				<button
					type="button"
					class="skg-pill skg-cluster-btn"
					onclick={() => onSelectCluster(selectedNode.clusterId)}
					title="Filter graph to this community cluster"
				>
					{selectedNode.clusterLabel}
				</button>
			</div>

			<h2 class="skg-entity-title">{selectedNode.name}</h2>

			<div class="skg-id-row">
				<code class="skg-id-code skg-mono">{selectedNode.id}</code>
				<button
					type="button"
					class="skg-copy-id"
					onclick={() => copyCanonicalId(selectedNode.id)}
					title="Copy SelfGraph canonical entity ID"
				>
					{copiedId ? 'Copied' : 'Copy ID'}
				</button>
			</div>

			{#if selectedNode.description}
				<p class="skg-entity-desc">{selectedNode.description}</p>
			{:else}
				<p class="skg-entity-desc skg-muted">
					Mentioned in the source document; inspect supporting excerpts below.
				</p>
			{/if}

			{#if selectedNode.aliases.length > 0}
				<div class="skg-aliases">
					<span class="skg-sub-label">Merged aliases (SelfGraph DefaultResolver):</span>
					<div class="skg-chip-strip">
						{#each selectedNode.aliases as alias (alias)}
							<span class="skg-pill">{alias}</span>
						{/each}
					</div>
				</div>
			{/if}

			<div class="skg-metrics-grid">
				<div class="skg-stat-box">
					<span class="skg-stat-label">Mentions</span>
					<span class="skg-stat-value">{selectedNode.mentionCount}</span>
				</div>
				<div class="skg-stat-box">
					<span class="skg-stat-label">Incoming</span>
					<span class="skg-stat-value">{selectedNode.inDegree}</span>
				</div>
				<div class="skg-stat-box">
					<span class="skg-stat-label">Outgoing</span>
					<span class="skg-stat-value">{selectedNode.outDegree}</span>
				</div>
				<div class="skg-stat-box">
					<span class="skg-stat-label">Centrality</span>
					<span class="skg-stat-value">{Math.round(selectedNode.importance * 100)}%</span>
				</div>
			</div>
		</div>

		<section class="skg-card" aria-label="Outgoing relationships">
			<h3 class="skg-section-title">Outgoing Relationships ({outgoingEdges.length})</h3>
			{#if outgoingEdges.length === 0}
				<p class="skg-empty-note">No outgoing relationships for this entity.</p>
			{:else}
				<div class="skg-rel-stack">
					{#each outgoingEdges as edge (edge.id)}
						{@const target = nodeById.get(edge.target)}
						{#if target}
							<div class="skg-rel-item">
								<div class="skg-rel-top">
									<button
										type="button"
										class="skg-rel-type-pill"
										onclick={() => onSelectEdge(edge.id)}
										title="Inspect relationship evidence"
									>
										→ {formatRelationLabel(edge.type)}
									</button>
									<button type="button" class="skg-rel-btn" onclick={() => onSelectNode(target.id)}>
										<span class="skg-dot" style={`background: ${colorFor(target.category)};`}
										></span>
										{target.name}
									</button>
								</div>
								{#if edge.evidence[0]?.quote}
									<p class="skg-rel-quote">“{edge.evidence[0].quote}”</p>
								{/if}
							</div>
						{/if}
					{/each}
				</div>
			{/if}
		</section>

		<section class="skg-card" aria-label="Incoming relationships">
			<h3 class="skg-section-title">Incoming Relationships ({incomingEdges.length})</h3>
			{#if incomingEdges.length === 0}
				<p class="skg-empty-note">No incoming relationships for this entity.</p>
			{:else}
				<div class="skg-rel-stack">
					{#each incomingEdges as edge (edge.id)}
						{@const source = nodeById.get(edge.source)}
						{#if source}
							<div class="skg-rel-item">
								<div class="skg-rel-top">
									<button type="button" class="skg-rel-btn" onclick={() => onSelectNode(source.id)}>
										<span class="skg-dot" style={`background: ${colorFor(source.category)};`}
										></span>
										{source.name}
									</button>
									<button
										type="button"
										class="skg-rel-type-pill"
										onclick={() => onSelectEdge(edge.id)}
										title="Inspect relationship evidence"
									>
										{formatRelationLabel(edge.type)} →
									</button>
								</div>
								{#if edge.evidence[0]?.quote}
									<p class="skg-rel-quote">“{edge.evidence[0].quote}”</p>
								{/if}
							</div>
						{/if}
					{/each}
				</div>
			{/if}
		</section>

		{#if relatedNodes.length > 0}
			<section class="skg-card" aria-label="Related entities">
				<h3 class="skg-section-title">Related Entities</h3>
				<div class="skg-chip-strip">
					{#each relatedNodes as relNode (relNode.id)}
						<button
							type="button"
							class="skg-filter-chip"
							data-active="true"
							onclick={() => onSelectNode(relNode.id)}
						>
							<span class="skg-dot" style={`background: ${colorFor(relNode.category)};`}></span>
							<span>{relNode.name}</span>
						</button>
					{/each}
				</div>
			</section>
		{/if}

		<section class="skg-card" aria-label="Source text excerpts">
			<h3 class="skg-section-title">Source-Text Excerpts ({selectedNode.evidence.length})</h3>
			{#if selectedNode.evidence.length === 0}
				<p class="skg-empty-note">No verbatim excerpts recorded.</p>
			{:else}
				<div class="skg-excerpt-list">
					{#each selectedNode.evidence as ev, idx (ev.id ?? idx)}
						<div class="skg-excerpt-wrap">
							{#if ev.section || ev.start_offset !== null}
								<div class="skg-excerpt-meta">
									{#if ev.section}
										<span>{ev.section}</span>
									{/if}
									{#if ev.start_offset !== null && ev.end_offset !== null}
										<span class="skg-mono">chars {ev.start_offset}–{ev.end_offset}</span>
									{/if}
								</div>
							{/if}
							<blockquote class="skg-excerpt">
								{#each splitHighlight( ev.quote, [selectedNode.name, ...selectedNode.aliases] ) as part, pIdx (pIdx)}
									{#if part.hit}
										<mark>{part.text}</mark>
									{:else}
										{part.text}
									{/if}
								{/each}
							</blockquote>
						</div>
					{/each}
				</div>
			{/if}
		</section>
	{:else if selectedEdge}
		{@const source = nodeById.get(selectedEdge.source)}
		{@const target = nodeById.get(selectedEdge.target)}
		<div class="skg-inspector-head">
			<span class="skg-section-title">Relationship Evidence</span>
			<button type="button" class="skg-btn skg-btn-sm skg-btn-ghost" onclick={onClearSelection}>
				Overview
			</button>
		</div>

		<div class="skg-card">
			<div class="skg-edge-endpoints">
				{#if source}
					<button type="button" class="skg-rel-btn" onclick={() => onSelectNode(source.id)}>
						<span class="skg-dot" style={`background: ${colorFor(source.category)};`}></span>
						{source.name}
					</button>
				{/if}
				<span class="skg-rel-type-pill">{selectedEdge.type}</span>
				{#if target}
					<button type="button" class="skg-rel-btn" onclick={() => onSelectNode(target.id)}>
						<span class="skg-dot" style={`background: ${colorFor(target.category)};`}></span>
						{target.name}
					</button>
				{/if}
			</div>

			<div class="skg-metrics-grid">
				<div class="skg-stat-box">
					<span class="skg-stat-label">Occurrences</span>
					<span class="skg-stat-value">{selectedEdge.weight}</span>
				</div>
				<div class="skg-stat-box">
					<span class="skg-stat-label">Confidence</span>
					<span class="skg-stat-value">{Math.round(selectedEdge.confidence * 100)}%</span>
				</div>
			</div>

			<div class="skg-excerpt-list">
				{#each selectedEdge.evidence as ev, idx (ev.id ?? idx)}
					<div class="skg-excerpt-wrap">
						{#if ev.start_offset !== null && ev.end_offset !== null}
							<div class="skg-excerpt-meta">
								<span>{ev.section ?? 'Supporting sentence'}</span>
								<span class="skg-mono">chars {ev.start_offset}–{ev.end_offset}</span>
							</div>
						{/if}
						<blockquote class="skg-excerpt">
							{#each splitHighlight( ev.quote, [source?.name ?? '', target?.name ?? ''] ) as part, pIdx (pIdx)}
								{#if part.hit}
									<mark>{part.text}</mark>
								{:else}
									{part.text}
								{/if}
							{/each}
						</blockquote>
					</div>
				{/each}
			</div>
		</div>
	{:else if result}
		<div class="skg-inspector-head">
			<span class="skg-section-title">Graph Overview</span>
			<span class="skg-pill skg-mono">{result.stats.processingMs} ms</span>
		</div>

		<div class="skg-card">
			<p class="skg-overview-hint">
				Click any node or edge in the graph to inspect entity definitions, incoming and outgoing
				relationships, and verbatim source excerpts.
			</p>
			<div class="skg-metrics-grid">
				<div class="skg-stat-box">
					<span class="skg-stat-label">Nodes</span>
					<span class="skg-stat-value">{result.stats.displayedNodes}</span>
				</div>
				<div class="skg-stat-box">
					<span class="skg-stat-label">Relations</span>
					<span class="skg-stat-value">{result.stats.displayedEdges}</span>
				</div>
				<div class="skg-stat-box">
					<span class="skg-stat-label">Clusters</span>
					<span class="skg-stat-value">{result.stats.clusterCount}</span>
				</div>
				<div class="skg-stat-box">
					<span class="skg-stat-label">Merged Dupes</span>
					<span class="skg-stat-value">{result.stats.mergedDuplicates}</span>
				</div>
			</div>
			<div class="skg-pipeline-meta">
				<span>Engine: <strong>SelfGraph Core</strong> ({result.extractorTier})</span>
				<span>Chunks: <strong>{result.stats.chunkCount}</strong></span>
				<span class="skg-mono" title={result.sourceVersion}
					>Version: {result.sourceVersion.slice(0, 14)}…</span
				>
			</div>
		</div>

		{#if topHubs.length > 0}
			<section class="skg-card" aria-label="Key hub entities">
				<h3 class="skg-section-title">Key Hub Concepts</h3>
				<div class="skg-hub-list">
					{#each topHubs as hub (hub.id)}
						<button type="button" class="skg-hub-row" onclick={() => onSelectNode(hub.id)}>
							<span class="skg-hit-left">
								<span class="skg-dot" style={`background: ${colorFor(hub.category)};`}></span>
								<span class="skg-hub-name">{hub.name}</span>
							</span>
							<span class="skg-pill skg-mono">{hub.degree} links</span>
						</button>
					{/each}
				</div>
			</section>
		{/if}

		{#if result.clusters.length > 0}
			<section class="skg-card" aria-label="Detected communities">
				<h3 class="skg-section-title">Communities (Louvain)</h3>
				<div class="skg-hub-list">
					{#each result.clusters as cluster (cluster.id)}
						<button type="button" class="skg-hub-row" onclick={() => onSelectCluster(cluster.id)}>
							<span class="skg-hit-left">
								<span class="skg-dot" style={`background: ${cluster.color};`}></span>
								<span class="skg-hub-name">{cluster.label}</span>
							</span>
							<span class="skg-pill skg-mono">{cluster.nodeIds.length}</span>
						</button>
					{/each}
				</div>
			</section>
		{/if}

		{#if result.merges.length > 0}
			<section class="skg-card" aria-label="SelfGraph deduplication merges">
				<h3 class="skg-section-title">SelfGraph Deduplication ({result.merges.length})</h3>
				<div class="skg-merge-list">
					{#each result.merges.slice(0, 8) as m (m.id)}
						{@const survivor = nodeById.get(m.survivor_id)}
						<div class="skg-merge-row">
							<span class="skg-mono">“{m.absorbed_name}”</span>
							<span>→</span>
							{#if survivor}
								<button type="button" class="skg-rel-btn" onclick={() => onSelectNode(survivor.id)}>
									{survivor.name}
								</button>
							{:else}
								<span class="skg-mono">{m.survivor_id}</span>
							{/if}
							<span class="skg-pill">{m.reason}</span>
						</div>
					{/each}
				</div>
			</section>
		{/if}
	{:else}
		<div class="skg-card">
			<h2 class="skg-section-title">Inspector Ready</h2>
			<p class="skg-overview-hint">
				Upload a <code>.txt</code> file or paste text in the left panel and click
				<strong>Generate Knowledge Graph</strong> to explore entities, relationships, and source excerpts.
			</p>
		</div>
	{/if}
</div>

<style>
	.skg-inspector-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}
	.skg-badge-row {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-wrap: wrap;
	}
	.skg-cat-badge {
		display: inline-flex;
		align-items: center;
		padding: 2px 9px;
		border-radius: 999px;
		border: 1px solid;
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.03em;
	}
	.skg-cluster-btn {
		cursor: pointer;
	}
	.skg-cluster-btn:hover {
		border-color: var(--skg-accent);
		color: var(--skg-ink);
	}
	.skg-entity-title {
		margin: 2px 0 0;
		font-size: 18px;
		line-height: 1.25;
		font-weight: 750;
		letter-spacing: -0.02em;
	}
	.skg-id-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 6px;
		padding: 5px 8px;
		border-radius: 7px;
		background: var(--skg-bg-input);
		border: 1px solid var(--skg-border);
	}
	.skg-id-code {
		font-size: 11px;
		color: var(--skg-ink-muted);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.skg-copy-id {
		border: 0;
		background: transparent;
		color: var(--skg-accent);
		font-size: 11px;
		font-weight: 600;
		cursor: pointer;
		flex-shrink: 0;
	}
	.skg-entity-desc {
		margin: 0;
		font-size: 12.5px;
		line-height: 1.55;
		color: var(--skg-ink);
	}
	.skg-muted,
	.skg-empty-note,
	.skg-overview-hint {
		margin: 0;
		font-size: 12px;
		color: var(--skg-ink-muted);
	}
	.skg-sub-label {
		display: block;
		font-size: 11px;
		color: var(--skg-ink-faint);
		margin-bottom: 5px;
	}
	.skg-metrics-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 6px;
	}
	.skg-rel-stack,
	.skg-excerpt-list,
	.skg-hub-list,
	.skg-merge-list {
		display: flex;
		flex-direction: column;
		gap: 7px;
	}
	.skg-rel-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 6px;
		flex-wrap: wrap;
	}
	.skg-rel-type-pill {
		display: inline-flex;
		align-items: center;
		padding: 2px 7px;
		border-radius: 6px;
		border: 1px solid var(--skg-border);
		background: var(--skg-accent-soft);
		color: var(--skg-accent);
		font-size: 11px;
		font-weight: 700;
		text-transform: lowercase;
		cursor: pointer;
	}
	.skg-rel-quote {
		margin: 0;
		font-size: 11.5px;
		color: var(--skg-ink-faint);
		line-height: 1.4;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.skg-excerpt-wrap {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.skg-excerpt-meta {
		display: flex;
		justify-content: space-between;
		gap: 6px;
		font-size: 10.5px;
		color: var(--skg-ink-faint);
	}
	.skg-edge-endpoints {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}
	.skg-pipeline-meta {
		display: flex;
		flex-direction: column;
		gap: 3px;
		font-size: 11.5px;
		color: var(--skg-ink-muted);
		padding-top: 6px;
		border-top: 1px solid var(--skg-border);
	}
	.skg-hub-row {
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 6px 8px;
		border-radius: 8px;
		border: 1px solid var(--skg-border);
		background: var(--skg-bg-input);
		cursor: pointer;
		text-align: left;
		font-size: 12.5px;
	}
	.skg-hub-row:hover {
		border-color: var(--skg-accent);
	}
	.skg-hit-left {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		min-width: 0;
	}
	.skg-hub-name {
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.skg-merge-row {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 5px;
		font-size: 11.5px;
		color: var(--skg-ink-muted);
		padding: 5px 7px;
		border-radius: 7px;
		background: var(--skg-bg-input);
	}
</style>
