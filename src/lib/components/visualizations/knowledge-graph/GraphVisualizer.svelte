<script lang="ts">
	/* eslint-disable svelte/prefer-svelte-reactivity -- local ephemeral Map/Set scratch containers inside derived & layout routines */
	import { onDestroy, onMount, untrack } from 'svelte';
	import * as d3 from 'd3';
	import type {
		EntityCategory,
		GraphLayoutMode,
		KnowledgeCluster,
		KnowledgeEdge,
		KnowledgeNode
	} from '$lib/visualizations/knowledge-graph/types';
	import {
		CATEGORY_SPECS,
		CLUSTER_PALETTE_DARK,
		CLUSTER_PALETTE_LIGHT
	} from '$lib/visualizations/knowledge-graph/selfgraph/schema';

	interface SimNode extends d3.SimulationNodeDatum {
		id: string;
		data: KnowledgeNode;
		radius: number;
		x: number;
		y: number;
		pinned?: boolean;
	}

	interface SimLink extends d3.SimulationLinkDatum<SimNode> {
		id: string;
		data: KnowledgeEdge;
		source: SimNode;
		target: SimNode;
		curveOffset: number;
	}

	interface HullOverlay {
		clusterId: number;
		label: string;
		color: string;
		path: string;
		labelX: number;
		labelY: number;
	}

	interface Props {
		theme: 'dark' | 'light';
		busy?: boolean;
		nodes: readonly KnowledgeNode[];
		edges: readonly KnowledgeEdge[];
		clusters: readonly KnowledgeCluster[];
		layout: GraphLayoutMode;
		selectedNodeId: string | null;
		selectedEdgeId: string | null;
		searchQuery: string;
		showEdgeLabels: boolean;
		showClusterHulls: boolean;
		fitTrigger: number;
		resetTrigger: number;
		focusNodeRequest: { nodeId: string; serial: number } | null;
		onSelectNode: (nodeId: string | null) => void;
		onSelectEdge: (edgeId: string | null) => void;
	}

	let {
		theme,
		busy = false,
		nodes,
		edges,
		clusters,
		layout,
		selectedNodeId,
		selectedEdgeId,
		searchQuery,
		showEdgeLabels,
		showClusterHulls,
		fitTrigger,
		resetTrigger,
		focusNodeRequest,
		onSelectNode,
		onSelectEdge
	}: Props = $props();

	let containerEl: HTMLDivElement;
	let svgEl: SVGSVGElement;
	let viewportEl: SVGGElement;

	let width = $state(920);
	let height = $state(640);
	let hoveredNodeId = $state<string | null>(null);
	let zoomScale = $state(1);

	let simNodes = $state.raw<SimNode[]>([]);
	let simLinks = $state.raw<SimLink[]>([]);
	let hulls = $state.raw<HullOverlay[]>([]);
	let renderVersion = $state(0);

	let simulation: d3.Simulation<SimNode, SimLink> | null = null;
	let zoomBehavior: d3.ZoomBehavior<SVGSVGElement, unknown> | null = null;
	let currentTransform = d3.zoomIdentity;
	let resizeObserver: ResizeObserver | null = null;
	let dragMoved = false;

	const activeFocusNodeId = $derived(selectedNodeId ?? hoveredNodeId);

	const neighborNodeIds = $derived.by(() => {
		const id = activeFocusNodeId;
		if (!id) return null;
		const set = new Set<string>([id]);
		for (const link of simLinks) {
			if (link.source.id === id) set.add(link.target.id);
			else if (link.target.id === id) set.add(link.source.id);
		}
		return set;
	});

	const searchMatchIds = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		if (!q) return null;
		const set = new Set<string>();
		for (const n of simNodes) {
			if (
				n.data.name.toLowerCase().includes(q) ||
				n.data.category.toLowerCase().includes(q) ||
				n.data.aliases.some((a) => a.toLowerCase().includes(q))
			) {
				set.add(n.id);
			}
		}
		return set;
	});

	function nodeRadius(node: KnowledgeNode): number {
		return Math.round(10 + Math.sqrt(Math.max(1, node.degree + 1)) * 3.6 + node.importance * 7);
	}

	function categoryColor(cat: EntityCategory): string {
		return theme === 'dark' ? CATEGORY_SPECS[cat].darkColor : CATEGORY_SPECS[cat].lightColor;
	}

	function clusterColor(clusterId: number): string {
		const palette = theme === 'dark' ? CLUSTER_PALETTE_DARK : CLUSTER_PALETTE_LIGHT;
		return palette[Math.abs(clusterId) % palette.length]!;
	}

	function computeClusterCenters(
		clusterList: readonly KnowledgeCluster[]
	): Map<number, { x: number; y: number }> {
		const map = new Map<number, { x: number; y: number }>();
		const count = Math.max(1, clusterList.length);
		const ringRadius = count <= 1 ? 0 : Math.min(360, 140 + count * 34);
		clusterList.forEach((cluster, index) => {
			const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
			map.set(cluster.id, {
				x: Math.cos(angle) * ringRadius,
				y: Math.sin(angle) * ringRadius
			});
		});
		return map;
	}

	function computeHulls(currentNodes: readonly SimNode[]): HullOverlay[] {
		if (!showClusterHulls || currentNodes.length === 0) return [];
		const grouped = new Map<number, SimNode[]>();
		for (const n of currentNodes) {
			const list = grouped.get(n.data.clusterId) ?? [];
			list.push(n);
			grouped.set(n.data.clusterId, list);
		}

		const clusterMeta = new Map(clusters.map((c) => [c.id, c]));
		const result: HullOverlay[] = [];

		for (const [cid, members] of grouped.entries()) {
			if (members.length < 2) continue;
			const pad = 34;
			const pts: [number, number][] = [];
			for (const m of members) {
				const r = m.radius + pad;
				// Sample octagon around each node so even 2-node clusters produce a smooth capsule hull
				for (let k = 0; k < 8; k++) {
					const a = (k / 8) * Math.PI * 2;
					pts.push([m.x + Math.cos(a) * r, m.y + Math.sin(a) * r]);
				}
			}
			const hull = d3.polygonHull(pts);
			if (!hull || hull.length < 3) continue;

			const lineGen = d3.line().curve(d3.curveCatmullRomClosed.alpha(0.6));
			const path = lineGen(hull) ?? '';
			const minY = Math.min(...hull.map((p) => p[1]));
			const avgX = d3.mean(members, (m) => m.x) ?? 0;
			const meta = clusterMeta.get(cid);

			result.push({
				clusterId: cid,
				label: meta?.label ?? `Cluster ${cid + 1}`,
				color: clusterColor(cid),
				path,
				labelX: avgX,
				labelY: minY - 10
			});
		}
		return result;
	}

	function assignGeometricLayout(
		list: SimNode[],
		links: SimLink[],
		mode: Exclude<GraphLayoutMode, 'force'>
	) {
		if (list.length === 0) return;

		if (mode === 'radial-clusters') {
			const centers = computeClusterCenters(clusters);
			const grouped = new Map<number, SimNode[]>();
			for (const n of list) {
				const arr = grouped.get(n.data.clusterId) ?? [];
				arr.push(n);
				grouped.set(n.data.clusterId, arr);
			}
			for (const [cid, members] of grouped.entries()) {
				const center = centers.get(cid) ?? { x: 0, y: 0 };
				members.sort(
					(a, b) => b.data.degree - a.data.degree || b.data.mentionCount - a.data.mentionCount
				);
				if (members.length === 1) {
					members[0]!.x = center.x;
					members[0]!.y = center.y;
				} else {
					members[0]!.x = center.x;
					members[0]!.y = center.y;
					const rest = members.slice(1);
					const orbit = Math.max(76, Math.min(185, 58 + rest.length * 14));
					rest.forEach((node, i) => {
						const angle = (i / rest.length) * Math.PI * 2 - Math.PI / 2;
						node.x = center.x + Math.cos(angle) * orbit;
						node.y = center.y + Math.sin(angle) * orbit;
					});
				}
			}
		} else if (mode === 'concentric') {
			const sorted = [...list].sort(
				(a, b) =>
					b.data.degree - a.data.degree ||
					b.data.importance - a.data.importance ||
					a.data.clusterId - b.data.clusterId
			);
			const rings: SimNode[][] = [];
			const capacities = [1, 8, 18, 32, 48, 80, 140];
			let cursor = 0;
			let ringIdx = 0;
			while (cursor < sorted.length) {
				const cap = capacities[ringIdx] ?? 160;
				const slice = sorted.slice(cursor, cursor + cap);
				slice.sort(
					(a, b) => a.data.clusterId - b.data.clusterId || a.data.name.localeCompare(b.data.name)
				);
				rings.push(slice);
				cursor += cap;
				ringIdx++;
			}
			rings.forEach((ring, rIdx) => {
				if (rIdx === 0 && ring.length === 1) {
					ring[0]!.x = 0;
					ring[0]!.y = 0;
					return;
				}
				const radius = rIdx * 135;
				ring.forEach((node, i) => {
					const angle = (i / ring.length) * Math.PI * 2 - Math.PI / 2;
					node.x = Math.cos(angle) * radius;
					node.y = Math.sin(angle) * radius;
				});
			});
		} else if (mode === 'hierarchical') {
			const adj = new Map<string, string[]>();
			for (const n of list) adj.set(n.id, []);
			for (const l of links) {
				adj.get(l.source.id)?.push(l.target.id);
			}
			const sorted = [...list].sort(
				(a, b) => b.data.outDegree - a.data.outDegree || b.data.degree - a.data.degree
			);
			const levelOf = new Map<string, number>();
			const queue: string[] = [];

			for (const seed of sorted) {
				if (levelOf.has(seed.id)) continue;
				levelOf.set(seed.id, 0);
				queue.push(seed.id);
				while (queue.length > 0) {
					const curr = queue.shift()!;
					const lvl = levelOf.get(curr) ?? 0;
					for (const next of adj.get(curr) ?? []) {
						if (!levelOf.has(next)) {
							levelOf.set(next, Math.min(6, lvl + 1));
							queue.push(next);
						}
					}
				}
			}

			const tiers = new Map<number, SimNode[]>();
			for (const n of list) {
				const lvl = levelOf.get(n.id) ?? 0;
				const arr = tiers.get(lvl) ?? [];
				arr.push(n);
				tiers.set(lvl, arr);
			}
			const orderedLevels = [...tiers.keys()].sort((a, b) => a - b);
			const yStep = 145;
			const startY = -((orderedLevels.length - 1) * yStep) / 2;
			orderedLevels.forEach((lvl, rowIdx) => {
				const row = tiers.get(lvl)!;
				row.sort((a, b) => a.data.clusterId - b.data.clusterId || b.data.degree - a.data.degree);
				const xStep = Math.max(118, Math.min(180, 1200 / Math.max(1, row.length)));
				const startX = -((row.length - 1) * xStep) / 2;
				row.forEach((node, colIdx) => {
					node.x = startX + colIdx * xStep;
					node.y = startY + rowIdx * yStep;
				});
			});
		}

		for (const n of list) {
			n.fx = undefined;
			n.fy = undefined;
			n.pinned = false;
		}
	}

	function rebuildGraph(
		nodeList: readonly KnowledgeNode[],
		edgeList: readonly KnowledgeEdge[],
		mode: GraphLayoutMode
	) {
		simulation?.stop();
		simulation = null;

		const prevPos = new Map(simNodes.map((n) => [n.id, { x: n.x, y: n.y }]));
		const centers = computeClusterCenters(clusters);

		const nextNodes: SimNode[] = nodeList.map((n, index) => {
			const prev = prevPos.get(n.id);
			const c = centers.get(n.clusterId) ?? { x: 0, y: 0 };
			const angle = (index * 2.39996) % (Math.PI * 2);
			const jitter = 28 + (index % 7) * 14;
			return {
				id: n.id,
				data: n,
				radius: nodeRadius(n),
				x: prev?.x ?? c.x + Math.cos(angle) * jitter,
				y: prev?.y ?? c.y + Math.sin(angle) * jitter,
				pinned: false
			};
		});

		const byId = new Map(nextNodes.map((n) => [n.id, n]));
		const pairCounts = new Map<string, number>();
		for (const e of edgeList) {
			const k = [e.source, e.target].sort().join('::');
			pairCounts.set(k, (pairCounts.get(k) ?? 0) + 1);
		}
		const pairSeen = new Map<string, number>();

		const nextLinks: SimLink[] = [];
		for (const e of edgeList) {
			const source = byId.get(e.source);
			const target = byId.get(e.target);
			if (!source || !target) continue;
			const k = [e.source, e.target].sort().join('::');
			const total = pairCounts.get(k) ?? 1;
			const idx = pairSeen.get(k) ?? 0;
			pairSeen.set(k, idx + 1);
			const curveOffset = total === 1 ? 14 : (idx - (total - 1) / 2) * 32;
			nextLinks.push({ id: e.id, data: e, source, target, curveOffset });
		}

		if (mode === 'force') {
			const sim = d3
				.forceSimulation<SimNode>(nextNodes)
				.force(
					'link',
					d3
						.forceLink<SimNode, SimLink>(nextLinks)
						.id((d) => d.id)
						.distance((d) => (d.data.isCoOccurrence ? 128 : 98))
						.strength((d) => (d.data.isCoOccurrence ? 0.28 : 0.62))
				)
				.force('charge', d3.forceManyBody<SimNode>().strength(-360).distanceMax(540))
				.force(
					'collide',
					d3
						.forceCollide<SimNode>()
						.radius((d) => d.radius + 26)
						.iterations(2)
				)
				.force(
					'clusterX',
					d3.forceX<SimNode>((d) => centers.get(d.data.clusterId)?.x ?? 0).strength(0.14)
				)
				.force(
					'clusterY',
					d3.forceY<SimNode>((d) => centers.get(d.data.clusterId)?.y ?? 0).strength(0.14)
				)
				.alphaDecay(0.035);

			// Warm-settle synchronously so initial render opens crisp & organized
			sim.stop();
			for (let i = 0; i < 120; i++) {
				sim.tick();
			}

			sim.on('tick', () => {
				hulls = computeHulls(nextNodes);
				renderVersion += 1;
			});

			simulation = sim;
		} else {
			assignGeometricLayout(nextNodes, nextLinks, mode);
		}

		simNodes = nextNodes;
		simLinks = nextLinks;
		hulls = computeHulls(nextNodes);
		renderVersion += 1;

		// Fit graph to viewport cleanly after layout updates
		requestAnimationFrame(() => fitToScreen(false));
	}

	function edgePathAndMidpoint(link: SimLink): {
		d: string;
		mx: number;
		my: number;
	} {
		const sx = link.source.x;
		const sy = link.source.y;
		const tx = link.target.x;
		const ty = link.target.y;
		const dx = tx - sx;
		const dy = ty - sy;
		const dist = Math.hypot(dx, dy) || 1;

		// Trim endpoints at node boundaries so arrowheads rest cleanly outside target node
		const startTrim = link.source.radius + 3;
		const endTrim = link.target.radius + 9;
		const ux = dx / dist;
		const uy = dy / dist;

		const x1 = sx + ux * Math.min(startTrim, dist * 0.4);
		const y1 = sy + uy * Math.min(startTrim, dist * 0.4);
		const x2 = tx - ux * Math.min(endTrim, dist * 0.45);
		const y2 = ty - uy * Math.min(endTrim, dist * 0.45);

		const nx = -uy;
		const ny = ux;
		const cx = (x1 + x2) / 2 + nx * link.curveOffset;
		const cy = (y1 + y2) / 2 + ny * link.curveOffset;

		// Quadratic Bezier midpoint at t=0.5
		const mx = 0.25 * x1 + 0.5 * cx + 0.25 * x2;
		const my = 0.25 * y1 + 0.5 * cy + 0.25 * y2;

		return {
			d: `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`,
			mx,
			my
		};
	}

	export function fitToScreen(animate = true) {
		if (!svgEl || !zoomBehavior || simNodes.length === 0) return;
		const minX = Math.min(...simNodes.map((n) => n.x - n.radius - 36));
		const maxX = Math.max(...simNodes.map((n) => n.x + n.radius + 36));
		const minY = Math.min(...simNodes.map((n) => n.y - n.radius - 32));
		const maxY = Math.max(...simNodes.map((n) => n.y + n.radius + 42));

		const boundsW = Math.max(120, maxX - minX);
		const boundsH = Math.max(120, maxY - minY);
		const pad = 48;
		const scale = Math.min(
			1.6,
			Math.max(0.18, Math.min((width - pad) / boundsW, (height - pad) / boundsH))
		);
		const cx = (minX + maxX) / 2;
		const cy = (minY + maxY) / 2;
		const tx = width / 2 - cx * scale;
		const ty = height / 2 - cy * scale;
		const next = d3.zoomIdentity.translate(tx, ty).scale(scale);

		const selection = d3.select(svgEl);
		if (animate) {
			selection.transition().duration(360).call(zoomBehavior.transform, next);
		} else {
			selection.call(zoomBehavior.transform, next);
		}
	}

	export function zoomBy(factor: number) {
		if (!svgEl || !zoomBehavior) return;
		d3.select(svgEl).transition().duration(200).call(zoomBehavior.scaleBy, factor);
	}

	export function focusOnNode(nodeId: string) {
		if (!svgEl || !zoomBehavior) return;
		const target = simNodes.find((n) => n.id === nodeId);
		if (!target) return;
		const scale = Math.max(1.05, Math.min(1.65, currentTransform.k));
		const next = d3.zoomIdentity
			.translate(width / 2 - target.x * scale, height / 2 - target.y * scale)
			.scale(scale);
		d3.select(svgEl).transition().duration(380).call(zoomBehavior.transform, next);
	}

	export function exportSvgString(): string {
		if (!svgEl || simNodes.length === 0) return '';
		const minX = Math.min(...simNodes.map((n) => n.x - n.radius - 60));
		const maxX = Math.max(...simNodes.map((n) => n.x + n.radius + 60));
		const minY = Math.min(...simNodes.map((n) => n.y - n.radius - 50));
		const maxY = Math.max(...simNodes.map((n) => n.y + n.radius + 60));
		const vbW = Math.max(400, Math.round(maxX - minX));
		const vbH = Math.max(300, Math.round(maxY - minY));
		const bg = theme === 'dark' ? '#080c14' : '#f4f7fb';
		const fg = theme === 'dark' ? '#eef2f8' : '#0f172a';
		const edgeColor = theme === 'dark' ? '#64748b' : '#475569';

		const parts: string[] = [
			`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${Math.round(minX)} ${Math.round(minY)} ${vbW} ${vbH}" width="${vbW}" height="${vbH}" style="background:${bg};font-family:system-ui,-apple-system,sans-serif;">`,
			`<defs><marker id="export-arrow" viewBox="0 -5 10 10" refX="9" refY="0" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,-4L9,0L0,4" fill="${edgeColor}"/></marker></defs>`
		];

		for (const hull of hulls) {
			parts.push(
				`<path d="${hull.path}" fill="${hull.color}" fill-opacity="0.09" stroke="${hull.color}" stroke-opacity="0.32" stroke-width="1.5"/>`
			);
		}
		for (const link of simLinks) {
			const { d } = edgePathAndMidpoint(link);
			parts.push(
				`<path d="${d}" fill="none" stroke="${edgeColor}" stroke-opacity="${link.data.isCoOccurrence ? '0.35' : '0.6'}" stroke-width="${link.data.isCoOccurrence ? '1.1' : '1.6'}" ${link.data.isCoOccurrence ? 'stroke-dasharray="4 4"' : ''} marker-end="url(#export-arrow)"/>`
			);
		}
		for (const n of simNodes) {
			const c = categoryColor(n.data.category);
			const safeName = n.data.name
				.replace(/&/g, '&amp;')
				.replace(/</g, '&lt;')
				.replace(/>/g, '&gt;');
			parts.push(
				`<circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${n.radius}" fill="${c}" fill-opacity="0.22" stroke="${c}" stroke-width="2.2"/>`,
				`<text x="${n.x.toFixed(1)}" y="${(n.y + n.radius + 14).toFixed(1)}" text-anchor="middle" fill="${fg}" font-size="11.5" font-weight="600">${safeName}</text>`
			);
		}
		parts.push('</svg>');
		return parts.join('\n');
	}

	function attachNodeDrag(nodeEl: SVGGElement, node: SimNode) {
		const drag = d3
			.drag<SVGGElement, unknown>()
			.on('start', (event) => {
				dragMoved = false;
				event.sourceEvent?.stopPropagation();
				if (simulation) {
					if (!event.active) simulation.alphaTarget(0.22).restart();
					node.fx = node.x;
					node.fy = node.y;
				}
			})
			.on('drag', (event) => {
				dragMoved = true;
				if (simulation) {
					node.fx = event.x;
					node.fy = event.y;
					node.pinned = true;
				} else {
					node.x = event.x;
					node.y = event.y;
					hulls = computeHulls(simNodes);
					renderVersion += 1;
				}
			})
			.on('end', (event) => {
				if (simulation && !event.active) {
					simulation.alphaTarget(0);
				}
			});

		d3.select(nodeEl).call(drag);

		return {
			destroy() {
				d3.select(nodeEl).on('.drag', null);
			}
		};
	}

	function unpinNode(node: SimNode) {
		node.fx = undefined;
		node.fy = undefined;
		node.pinned = false;
		if (simulation) {
			simulation.alpha(0.35).restart();
		}
	}

	onMount(() => {
		if (containerEl) {
			const rect = containerEl.getBoundingClientRect();
			if (rect.width > 0) width = rect.width;
			if (rect.height > 0) height = rect.height;

			resizeObserver = new ResizeObserver((entries) => {
				for (const entry of entries) {
					if (entry.contentRect.width > 0) width = entry.contentRect.width;
					if (entry.contentRect.height > 0) height = entry.contentRect.height;
				}
			});
			resizeObserver.observe(containerEl);
		}

		if (svgEl && viewportEl) {
			zoomBehavior = d3
				.zoom<SVGSVGElement, unknown>()
				.scaleExtent([0.15, 4])
				.on('zoom', (event) => {
					currentTransform = event.transform;
					zoomScale = event.transform.k;
					if (viewportEl) {
						viewportEl.setAttribute('transform', event.transform.toString());
					}
				});

			d3.select(svgEl).call(zoomBehavior).on('dblclick.zoom', null);
		}
	});

	onDestroy(() => {
		simulation?.stop();
		resizeObserver?.disconnect();
	});

	$effect(() => {
		const nList = nodes;
		const eList = edges;
		const currentLayout = layout;
		// Track clusters as dependency too, while untracking internal simNodes/renderVersion mutations
		void clusters;
		untrack(() => {
			rebuildGraph(nList, eList, currentLayout);
		});
	});

	$effect(() => {
		// Recompute hulls when hull visibility or theme changes
		void theme;
		const show = showClusterHulls;
		untrack(() => {
			if (show) {
				hulls = computeHulls(simNodes);
			} else {
				hulls = [];
			}
		});
	});

	$effect(() => {
		if (fitTrigger > 0) {
			untrack(() => fitToScreen(true));
		}
	});

	$effect(() => {
		if (resetTrigger > 0) {
			untrack(() => {
				for (const n of simNodes) {
					n.fx = undefined;
					n.fy = undefined;
					n.pinned = false;
				}
				rebuildGraph(nodes, edges, layout);
			});
		}
	});

	$effect(() => {
		const req = focusNodeRequest;
		if (req && req.serial > 0) {
			untrack(() => focusOnNode(req.nodeId));
		}
	});
</script>

<div
	bind:this={containerEl}
	class="skg-canvas-shell"
	aria-label="Interactive knowledge graph canvas"
>
	{#if busy && nodes.length === 0}
		<div class="skg-empty-canvas">
			<p class="skg-empty-title">Building knowledge graph locally…</p>
			<p class="skg-empty-sub">
				Running SelfGraph chunking, entity resolution, and Louvain clustering in a Web Worker.
			</p>
		</div>
	{:else if nodes.length === 0}
		<div class="skg-empty-canvas">
			<p class="skg-empty-title">No visible nodes match the current filters</p>
			<p class="skg-empty-sub">
				Try enabling more entity categories, clearing the search box, or pasting a richer plain-text
				document.
			</p>
		</div>
	{/if}

	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<svg
		bind:this={svgEl}
		class="skg-svg"
		role="img"
		aria-label={`Interactive knowledge graph with ${simNodes.length} entities and ${simLinks.length} relationships`}
		onclick={(e) => {
			if (e.target === svgEl) {
				onSelectNode(null);
				onSelectEdge(null);
			}
		}}
	>
		<defs>
			<marker
				id="skg-arrow"
				viewBox="0 -5 10 10"
				refX="9"
				refY="0"
				markerWidth="6"
				markerHeight="6"
				orient="auto"
			>
				<path d="M0,-4.2 L9,0 L0,4.2 Z" fill="var(--skg-edge)" />
			</marker>
			<marker
				id="skg-arrow-active"
				viewBox="0 -5 10 10"
				refX="9"
				refY="0"
				markerWidth="7"
				markerHeight="7"
				orient="auto"
			>
				<path d="M0,-4.5 L9.5,0 L0,4.5 Z" fill="var(--skg-edge-active)" />
			</marker>
			<filter id="skg-glow" x="-40%" y="-40%" width="180%" height="180%">
				<feGaussianBlur stdDeviation="4" result="blur" />
				<feMerge>
					<feMergeNode in="blur" />
					<feMergeNode in="SourceGraphic" />
				</feMerge>
			</filter>
		</defs>

		<g bind:this={viewportEl} data-version={renderVersion}>
			<!-- Louvain Community Hulls -->
			{#if showClusterHulls}
				<g class="skg-hulls">
					{#each hulls as hull (hull.clusterId)}
						<path
							d={hull.path}
							fill={hull.color}
							fill-opacity={theme === 'dark' ? 0.065 : 0.08}
							stroke={hull.color}
							stroke-opacity={theme === 'dark' ? 0.28 : 0.34}
							stroke-width="1.4"
							stroke-dasharray="5 4"
						/>
						<text
							x={hull.labelX}
							y={hull.labelY}
							text-anchor="middle"
							fill={hull.color}
							fill-opacity="0.88"
							font-size="11"
							font-weight="700"
							letter-spacing="0.04em"
						>
							{hull.label}
						</text>
					{/each}
				</g>
			{/if}

			<!-- Directed Relationship Edges -->
			<g class="skg-edges">
				{#each simLinks as link (link.id)}
					{@const geom = edgePathAndMidpoint(link)}
					{@const isSelectedEdge = selectedEdgeId === link.id}
					{@const isConnectedToFocus =
						activeFocusNodeId !== null &&
						(link.source.id === activeFocusNodeId || link.target.id === activeFocusNodeId)}
					{@const dimmed =
						(neighborNodeIds !== null && !isConnectedToFocus && !isSelectedEdge) ||
						(searchMatchIds !== null &&
							!searchMatchIds.has(link.source.id) &&
							!searchMatchIds.has(link.target.id))}
					{@const highlighted = isSelectedEdge || isConnectedToFocus}

					<g
						class="skg-edge-group"
						role="button"
						tabindex="0"
						aria-label={`Relationship ${link.data.label} from ${link.source.data.name} to ${link.target.data.name}`}
						style={`opacity: ${dimmed ? 0.14 : 1};`}
						onclick={(e) => {
							e.stopPropagation();
							onSelectNode(null);
							onSelectEdge(link.id);
						}}
						onkeydown={(e) => {
							if (e.key === 'Enter' || e.key === ' ') {
								e.preventDefault();
								e.stopPropagation();
								onSelectNode(null);
								onSelectEdge(link.id);
							}
						}}
					>
						<!-- Wide invisible hit target for easy edge inspection -->
						<path
							d={geom.d}
							fill="none"
							stroke="transparent"
							stroke-width="14"
							style="cursor: pointer;"
						/>
						<path
							d={geom.d}
							fill="none"
							stroke={highlighted
								? 'var(--skg-edge-active)'
								: link.data.isCoOccurrence
									? 'var(--skg-edge-co)'
									: 'var(--skg-edge)'}
							stroke-width={highlighted
								? 2.4
								: Math.min(2.4, 1.15 + Math.log2(link.data.weight + 1) * 0.55)}
							stroke-dasharray={link.data.isCoOccurrence && !highlighted ? '4 4' : undefined}
							marker-end={highlighted ? 'url(#skg-arrow-active)' : 'url(#skg-arrow)'}
							style="cursor: pointer; transition: stroke 140ms ease, opacity 140ms ease;"
						/>

						{#if highlighted || (showEdgeLabels && zoomScale >= 0.62 && (!link.data.isCoOccurrence || simLinks.length < 40))}
							<g
								transform={`translate(${geom.mx.toFixed(1)}, ${geom.my.toFixed(1)})`}
								style="pointer-events: none;"
							>
								<rect
									x={-(link.data.label.length * 3.1 + 7)}
									y="-9"
									width={link.data.label.length * 6.2 + 14}
									height="17"
									rx="5"
									fill="var(--skg-edge-label-bg)"
									stroke={highlighted ? 'var(--skg-accent)' : 'var(--skg-border)'}
									stroke-width="0.9"
								/>
								<text
									text-anchor="middle"
									dominant-baseline="central"
									y="-0.5"
									font-size="9.5"
									font-weight={highlighted ? '700' : '600'}
									fill={highlighted ? 'var(--skg-accent)' : 'var(--skg-ink-muted)'}
								>
									{link.data.label}
								</text>
							</g>
						{/if}
					</g>
				{/each}
			</g>

			<!-- Interactive Entity Nodes -->
			<g class="skg-nodes">
				{#each simNodes as node (node.id)}
					{@const color = categoryColor(node.data.category)}
					{@const isSelected = selectedNodeId === node.id}
					{@const isSearchHit = searchMatchIds !== null && searchMatchIds.has(node.id)}
					{@const isNeighbor = neighborNodeIds !== null && neighborNodeIds.has(node.id)}
					{@const dimmed =
						(neighborNodeIds !== null && !isNeighbor) ||
						(searchMatchIds !== null && !isSearchHit && !isSelected)}

					<g
						class="skg-node-group"
						transform={`translate(${node.x.toFixed(1)}, ${node.y.toFixed(1)})`}
						style={`opacity: ${dimmed ? 0.17 : 1}; cursor: pointer;`}
						role="button"
						tabindex="0"
						aria-label={`${node.data.name} (${node.data.category}), ${node.data.degree} connections`}
						use:attachNodeDrag={node}
						onmouseenter={() => (hoveredNodeId = node.id)}
						onmouseleave={() => {
							if (hoveredNodeId === node.id) hoveredNodeId = null;
						}}
						onclick={(e) => {
							e.stopPropagation();
							if (dragMoved) return;
							onSelectEdge(null);
							onSelectNode(node.id);
						}}
						ondblclick={(e) => {
							e.stopPropagation();
							unpinNode(node);
						}}
						onkeydown={(e) => {
							if (e.key === 'Enter' || e.key === ' ') {
								e.preventDefault();
								onSelectEdge(null);
								onSelectNode(node.id);
							}
						}}
					>
						{#if isSelected || isSearchHit}
							<circle
								r={node.radius + 7}
								fill="none"
								stroke={isSelected ? 'var(--skg-accent)' : color}
								stroke-width="2.2"
								stroke-opacity="0.85"
								filter="url(#skg-glow)"
							/>
						{/if}

						{#if node.pinned}
							<circle
								r={node.radius + 4}
								fill="none"
								stroke="var(--skg-warn)"
								stroke-width="1.2"
								stroke-dasharray="3 2"
							/>
						{/if}

						<circle
							r={node.radius}
							fill={theme === 'dark' ? '#0e1522' : '#ffffff'}
							stroke={color}
							stroke-width={isSelected ? 3 : 2.1}
						/>
						<circle
							r={Math.max(4, node.radius - 3.5)}
							fill={color}
							fill-opacity={theme === 'dark' ? 0.3 : 0.2}
						/>

						<!-- Node Degree Micro-Dot / Inner Core -->
						<circle r={Math.max(2.5, Math.min(5.5, node.radius * 0.25))} fill={color} />

						<!-- Label with subtle halo for contrast over edges -->
						<text
							y={node.radius + 14}
							text-anchor="middle"
							font-size={isSelected || node.data.importance > 0.65 ? '12' : '11'}
							font-weight={isSelected || node.data.importance > 0.55 ? '700' : '600'}
							fill="var(--skg-ink)"
							stroke="var(--skg-bg)"
							stroke-width="3.5"
							paint-order="stroke"
						>
							{node.data.name.length > 26 ? `${node.data.name.slice(0, 25)}…` : node.data.name}
						</text>
					</g>
				{/each}
			</g>
		</g>
	</svg>

	<!-- Bottom-left Live Graph Telemetry HUD -->
	<div class="skg-canvas-hud" aria-hidden="true">
		<span><strong>{simNodes.length}</strong> nodes</span>
		<span>·</span>
		<span><strong>{simLinks.length}</strong> links</span>
		<span>·</span>
		<span class="skg-mono">{Math.round(zoomScale * 100)}%</span>
		<span>·</span>
		<span>Drag nodes to pin · Double-click to release</span>
	</div>

	<!-- Bottom-right Zoom Stack -->
	<div class="skg-canvas-zoom-stack" role="group" aria-label="Zoom controls">
		<button
			type="button"
			class="skg-btn skg-btn-icon"
			onclick={() => zoomBy(1.28)}
			aria-label="Zoom in"
			title="Zoom in"
		>
			+
		</button>
		<button
			type="button"
			class="skg-btn skg-btn-icon"
			onclick={() => zoomBy(0.78)}
			aria-label="Zoom out"
			title="Zoom out"
		>
			−
		</button>
		<button
			type="button"
			class="skg-btn skg-btn-icon"
			onclick={() => fitToScreen(true)}
			aria-label="Fit entire graph to screen"
			title="Fit to screen"
		>
			⊡
		</button>
	</div>
</div>

<style>
	.skg-empty-canvas {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		text-align: center;
		padding: 24px;
		pointer-events: none;
		z-index: 4;
	}
	.skg-empty-title {
		margin: 0;
		font-size: 16px;
		font-weight: 700;
		color: var(--skg-ink);
	}
	.skg-empty-sub {
		margin: 6px 0 0;
		max-width: 380px;
		font-size: 13px;
		color: var(--skg-ink-muted);
	}
	.skg-node-group {
		transition: opacity 140ms ease;
	}
	.skg-node-group:focus-visible circle {
		stroke-width: 3.2;
	}
</style>
