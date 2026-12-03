/**
 * KnowledgeGraphGenerator — orchestrates the full zero-API pipeline:
 *   1. TextProcessor validation & metrics
 *   2. SelfGraph overlapping chunking (`chunkText` / `chunkMarkdown`)
 *   3. Extractor execution (`LocalNLPExtractor` or `SelfGraphBasicExtractor` regex parity)
 *   4. SelfGraph `InMemoryGraphStore` ingestion + `DefaultResolver` fuzzy deduplication
 *   5. Graphology + Louvain community detection for meaningful concept clusters
 *   6. Importance ranking & node/edge curation for visual clarity on large documents
 */

import Graph from 'graphology';
import louvain from 'graphology-communities-louvain';
import type {
	EntityCategory,
	GenerationOptions,
	GenerationProgress,
	KnowledgeCluster,
	KnowledgeEdge,
	KnowledgeGraphResult,
	KnowledgeNode,
	SelfGraphWarning
} from './types';
import { DEFAULT_GENERATION_OPTIONS, ENTITY_CATEGORIES } from './types';
import { processDocument } from './textProcessor';
import { chunkMarkdown, chunkText } from './selfgraph/chunking';
import { contentHash, sourceVersionId, utf8 } from './selfgraph/ids';
import { CLUSTER_PALETTE_DARK, formatRelationLabel } from './selfgraph/schema';
import { InMemoryGraphStore } from './selfgraph/store';
import { SelfGraphBasicExtractor } from './selfgraph/basicExtractor';
import { LocalNLPExtractor } from './extractor';

export type ProgressCallback = (progress: GenerationProgress) => void;

export function generateKnowledgeGraph(
	rawText: string,
	fileName = 'pasted-document.txt',
	partialOptions: Partial<GenerationOptions> = {},
	onProgress?: ProgressCallback
): KnowledgeGraphResult {
	const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
	const options: GenerationOptions = {
		...DEFAULT_GENERATION_OPTIONS,
		...partialOptions,
		maxNodes: Math.max(
			15,
			Math.min(250, Math.floor(partialOptions.maxNodes ?? DEFAULT_GENERATION_OPTIONS.maxNodes))
		)
	};

	onProgress?.({
		stage: 'validating',
		percent: 10,
		message: 'Validating plain-text document…'
	});
	const document = processDocument(rawText, fileName);
	const sourceVersion = sourceVersionId(document.sourceId, contentHash(utf8(document.text)));

	onProgress?.({
		stage: 'chunking',
		percent: 24,
		message: 'Splitting text into overlapping SelfGraph chunks…'
	});
	const chunks = document.isMarkdownLike
		? chunkMarkdown(document.text, { max_tokens: options.maxChunkTokens })
		: chunkText(document.text, { max_tokens: options.maxChunkTokens });

	onProgress?.({
		stage: 'extracting',
		percent: 48,
		message:
			options.extractorMode === 'selfgraph-regex'
				? 'Extracting capitalized entities (SelfGraph regex mode)…'
				: 'Extracting entities, concepts, and evidence-grounded relationships…'
	});
	const extractor =
		options.extractorMode === 'selfgraph-regex'
			? new SelfGraphBasicExtractor()
			: new LocalNLPExtractor({ includeCoOccurrence: options.includeCoOccurrence });

	const extraction = extractor.extract(document, chunks);

	onProgress?.({
		stage: 'resolving',
		percent: 68,
		message: 'Deduplicating entities via SelfGraph DefaultResolver…'
	});
	const store = new InMemoryGraphStore();
	const ingested = store.ingest(extraction, {
		sourceId: document.sourceId,
		sourceVersion,
		fuzzyResolution: options.fuzzyResolution,
		fuzzyThreshold: options.fuzzyThreshold
	});

	// Compute degree counts on full resolved graph before top-N ranking
	const degreeMap = new Map<string, { in: number; out: number; weight: number }>();
	for (const ent of ingested.entities) {
		degreeMap.set(ent.id, { in: 0, out: 0, weight: 0 });
	}
	for (const rel of ingested.relations) {
		const fromDeg = degreeMap.get(rel.from_entity);
		const toDeg = degreeMap.get(rel.to_entity);
		if (fromDeg) {
			fromDeg.out += 1;
			fromDeg.weight += rel.weight * rel.confidence;
		}
		if (toDeg) {
			toDeg.in += 1;
			toDeg.weight += rel.weight * rel.confidence;
		}
	}

	// Score entities by degree + mention count + evidence richness to cap oversized documents cleanly
	const rankedEntities = [...ingested.entities]
		.map((ent) => {
			const deg = degreeMap.get(ent.id) ?? { in: 0, out: 0, weight: 0 };
			const totalDegree = deg.in + deg.out;
			const score =
				totalDegree * 3.0 +
				deg.weight * 1.4 +
				Math.log2(ent.mentionCount + 1) * 2.5 +
				(ent.type !== 'Entity' ? 1.0 : 0);
			return { ent, score, totalDegree };
		})
		.sort((a, b) => b.score - a.score || b.ent.mentionCount - a.ent.mentionCount);

	const warnings: SelfGraphWarning[] = [
		...document.warnings.map((message) => ({ code: 'document_warning', message })),
		...extraction.warnings
	];

	const keptEntities = rankedEntities.slice(0, options.maxNodes).map((item) => item.ent);
	if (rankedEntities.length > options.maxNodes) {
		warnings.push({
			code: 'node_cap_applied',
			message: `Showing the top ${options.maxNodes} most connected entities out of ${rankedEntities.length} resolved entities to maintain visual clarity. Increase Max Nodes in controls to expand.`
		});
	}

	const keptIdSet = new Set(keptEntities.map((e) => e.id));
	const keptRelations = ingested.relations.filter(
		(rel) => keptIdSet.has(rel.from_entity) && keptIdSet.has(rel.to_entity)
	);

	onProgress?.({
		stage: 'clustering',
		percent: 84,
		message: 'Detecting concept communities via Louvain modularity…'
	});

	// Build undirected Graphology graph for Louvain community detection
	const g = new Graph({ type: 'undirected', allowSelfLoops: false, multi: false });
	for (const ent of keptEntities) {
		g.addNode(ent.id);
	}
	for (const rel of keptRelations) {
		const w = Math.max(0.25, rel.weight * rel.confidence);
		if (g.hasEdge(rel.from_entity, rel.to_entity)) {
			const existingWeight = Number(
				g.getEdgeAttribute(rel.from_entity, rel.to_entity, 'weight') ?? 1
			);
			g.setEdgeAttribute(rel.from_entity, rel.to_entity, 'weight', existingWeight + w);
		} else {
			g.addEdge(rel.from_entity, rel.to_entity, { weight: w });
		}
	}

	let rawCommunities: Record<string, number> = {};
	if (g.order > 0 && g.size > 0) {
		try {
			rawCommunities = louvain(g, {
				getEdgeWeight: 'weight',
				resolution: 1.05,
				randomWalk: false
			});
		} catch {
			// Fallback: assign connected components deterministically
			let idx = 0;
			for (const ent of keptEntities) {
				rawCommunities[ent.id] = idx++;
			}
		}
	} else {
		keptEntities.forEach((ent, i) => {
			rawCommunities[ent.id] = i;
		});
	}

	// Recompute exact displayed degrees
	const dispIn = new Map<string, number>();
	const dispOut = new Map<string, number>();
	for (const ent of keptEntities) {
		dispIn.set(ent.id, 0);
		dispOut.set(ent.id, 0);
	}
	for (const rel of keptRelations) {
		dispOut.set(rel.from_entity, (dispOut.get(rel.from_entity) ?? 0) + 1);
		dispIn.set(rel.to_entity, (dispIn.get(rel.to_entity) ?? 0) + 1);
	}

	// Compact community IDs ordered by community size descending, grouping isolated singletons if excessive
	const communityMembers = new Map<number, string[]>();
	for (const ent of keptEntities) {
		const cid = rawCommunities[ent.id] ?? 0;
		const list = communityMembers.get(cid) ?? [];
		list.push(ent.id);
		communityMembers.set(cid, list);
	}

	const sortedCommunities = [...communityMembers.entries()].sort(
		(a, b) => b[1].length - a[1].length || a[0] - b[0]
	);

	// Group trailing 1-node isolated entities into a single "Unlinked Mentions" cluster if > 3 isolated nodes exist
	const multiNodeGroups: string[][] = [];
	const singletons: string[] = [];
	for (const [, members] of sortedCommunities) {
		if (members.length === 1) singletons.push(members[0]!);
		else multiNodeGroups.push(members);
	}
	if (singletons.length > 3) {
		multiNodeGroups.push(singletons);
	} else {
		for (const s of singletons) multiNodeGroups.push([s]);
	}

	const entityById = new Map(keptEntities.map((e) => [e.id, e]));
	const nodeClusterId = new Map<string, number>();
	const nodeClusterLabel = new Map<string, string>();
	const clusters: KnowledgeCluster[] = [];

	multiNodeGroups.forEach((memberIds, clusterIndex) => {
		const isSingletonBucket = singletons.length > 3 && clusterIndex === multiNodeGroups.length - 1;
		// Choose hub node as cluster anchor label
		const sortedMembers = [...memberIds].sort((a, b) => {
			const degA = (dispIn.get(a) ?? 0) + (dispOut.get(a) ?? 0);
			const degB = (dispIn.get(b) ?? 0) + (dispOut.get(b) ?? 0);
			if (degB !== degA) return degB - degA;
			return (entityById.get(b)?.mentionCount ?? 0) - (entityById.get(a)?.mentionCount ?? 0);
		});
		const anchor = entityById.get(sortedMembers[0]!);
		const label = isSingletonBucket
			? 'Standalone Mentions'
			: anchor
				? `${anchor.name} Cluster`
				: `Cluster ${clusterIndex + 1}`;

		// Dominant category inside cluster
		const catCounts = new Map<EntityCategory, number>();
		for (const id of sortedMembers) {
			const cat = entityById.get(id)?.type ?? 'Entity';
			catCounts.set(cat, (catCounts.get(cat) ?? 0) + 1);
		}
		let dominantCategory: EntityCategory = 'Concept';
		let bestCatCount = -1;
		for (const [cat, count] of catCounts.entries()) {
			if (count > bestCatCount) {
				bestCatCount = count;
				dominantCategory = cat;
			}
		}

		for (const id of sortedMembers) {
			nodeClusterId.set(id, clusterIndex);
			nodeClusterLabel.set(id, label);
		}

		clusters.push({
			id: clusterIndex,
			label,
			color: CLUSTER_PALETTE_DARK[clusterIndex % CLUSTER_PALETTE_DARK.length]!,
			nodeIds: sortedMembers,
			dominantCategory
		});
	});

	onProgress?.({
		stage: 'finalizing',
		percent: 96,
		message: 'Building interactive graph model and SelfGraph facts…'
	});

	const maxScore = Math.max(
		1,
		...keptEntities.map(
			(e) => (dispIn.get(e.id) ?? 0) + (dispOut.get(e.id) ?? 0) + Math.log2(e.mentionCount + 1)
		)
	);

	const nodes: KnowledgeNode[] = keptEntities.map((ent) => {
		const inDegree = dispIn.get(ent.id) ?? 0;
		const outDegree = dispOut.get(ent.id) ?? 0;
		const degree = inDegree + outDegree;
		const importance = Math.min(1, (degree + Math.log2(ent.mentionCount + 1)) / maxScore);

		return {
			id: ent.id,
			name: ent.name,
			category: ent.type,
			description: ent.description,
			aliases: ent.aliases,
			clusterId: nodeClusterId.get(ent.id) ?? 0,
			clusterLabel: nodeClusterLabel.get(ent.id) ?? 'Cluster 1',
			mentionCount: ent.mentionCount,
			degree,
			inDegree,
			outDegree,
			importance: Number(importance.toFixed(3)),
			evidence: ent.evidence,
			properties: ent.properties
		};
	});

	const edges: KnowledgeEdge[] = keptRelations.map((rel) => ({
		id: rel.id,
		source: rel.from_entity,
		target: rel.to_entity,
		type: rel.type,
		label: formatRelationLabel(rel.type),
		weight: rel.weight,
		confidence: Number(rel.confidence.toFixed(2)),
		isCoOccurrence: rel.type === 'CO_OCCURS_WITH' || rel.type === 'RELATED_TO',
		evidence: rel.evidence
	}));

	const categoryCounts = Object.fromEntries(ENTITY_CATEGORIES.map((cat) => [cat, 0])) as Record<
		EntityCategory,
		number
	>;
	for (const node of nodes) {
		categoryCounts[node.category] += 1;
	}

	const relationTypeCounts: Record<string, number> = {};
	for (const edge of edges) {
		relationTypeCounts[edge.type] = (relationTypeCounts[edge.type] ?? 0) + 1;
	}

	const keptRelIdSet = new Set(edges.map((e) => e.id));
	const selfGraphFacts = store.exportFacts(keptIdSet, keptRelIdSet);

	const endedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
	const processingMs = Math.max(1, Math.round(endedAt - startedAt));

	if (nodes.length === 0) {
		warnings.push({
			code: 'no_entities_found',
			message:
				'No distinct entities or recurring domain concepts were detected in this text. Try pasting a longer passage with named people, organizations, technologies, or recurring concepts.'
		});
	}

	return {
		document,
		sourceVersion,
		extractorMode: options.extractorMode,
		extractorTier: extractor.tier,
		nodes,
		edges,
		clusters,
		chunks,
		merges: ingested.merges,
		warnings,
		stats: {
			totalEntitiesExtracted: ingested.totalExtractedEntities,
			mergedDuplicates: ingested.merges.length,
			displayedNodes: nodes.length,
			displayedEdges: edges.length,
			clusterCount: clusters.length,
			chunkCount: chunks.length,
			processingMs,
			categoryCounts,
			relationTypeCounts
		},
		selfGraphFacts
	};
}
