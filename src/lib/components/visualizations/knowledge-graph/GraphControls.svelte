<script lang="ts">
	import {
		ENTITY_CATEGORIES,
		type EntityCategory,
		type GraphLayoutMode,
		type KnowledgeCluster,
		type KnowledgeNode
	} from '$lib/visualizations/knowledge-graph/types';
	import {
		CATEGORY_SPECS,
		formatRelationLabel
	} from '$lib/visualizations/knowledge-graph/selfgraph/schema';

	interface Props {
		theme: 'dark' | 'light';
		searchQuery: string;
		nodes: readonly KnowledgeNode[];
		clusters: readonly KnowledgeCluster[];
		categoryCounts: Readonly<Record<EntityCategory, number>>;
		relationTypeCounts: Readonly<Record<string, number>>;
		activeCategories: ReadonlySet<EntityCategory>;
		hiddenRelationTypes: ReadonlySet<string>;
		activeClusterId: number | null;
		layout: GraphLayoutMode;
		showEdgeLabels: boolean;
		showClusterHulls: boolean;
		onSearchChange: (q: string) => void;
		onSelectNode: (nodeId: string) => void;
		onToggleCategory: (category: EntityCategory) => void;
		onResetCategories: () => void;
		onToggleRelationType: (relType: string) => void;
		onSetHiddenRelations: (hidden: Set<string>) => void;
		onSelectCluster: (clusterId: number | null) => void;
		onLayoutChange: (layout: GraphLayoutMode) => void;
		onToggleEdgeLabels: () => void;
		onToggleClusterHulls: () => void;
		onFitView: () => void;
		onResetView: () => void;
	}

	let {
		theme,
		searchQuery,
		nodes,
		clusters,
		categoryCounts,
		relationTypeCounts,
		activeCategories,
		hiddenRelationTypes,
		activeClusterId,
		layout,
		showEdgeLabels,
		showClusterHulls,
		onSearchChange,
		onSelectNode,
		onToggleCategory,
		onResetCategories,
		onToggleRelationType,
		onSetHiddenRelations,
		onSelectCluster,
		onLayoutChange,
		onToggleEdgeLabels,
		onToggleClusterHulls,
		onFitView,
		onResetView
	}: Props = $props();

	let searchFocused = $state(false);
	let showRelMenu = $state(false);

	const presentCategories = $derived(
		ENTITY_CATEGORIES.filter((cat) => (categoryCounts[cat] ?? 0) > 0)
	);

	const relationEntries = $derived(
		Object.entries(relationTypeCounts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
	);

	const searchMatches = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		if (!q) return [];
		return nodes
			.filter(
				(n) =>
					n.name.toLowerCase().includes(q) ||
					n.category.toLowerCase().includes(q) ||
					n.aliases.some((a) => a.toLowerCase().includes(q))
			)
			.slice(0, 12);
	});

	function colorFor(cat: EntityCategory): string {
		return theme === 'dark' ? CATEGORY_SPECS[cat].darkColor : CATEGORY_SPECS[cat].lightColor;
	}

	const LAYOUTS: readonly { id: GraphLayoutMode; label: string }[] = [
		{ id: 'force', label: 'Force' },
		{ id: 'radial-clusters', label: 'Clusters' },
		{ id: 'concentric', label: 'Concentric' },
		{ id: 'hierarchical', label: 'Hierarchy' }
	];
</script>

<div class="skg-controls-bar" aria-label="Knowledge Graph Controls">
	<div class="skg-controls-row">
		<div class="skg-search-box">
			<svg
				class="skg-search-icon"
				width="14"
				height="14"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				aria-hidden="true"
			>
				<circle cx="11" cy="11" r="8" />
				<line x1="21" y1="21" x2="16.65" y2="16.65" />
			</svg>
			<input
				type="search"
				class="skg-search-input"
				placeholder="Search nodes, aliases, categories…"
				aria-label="Search nodes by name"
				value={searchQuery}
				onfocus={() => (searchFocused = true)}
				onblur={() => setTimeout(() => (searchFocused = false), 150)}
				oninput={(e) => onSearchChange((e.currentTarget as HTMLInputElement).value)}
				onkeydown={(e) => {
					if (e.key === 'Enter' && searchMatches.length > 0) {
						e.preventDefault();
						onSelectNode(searchMatches[0]!.id);
						searchFocused = false;
					}
				}}
			/>

			{#if searchFocused && searchQuery.trim()}
				<div class="skg-search-dropdown" role="listbox" aria-label="Matching nodes">
					{#if searchMatches.length === 0}
						<div class="skg-empty-search">No matching nodes found</div>
					{:else}
						{#each searchMatches as hit (hit.id)}
							<button
								type="button"
								class="skg-search-hit"
								role="option"
								aria-selected="false"
								onmousedown={() => {
									onSelectNode(hit.id);
									searchFocused = false;
								}}
							>
								<span class="skg-hit-left">
									<span class="skg-dot" style={`background: ${colorFor(hit.category)};`}></span>
									<span>{hit.name}</span>
								</span>
								<span class="skg-hit-meta">{hit.category}</span>
							</button>
						{/each}
					{/if}
				</div>
			{/if}
		</div>

		<div class="skg-layout-pills" role="group" aria-label="Graph layout">
			{#each LAYOUTS as item (item.id)}
				<button
					type="button"
					class="skg-layout-btn"
					aria-pressed={layout === item.id}
					onclick={() => onLayoutChange(item.id)}
				>
					{item.label}
				</button>
			{/each}
		</div>

		<div class="skg-popover-wrap">
			<button
				type="button"
				class="skg-btn skg-btn-sm"
				aria-expanded={showRelMenu}
				onclick={() => (showRelMenu = !showRelMenu)}
			>
				Relations
				{#if hiddenRelationTypes.size > 0}
					<span class="skg-count-badge">
						{relationEntries.length - hiddenRelationTypes.size}/{relationEntries.length}
					</span>
				{/if}
			</button>

			{#if showRelMenu}
				<div
					class="skg-popover skg-rel-popover"
					role="dialog"
					aria-label="Filter relationship types"
				>
					<div class="skg-rel-pop-head">
						<span class="skg-section-title">Relationship Types</span>
						<div class="skg-rel-pop-actions">
							<button
								type="button"
								class="skg-link-btn"
								onclick={() => onSetHiddenRelations(new Set())}
							>
								Show all
							</button>
							<button
								type="button"
								class="skg-link-btn"
								onclick={() => onSetHiddenRelations(new Set(['CO_OCCURS_WITH', 'RELATED_TO']))}
							>
								Semantic only
							</button>
						</div>
					</div>
					<div class="skg-rel-list">
						{#each relationEntries as [relType, count] (relType)}
							<label class="skg-rel-check">
								<input
									type="checkbox"
									checked={!hiddenRelationTypes.has(relType)}
									onchange={() => onToggleRelationType(relType)}
								/>
								<span class="skg-rel-name">{formatRelationLabel(relType)}</span>
								<span class="skg-mono skg-rel-count">{count}</span>
							</label>
						{/each}
					</div>
				</div>
			{/if}
		</div>

		<div class="skg-view-toggles">
			<button
				type="button"
				class="skg-btn skg-btn-sm"
				aria-pressed={showEdgeLabels}
				onclick={onToggleEdgeLabels}
				title="Show or hide relationship labels on edges"
			>
				Labels
			</button>
			<button
				type="button"
				class="skg-btn skg-btn-sm"
				aria-pressed={showClusterHulls}
				onclick={onToggleClusterHulls}
				title="Show or hide Louvain community hulls"
			>
				Hulls
			</button>
			<button
				type="button"
				class="skg-btn skg-btn-sm"
				onclick={onFitView}
				title="Fit the entire graph to the screen"
			>
				Fit
			</button>
			<button
				type="button"
				class="skg-btn skg-btn-sm"
				onclick={onResetView}
				title="Reset zoom, unpin dragged nodes, and clear filters"
			>
				Reset
			</button>
		</div>
	</div>

	{#if presentCategories.length > 0}
		<div class="skg-controls-row">
			<div class="skg-chip-strip" role="group" aria-label="Filter by entity category">
				{#each presentCategories as cat (cat)}
					{@const active = activeCategories.has(cat)}
					<button
						type="button"
						class="skg-filter-chip"
						data-active={active}
						style={`--chip-color: ${colorFor(cat)};`}
						aria-pressed={active}
						onclick={() => onToggleCategory(cat)}
					>
						<span class="skg-dot" style={`background: ${colorFor(cat)};`}></span>
						<span>{cat}</span>
						<span class="skg-chip-num">{categoryCounts[cat]}</span>
					</button>
				{/each}
				{#if activeCategories.size < ENTITY_CATEGORIES.length}
					<button type="button" class="skg-link-btn" onclick={onResetCategories}>
						All categories
					</button>
				{/if}
			</div>

			{#if clusters.length > 1}
				<div class="skg-cluster-select-wrap">
					<select
						class="skg-cluster-select"
						aria-label="Filter by community cluster"
						value={activeClusterId === null ? '' : String(activeClusterId)}
						onchange={(e) => {
							const raw = (e.currentTarget as HTMLSelectElement).value;
							onSelectCluster(raw === '' ? null : Number(raw));
						}}
					>
						<option value="">All clusters ({clusters.length})</option>
						{#each clusters as cluster (cluster.id)}
							<option value={String(cluster.id)}>
								{cluster.label} ({cluster.nodeIds.length})
							</option>
						{/each}
					</select>
				</div>
			{/if}
		</div>
	{/if}
</div>

<style>
	.skg-search-icon {
		position: absolute;
		left: 9px;
		top: 50%;
		transform: translateY(-50%);
		color: var(--skg-ink-faint);
		pointer-events: none;
	}
	.skg-empty-search {
		padding: 8px 10px;
		font-size: 12px;
		color: var(--skg-ink-faint);
	}
	.skg-hit-left {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		min-width: 0;
	}
	.skg-hit-meta {
		font-size: 11px;
		color: var(--skg-ink-faint);
	}
	.skg-layout-pills {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		padding: 2px;
		border-radius: 8px;
		background: var(--skg-bg-input);
		border: 1px solid var(--skg-border);
	}
	.skg-layout-btn {
		min-height: 26px;
		padding: 0 9px;
		border: 0;
		border-radius: 6px;
		background: transparent;
		color: var(--skg-ink-muted);
		font-size: 11.5px;
		font-weight: 600;
		cursor: pointer;
	}
	.skg-layout-btn[aria-pressed='true'] {
		background: var(--skg-accent-soft);
		color: var(--skg-accent);
	}
	.skg-view-toggles {
		display: flex;
		align-items: center;
		gap: 5px;
		margin-left: auto;
	}
	.skg-view-toggles button[aria-pressed='true'] {
		border-color: var(--skg-accent);
		color: var(--skg-accent);
		background: var(--skg-accent-soft);
	}
	.skg-count-badge {
		padding: 0 5px;
		border-radius: 999px;
		background: var(--skg-accent-soft);
		color: var(--skg-accent);
		font-size: 10.5px;
	}
	.skg-rel-popover {
		min-width: 265px;
		max-height: 320px;
		padding: 10px;
		gap: 8px;
	}
	.skg-rel-pop-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}
	.skg-rel-pop-actions {
		display: flex;
		gap: 8px;
	}
	.skg-link-btn {
		border: 0;
		background: transparent;
		color: var(--skg-accent);
		font-size: 11.5px;
		font-weight: 600;
		cursor: pointer;
		padding: 2px 4px;
	}
	.skg-link-btn:hover {
		text-decoration: underline;
	}
	.skg-rel-list {
		display: flex;
		flex-direction: column;
		gap: 4px;
		max-height: 240px;
		overflow-y: auto;
	}
	.skg-rel-check {
		display: flex;
		align-items: center;
		gap: 7px;
		padding: 4px 6px;
		border-radius: 6px;
		font-size: 12px;
		cursor: pointer;
	}
	.skg-rel-check:hover {
		background: var(--skg-bg-hover);
	}
	.skg-rel-name {
		flex: 1;
		text-transform: capitalize;
	}
	.skg-rel-count {
		font-size: 11px;
		color: var(--skg-ink-faint);
	}
	.skg-chip-num {
		font-size: 10.5px;
		color: var(--skg-ink-faint);
	}
	.skg-cluster-select-wrap {
		margin-left: auto;
	}
	.skg-cluster-select {
		min-height: 26px;
		padding: 0 8px;
		border-radius: 999px;
		border: 1px solid var(--skg-border);
		background: var(--skg-bg-card);
		color: var(--skg-ink);
		font-size: 11.5px;
		font-weight: 600;
	}
</style>
