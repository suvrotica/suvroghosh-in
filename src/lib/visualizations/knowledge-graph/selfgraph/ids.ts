/**
 * Browser-native port of hydra-db/selfgraph canonical ID derivation (`typescript/src/ids.ts`).
 *
 * Derived from HydraDB SelfGraph (https://github.com/hydra-db/selfgraph, Apache-2.0).
 * Copyright 2026 HydraDB. Adapted for browser-local execution in SuvroGhosh.IN without
 * Node-only dependencies while preserving exact canonical ID and hash semantics.
 */

import type { SelfGraphEvidence } from '../types';
import { blake2bHex, concatBytes } from './blake2b';

const encoder = new TextEncoder();

const SYMBOL_WORDS: readonly (readonly [string, string])[] = [
	['+', ' plus '],
	['#', ' sharp ']
];

const CAMEL = /(?<=[a-z])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/g;
const DIGIT_LETTER = /(?<=[0-9])(?=[A-Z])/g;
const NON_IDENT = /[^\p{L}\p{N}\p{M}]+/gu;
const PUNCT = /[^\p{L}\p{N}\p{M}\s]+/gu;
const FORMAT_CHARS = /\p{Cf}/gu;

const ENTITY_SUFFIXES = new Set([
	'inc',
	'incorporated',
	'corp',
	'corporation',
	'co',
	'company',
	'ltd',
	'limited',
	'llc',
	'llp',
	'lp',
	'plc',
	'group',
	'holdings',
	'gmbh',
	'ag',
	'sa',
	'nv',
	'the'
]);

const ORG_TYPES = new Set([
	'company',
	'organization',
	'organisation',
	'org',
	'corporation',
	'corp',
	'business',
	'firm',
	'institution',
	'agency',
	'employer',
	'vendor',
	'bank'
]);

export function utf8(text: string): Uint8Array {
	return encoder.encode(text);
}

export function cpLen(text: string): number {
	return Array.from(text).length;
}

export function compareLex(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}

export function hashParts(...parts: Array<string | null | undefined>): string {
	const chunks: Uint8Array[] = [];
	for (const part of parts) {
		if (part === null || part === undefined) {
			chunks.push(utf8('N\x00'));
			continue;
		}
		chunks.push(utf8(`S${cpLen(part)}\x00`), utf8(part), utf8('\x00'));
	}
	return blake2bHex(concatBytes(chunks), 12);
}

export function normalizeText(value: string): string {
	return value.normalize('NFC');
}

export function slug(text: string): string {
	return normalizeText(text.trim().toLowerCase().replace(/\s+/g, '-'));
}

export function isOrgType(type: string): boolean {
	return ORG_TYPES.has(slug(normalizeText(type)));
}

export function spellSymbols(text: string): string {
	return SYMBOL_WORDS.reduce((out, [symbol, word]) => out.replaceAll(symbol, word), text);
}

export function wordRuns(text: string): string[] {
	return text
		.replace(NON_IDENT, '_')
		.split('_')
		.filter((run) => run.length > 0);
}

export function canonicalName(type: string, rawName: string): string {
	const cleaned = spellSymbols(
		normalizeText(rawName.replace(FORMAT_CHARS, '').trim().toLowerCase())
	).replace(PUNCT, ' ');
	let words = cleaned.split(/\s+/).filter(Boolean);
	if (isOrgType(type)) {
		if (words.length > 0 && words[0] === 'the') words = words.slice(1);
		while (words.length > 1 && ENTITY_SUFFIXES.has(words[words.length - 1]!)) {
			words = words.slice(0, -1);
		}
	}
	return words.length > 0 ? words.join('-') : slug(rawName);
}

export function entityId(type: string, name: string): string {
	const t = normalizeText(type).trim();
	const n = name.trim();
	if (!t || t.includes(':')) {
		throw new Error(`Invalid entity type: ${JSON.stringify(type)}`);
	}
	if (!n) {
		throw new Error('Entity name cannot be empty');
	}
	return `${slug(t)}:${canonicalName(t, n)}`;
}

export function canonicalId(eid: string): string {
	const at = eid.indexOf(':');
	if (at < 0) return eid;
	return `${slug(eid.slice(0, at))}:${slug(eid.slice(at + 1))}`;
}

export function normalizeRelType(type: string): string {
	const split = normalizeText(type).trim().replace(CAMEL, '_');
	const normalized = normalizeText(
		split
			.toLowerCase()
			.replace(NON_IDENT, '_')
			.replace(/^_+|_+$/g, '')
			.toUpperCase()
			.replace(DIGIT_LETTER, '_')
	);
	if (!normalized) {
		throw new Error('Relation type cannot be empty');
	}
	return normalized;
}

export function relationId(fromEntity: string, type: string, toEntity: string): string {
	return `relation:${hashParts(canonicalId(fromEntity), normalizeRelType(type), canonicalId(toEntity))}`;
}

export function contentHash(content: Uint8Array): string {
	return blake2bHex(content, 12);
}

export function sourceVersionId(sourceId: string, contentHashHex: string): string {
	return `sv:${hashParts(sourceId, contentHashHex)}`;
}

export function chunkId(sourceVersion: string, index: number): string {
	return `${sourceVersion}:chunk:${index}`;
}

export function evidenceId(targetId: string, ev: SelfGraphEvidence): string {
	const offset = (o: number | null): string | null => (o === null ? null : String(o));
	return `evidence:${hashParts(
		targetId,
		ev.source_id,
		ev.source_version,
		ev.chunk_id,
		ev.quote,
		offset(ev.start_offset),
		offset(ev.end_offset)
	)}`;
}

export function entityMergeId(survivorId: string, absorbedId: string): string {
	return `entitymerge:${hashParts(survivorId, absorbedId)}`;
}
