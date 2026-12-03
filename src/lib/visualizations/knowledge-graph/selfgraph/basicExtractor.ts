/**
 * Browser-native parity port of hydra-db/selfgraph's built-in LLM-free extractor
 * (`typescript/src/extraction/basic.ts` — `NERExtractor`).
 *
 * Derived from HydraDB SelfGraph (https://github.com/hydra-db/selfgraph, Apache-2.0).
 * Copyright 2026 HydraDB. Extracts capitalized runs as `Entity` nodes and links
 * consecutive entities within each sentence via `RELATED_TO`, preserving source quotes.
 */

import type {
	ProcessedDocument,
	SelfGraphChunk,
	SelfGraphEntityInput,
	SelfGraphEvidence,
	SelfGraphExtraction,
	SelfGraphExtractor,
	SelfGraphRelationInput
} from '../types';
import { chunkId, contentHash, entityId, sourceVersionId, utf8 } from './ids';

const CAP = /\p{Lu}[\p{L}\p{N}\p{M}&.'-]*(?:[ \t]+\p{Lu}[\p{L}\p{N}\p{M}&.'-]*)*/gu;
const STOPNAMES = new Set(
	'the a an he she it they we you i this that these those there here his her their our your its but and or if when while in on at for to of with by from as into'.split(
		' '
	)
);

function trimPunctuation(raw: string): string {
	return raw
		.replace(/^[.,;:!?"'()[\]]+|[.,;:!?"'()[\]]+$/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

export class SelfGraphBasicExtractor implements SelfGraphExtractor {
	readonly tier = 'regex';
	readonly name = 'SelfGraph NERExtractor (Regex Parity)';

	extract(document: ProcessedDocument, chunks: readonly SelfGraphChunk[]): SelfGraphExtraction {
		const sourceVersion = sourceVersionId(document.sourceId, contentHash(utf8(document.text)));
		const entityMap = new Map<
			string,
			{ name: string; evidence: SelfGraphEvidence[]; mentions: number }
		>();
		const relations: SelfGraphRelationInput[] = [];

		for (const chunk of chunks) {
			const cid = chunkId(sourceVersion, chunk.index);
			const sentenceRegex = /[^.!?\n]+(?:[.!?]+|$)/g;
			let match: RegExpExecArray | null;
			while ((match = sentenceRegex.exec(chunk.text)) !== null) {
				const sentence = match[0].trim();
				if (sentence.length < 3) continue;
				const sentenceStart = chunk.start_offset + match.index;
				const sentenceEnd = sentenceStart + match[0].length;

				const seenInSentence: string[] = [];
				const seenKeys = new Set<string>();
				for (const capMatch of sentence.matchAll(CAP)) {
					const cleaned = trimPunctuation(capMatch[0]);
					if (!cleaned || cleaned.length < 2) continue;
					const lower = cleaned.toLowerCase();
					if (STOPNAMES.has(lower)) continue;
					if (!seenKeys.has(lower)) {
						seenKeys.add(lower);
						seenInSentence.push(cleaned);
					}
				}

				const ev: SelfGraphEvidence = {
					source_id: document.sourceId,
					source_version: sourceVersion,
					chunk_id: cid,
					quote: sentence,
					start_offset: sentenceStart,
					end_offset: sentenceEnd,
					confidence: 0.65,
					...(chunk.section ? { section: chunk.section } : {})
				};

				for (const name of seenInSentence) {
					const eid = entityId('Entity', name);
					const rec = entityMap.get(eid);
					if (rec) {
						rec.mentions += 1;
						if (rec.evidence.length < 8) rec.evidence.push(ev);
					} else {
						entityMap.set(eid, { name, evidence: [ev], mentions: 1 });
					}
				}

				for (let i = 0; i + 1 < seenInSentence.length; i++) {
					const fromId = entityId('Entity', seenInSentence[i]!);
					const toId = entityId('Entity', seenInSentence[i + 1]!);
					if (fromId !== toId) {
						relations.push({
							from_entity: fromId,
							type: 'RELATED_TO',
							to_entity: toId,
							confidence: 0.55,
							properties: { basis: 'selfgraph-regex-adjacency' },
							evidence: [ev]
						});
					}
				}
			}
		}

		const entities: SelfGraphEntityInput[] = [...entityMap.entries()].map(([id, rec]) => ({
			id,
			type: 'Entity',
			name: rec.name,
			description: rec.evidence[0]?.quote ?? '',
			properties: { mentions: rec.mentions },
			evidence: rec.evidence
		}));

		return {
			entities,
			relations,
			warnings: [
				{
					code: 'basic_extraction',
					message:
						'Extracted locally using SelfGraph regex parity mode (no external API). Switch to Local NLP mode for semantic categories and verb-based relationships.'
				}
			]
		};
	}
}
