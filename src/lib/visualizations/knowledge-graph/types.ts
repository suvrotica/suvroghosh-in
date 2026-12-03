/**
 * Shared types for the browser-native SelfGraph-powered Knowledge Graph Studio.
 * Data contracts mirror hydra-db/selfgraph (Apache-2.0) while adding visual
 * clustering, centrality, and UI state metadata.
 */

export type EntityCategory =
	| 'Person'
	| 'Organization'
	| 'Technology'
	| 'Concept'
	| 'Location'
	| 'Event'
	| 'Topic'
	| 'Entity';

export const ENTITY_CATEGORIES: readonly EntityCategory[] = [
	'Person',
	'Organization',
	'Technology',
	'Concept',
	'Location',
	'Event',
	'Topic',
	'Entity'
] as const;

export type ExtractorMode = 'local-nlp' | 'selfgraph-regex';

export type GraphLayoutMode = 'force' | 'radial-clusters' | 'concentric' | 'hierarchical';

export interface SelfGraphChunk {
	readonly index: number;
	readonly text: string;
	readonly start_offset: number;
	readonly end_offset: number;
	readonly section?: string;
}

export interface SelfGraphEvidence {
	readonly id?: string;
	readonly source_id: string;
	readonly source_version: string;
	readonly chunk_id: string | null;
	readonly quote: string;
	readonly start_offset: number | null;
	readonly end_offset: number | null;
	readonly confidence: number;
	readonly section?: string;
}

export interface SelfGraphEntityInput {
	readonly id?: string;
	readonly type: EntityCategory;
	readonly name: string;
	readonly aliases?: readonly string[];
	readonly description?: string;
	readonly properties?: Record<string, string | number | boolean>;
	readonly evidence?: readonly SelfGraphEvidence[];
}

export interface SelfGraphRelationInput {
	readonly id?: string;
	readonly from_entity: string;
	readonly type: string;
	readonly to_entity: string;
	readonly confidence?: number;
	readonly properties?: Record<string, string | number | boolean>;
	readonly evidence?: readonly SelfGraphEvidence[];
}

export interface SelfGraphEntity {
	readonly id: string;
	readonly type: EntityCategory;
	readonly name: string;
	readonly aliases: string[];
	readonly description: string;
	readonly properties: Record<string, string | number | boolean>;
	readonly evidence: SelfGraphEvidence[];
	readonly mentionCount: number;
}

export interface SelfGraphRelation {
	readonly id: string;
	readonly from_entity: string;
	readonly type: string;
	readonly to_entity: string;
	readonly weight: number;
	readonly confidence: number;
	readonly properties: Record<string, string | number | boolean>;
	readonly evidence: SelfGraphEvidence[];
}

export interface SelfGraphMergeRecord {
	readonly id: string;
	readonly survivor_id: string;
	readonly absorbed_id: string;
	readonly absorbed_name: string;
	readonly reason: 'id' | 'alias' | 'similarity';
	readonly confidence: number;
}

export interface SelfGraphWarning {
	readonly code: string;
	readonly message: string;
}

export interface SelfGraphExtraction {
	readonly entities: SelfGraphEntityInput[];
	readonly relations: SelfGraphRelationInput[];
	readonly warnings: SelfGraphWarning[];
}

export interface SelfGraphExtractor {
	readonly tier: string;
	readonly name: string;
	extract(document: ProcessedDocument, chunks: readonly SelfGraphChunk[]): SelfGraphExtraction;
}

export interface DocumentMetrics {
	readonly fileName: string;
	readonly byteSize: number;
	readonly characterCount: number;
	readonly wordCount: number;
	readonly lineCount: number;
	readonly sentenceCount: number;
	readonly paragraphCount: number;
	readonly estimatedTokens: number;
}

export interface ProcessedDocument {
	readonly sourceId: string;
	readonly fileName: string;
	readonly text: string;
	readonly isMarkdownLike: boolean;
	readonly metrics: DocumentMetrics;
	readonly warnings: string[];
}

export interface KnowledgeNode {
	readonly id: string;
	readonly name: string;
	readonly category: EntityCategory;
	readonly description: string;
	readonly aliases: readonly string[];
	readonly clusterId: number;
	readonly clusterLabel: string;
	readonly mentionCount: number;
	readonly degree: number;
	readonly inDegree: number;
	readonly outDegree: number;
	readonly importance: number;
	readonly evidence: readonly SelfGraphEvidence[];
	readonly properties: Readonly<Record<string, string | number | boolean>>;
}

export interface KnowledgeEdge {
	readonly id: string;
	readonly source: string;
	readonly target: string;
	readonly type: string;
	readonly label: string;
	readonly weight: number;
	readonly confidence: number;
	readonly isCoOccurrence: boolean;
	readonly evidence: readonly SelfGraphEvidence[];
}

export interface KnowledgeCluster {
	readonly id: number;
	readonly label: string;
	readonly color: string;
	readonly nodeIds: readonly string[];
	readonly dominantCategory: EntityCategory;
}

export interface GraphSummaryStats {
	readonly totalEntitiesExtracted: number;
	readonly mergedDuplicates: number;
	readonly displayedNodes: number;
	readonly displayedEdges: number;
	readonly clusterCount: number;
	readonly chunkCount: number;
	readonly processingMs: number;
	readonly categoryCounts: Readonly<Record<EntityCategory, number>>;
	readonly relationTypeCounts: Readonly<Record<string, number>>;
}

export interface SelfGraphFactsDocument {
	readonly schema_version: string;
	readonly generator: string;
	readonly source_id: string;
	readonly source_version: string;
	readonly entities: Array<{
		readonly id: string;
		readonly type: string;
		readonly name: string;
		readonly aliases?: string[];
		readonly properties?: Record<string, string | number | boolean>;
	}>;
	readonly relations: Array<{
		readonly id: string;
		readonly from_entity: string;
		readonly type: string;
		readonly to_entity: string;
		readonly properties?: Record<string, string | number | boolean>;
		readonly evidence?: Array<{
			readonly source_id: string;
			readonly chunk_id?: string;
			readonly quote: string;
			readonly start_offset?: number;
			readonly end_offset?: number;
			readonly confidence: number;
		}>;
	}>;
}

export interface KnowledgeGraphResult {
	readonly document: ProcessedDocument;
	readonly sourceVersion: string;
	readonly extractorMode: ExtractorMode;
	readonly extractorTier: string;
	readonly nodes: readonly KnowledgeNode[];
	readonly edges: readonly KnowledgeEdge[];
	readonly clusters: readonly KnowledgeCluster[];
	readonly chunks: readonly SelfGraphChunk[];
	readonly merges: readonly SelfGraphMergeRecord[];
	readonly warnings: readonly SelfGraphWarning[];
	readonly stats: GraphSummaryStats;
	readonly selfGraphFacts: SelfGraphFactsDocument;
}

export interface GenerationOptions {
	readonly extractorMode: ExtractorMode;
	readonly maxNodes: number;
	readonly includeCoOccurrence: boolean;
	readonly fuzzyResolution: boolean;
	readonly fuzzyThreshold: number;
	readonly maxChunkTokens: number;
}

export const DEFAULT_GENERATION_OPTIONS: GenerationOptions = {
	extractorMode: 'local-nlp',
	maxNodes: 110,
	includeCoOccurrence: true,
	fuzzyResolution: true,
	fuzzyThreshold: 0.9,
	maxChunkTokens: 480
};

export type GenerationStage =
	| 'validating'
	| 'chunking'
	| 'extracting'
	| 'resolving'
	| 'clustering'
	| 'finalizing';

export interface GenerationProgress {
	readonly stage: GenerationStage;
	readonly percent: number;
	readonly message: string;
}

export interface SampleDocument {
	readonly id: string;
	readonly title: string;
	readonly fileName: string;
	readonly summary: string;
	readonly text: string;
}
