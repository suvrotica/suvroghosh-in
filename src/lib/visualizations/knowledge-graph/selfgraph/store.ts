/**
 * Ephemeral in-memory GraphStore implementing SelfGraph's entity, relation,
 * resolution, provenance, and export semantics directly inside the browser.
 *
 * Derived from HydraDB SelfGraph (https://github.com/hydra-db/selfgraph, Apache-2.0).
 * No documents or extracted graphs are written to disk or transmitted to external APIs.
 */

import type {
	EntityCategory,
	SelfGraphEntity,
	SelfGraphEntityInput,
	SelfGraphEvidence,
	SelfGraphExtraction,
	SelfGraphFactsDocument,
	SelfGraphMergeRecord,
	SelfGraphRelation
} from '../types';
import {
	compareLex,
	entityId,
	entityMergeId,
	evidenceId,
	normalizeRelType,
	relationId
} from './ids';
import { DefaultResolver, foldText } from './resolution';

const CATEGORY_SPECIFICITY: Readonly<Record<EntityCategory, number>> = {
	Person: 6,
	Organization: 6,
	Technology: 5,
	Location: 5,
	Event: 5,
	Concept: 4,
	Topic: 3,
	Entity: 1
};

function dedupeEvidence(
	targetId: string,
	existing: readonly SelfGraphEvidence[],
	incoming: readonly SelfGraphEvidence[]
): SelfGraphEvidence[] {
	const byKey = new Map<string, SelfGraphEvidence>();
	for (const ev of [...existing, ...incoming]) {
		const id = ev.id ?? evidenceId(targetId, ev);
		if (!byKey.has(id)) {
			byKey.set(id, { ...ev, id });
		}
	}
	return [...byKey.values()].sort(
		(a, b) => (a.start_offset ?? 0) - (b.start_offset ?? 0) || compareLex(a.quote, b.quote)
	);
}

function chooseBetterCategory(a: EntityCategory, b: EntityCategory): EntityCategory {
	return CATEGORY_SPECIFICITY[b] > CATEGORY_SPECIFICITY[a] ? b : a;
}

function chooseBetterDisplayName(a: string, b: string): string {
	// Prefer a non-acronym full name over a short abbreviation, or longer descriptive casing
	const aAcronym = /^[A-Z0-9-]{2,6}$/.test(a.trim());
	const bAcronym = /^[A-Z0-9-]{2,6}$/.test(b.trim());
	if (aAcronym && !bAcronym) return b;
	if (!aAcronym && bAcronym) return a;
	if (b.length > a.length && b.length <= 48) return b;
	return a;
}

export interface IngestResult {
	readonly entities: SelfGraphEntity[];
	readonly relations: SelfGraphRelation[];
	readonly merges: SelfGraphMergeRecord[];
	readonly totalExtractedEntities: number;
}

export class InMemoryGraphStore {
	private entities = new Map<string, SelfGraphEntity>();
	private relations = new Map<string, SelfGraphRelation>();
	private merges: SelfGraphMergeRecord[] = [];
	private sourceId = 'document';
	private sourceVersion = '';

	clear(): void {
		this.entities.clear();
		this.relations.clear();
		this.merges = [];
		this.sourceVersion = '';
	}

	ingest(
		extraction: SelfGraphExtraction,
		options: {
			sourceId: string;
			sourceVersion: string;
			fuzzyResolution: boolean;
			fuzzyThreshold: number;
		}
	): IngestResult {
		this.clear();
		this.sourceId = options.sourceId;
		this.sourceVersion = options.sourceVersion;

		const resolver = new DefaultResolver({
			fuzzy: options.fuzzyResolution,
			threshold: options.fuzzyThreshold
		});

		// Maps any input entity ID (or folded name) -> surviving canonical entity ID
		const idRedirect = new Map<string, string>();
		const nameRedirect = new Map<string, string>();

		// Sort entities so richer/more-specific names seed canonical records first
		const orderedInputs: SelfGraphEntityInput[] = [...extraction.entities].sort((a, b) => {
			const specDiff = CATEGORY_SPECIFICITY[b.type] - CATEGORY_SPECIFICITY[a.type];
			if (specDiff !== 0) return specDiff;
			const evDiff = (b.evidence?.length ?? 0) - (a.evidence?.length ?? 0);
			if (evDiff !== 0) return evDiff;
			return b.name.length - a.name.length || compareLex(a.name, b.name);
		});

		for (const candidate of orderedInputs) {
			const derivedId = candidate.id || entityId(candidate.type, candidate.name);
			const existingList = [...this.entities.values()];
			const decision = resolver.resolve(candidate, existingList);

			if (decision.target_id && this.entities.has(decision.target_id)) {
				const survivor = this.entities.get(decision.target_id)!;
				const chosenName = chooseBetterDisplayName(survivor.name, candidate.name);
				const chosenType = chooseBetterCategory(survivor.type, candidate.type);
				const aliasSet = new Set<string>([...survivor.aliases, ...(candidate.aliases ?? [])]);
				if (foldText(candidate.name) !== foldText(chosenName)) {
					aliasSet.add(candidate.name);
				}
				if (foldText(survivor.name) !== foldText(chosenName)) {
					aliasSet.add(survivor.name);
				}
				// Remove the display name itself from aliases
				const aliases = [...aliasSet].filter((alias) => foldText(alias) !== foldText(chosenName));

				const mergedDescription =
					survivor.description.length >= (candidate.description?.length ?? 0)
						? survivor.description
						: (candidate.description ?? survivor.description);

				const updated: SelfGraphEntity = {
					...survivor,
					type: chosenType,
					name: chosenName,
					aliases,
					description: mergedDescription,
					properties: { ...survivor.properties, ...(candidate.properties ?? {}) },
					evidence: dedupeEvidence(survivor.id, survivor.evidence, candidate.evidence ?? []),
					mentionCount:
						survivor.mentionCount +
						Math.max(1, Number(candidate.properties?.mentions ?? candidate.evidence?.length ?? 1))
				};
				this.entities.set(survivor.id, updated);

				idRedirect.set(derivedId, survivor.id);
				if (candidate.id) idRedirect.set(candidate.id, survivor.id);
				nameRedirect.set(foldText(candidate.name), survivor.id);
				for (const alias of candidate.aliases ?? []) {
					nameRedirect.set(foldText(alias), survivor.id);
				}

				if (derivedId !== survivor.id && decision.reason !== 'no_match') {
					this.merges.push({
						id: entityMergeId(survivor.id, derivedId),
						survivor_id: survivor.id,
						absorbed_id: derivedId,
						absorbed_name: candidate.name,
						reason: decision.reason,
						confidence: Number(decision.confidence.toFixed(3))
					});
				}
			} else {
				const aliases = [...new Set(candidate.aliases ?? [])].filter(
					(alias) => foldText(alias) !== foldText(candidate.name)
				);
				const created: SelfGraphEntity = {
					id: derivedId,
					type: candidate.type,
					name: candidate.name,
					aliases,
					description: candidate.description ?? '',
					properties: { ...(candidate.properties ?? {}) },
					evidence: dedupeEvidence(derivedId, [], candidate.evidence ?? []),
					mentionCount: Math.max(
						1,
						Number(candidate.properties?.mentions ?? candidate.evidence?.length ?? 1)
					)
				};
				this.entities.set(created.id, created);
				idRedirect.set(derivedId, created.id);
				if (candidate.id) idRedirect.set(candidate.id, created.id);
				nameRedirect.set(foldText(created.name), created.id);
				for (const alias of aliases) {
					nameRedirect.set(foldText(alias), created.id);
				}
			}
		}

		// Ingest and rewrite relations against surviving canonical entity IDs
		for (const rel of extraction.relations) {
			const fromId =
				idRedirect.get(rel.from_entity) ??
				nameRedirect.get(foldText(rel.from_entity)) ??
				rel.from_entity;
			const toId =
				idRedirect.get(rel.to_entity) ?? nameRedirect.get(foldText(rel.to_entity)) ?? rel.to_entity;

			if (!this.entities.has(fromId) || !this.entities.has(toId) || fromId === toId) {
				continue;
			}

			let relType: string;
			try {
				relType = normalizeRelType(rel.type);
			} catch {
				continue;
			}

			const rid = relationId(fromId, relType, toId);
			const existing = this.relations.get(rid);
			if (existing) {
				this.relations.set(rid, {
					...existing,
					weight: existing.weight + 1,
					confidence: Math.max(existing.confidence, rel.confidence ?? 0.7),
					properties: { ...existing.properties, ...(rel.properties ?? {}) },
					evidence: dedupeEvidence(rid, existing.evidence, rel.evidence ?? [])
				});
			} else {
				this.relations.set(rid, {
					id: rid,
					from_entity: fromId,
					type: relType,
					to_entity: toId,
					weight: 1,
					confidence: rel.confidence ?? 0.7,
					properties: { ...(rel.properties ?? {}) },
					evidence: dedupeEvidence(rid, [], rel.evidence ?? [])
				});
			}
		}

		const entities = [...this.entities.values()].sort((a, b) => compareLex(a.id, b.id));
		const relations = [...this.relations.values()].sort((a, b) => compareLex(a.id, b.id));

		return {
			entities,
			relations,
			merges: [...this.merges],
			totalExtractedEntities: extraction.entities.length
		};
	}

	getEntities(): SelfGraphEntity[] {
		return [...this.entities.values()].sort((a, b) => compareLex(a.id, b.id));
	}

	getRelations(): SelfGraphRelation[] {
		return [...this.relations.values()].sort((a, b) => compareLex(a.id, b.id));
	}

	/**
	 * Breadth-first neighborhood walk mirroring SelfGraph's `graph.neighbors(id, { depth })`.
	 */
	neighbors(
		startId: string,
		depth = 1
	): {
		start: SelfGraphEntity | null;
		entities: SelfGraphEntity[];
		relations: SelfGraphRelation[];
	} {
		const start = this.entities.get(startId) ?? null;
		if (!start) return { start: null, entities: [], relations: [] };

		const visited = new Set<string>([startId]);
		let frontier = new Set<string>([startId]);
		const walkedRelations = new Map<string, SelfGraphRelation>();

		for (let hop = 0; hop < Math.max(1, depth); hop++) {
			const nextFrontier = new Set<string>();
			for (const rel of this.relations.values()) {
				const fromIn = frontier.has(rel.from_entity);
				const toIn = frontier.has(rel.to_entity);
				if (fromIn || toIn) {
					walkedRelations.set(rel.id, rel);
					const other = fromIn ? rel.to_entity : rel.from_entity;
					if (!visited.has(other)) {
						visited.add(other);
						nextFrontier.add(other);
					}
				}
			}
			if (nextFrontier.size === 0) break;
			frontier = nextFrontier;
		}

		return {
			start,
			entities: [...visited]
				.map((id) => this.entities.get(id))
				.filter((e): e is SelfGraphEntity => e !== undefined)
				.sort((a, b) => compareLex(a.id, b.id)),
			relations: [...walkedRelations.values()].sort((a, b) => compareLex(a.id, b.id))
		};
	}

	/**
	 * Renders current graph facts in SelfGraph's `insert.facts(...)` JSON interchange format.
	 */
	exportFacts(
		includedNodeIds?: ReadonlySet<string>,
		includedRelationIds?: ReadonlySet<string>
	): SelfGraphFactsDocument {
		const entities = this.getEntities().filter(
			(e) => !includedNodeIds || includedNodeIds.has(e.id)
		);
		const entityIdSet = new Set(entities.map((e) => e.id));
		const relations = this.getRelations().filter(
			(r) =>
				entityIdSet.has(r.from_entity) &&
				entityIdSet.has(r.to_entity) &&
				(!includedRelationIds || includedRelationIds.has(r.id))
		);

		return {
			schema_version: 'selfgraph-facts/0.2',
			generator: 'suvroghosh-in/knowledge-graph (browser SelfGraph core)',
			source_id: this.sourceId,
			source_version: this.sourceVersion,
			entities: entities.map((e) => ({
				id: e.id,
				type: e.type,
				name: e.name,
				...(e.aliases.length > 0 ? { aliases: [...e.aliases] } : {}),
				...(Object.keys(e.properties).length > 0 ? { properties: { ...e.properties } } : {})
			})),
			relations: relations.map((r) => ({
				id: r.id,
				from_entity: r.from_entity,
				type: r.type,
				to_entity: r.to_entity,
				...(Object.keys(r.properties).length > 0 ? { properties: { ...r.properties } } : {}),
				...(r.evidence.length > 0
					? {
							evidence: r.evidence.map((ev) => ({
								source_id: ev.source_id,
								...(ev.chunk_id ? { chunk_id: ev.chunk_id } : {}),
								quote: ev.quote,
								...(ev.start_offset !== null ? { start_offset: ev.start_offset } : {}),
								...(ev.end_offset !== null ? { end_offset: ev.end_offset } : {}),
								confidence: ev.confidence
							}))
						}
					: {})
			}))
		};
	}
}
