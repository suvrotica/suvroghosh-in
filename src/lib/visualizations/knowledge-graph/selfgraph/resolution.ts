/**
 * Browser-native port of hydra-db/selfgraph deterministic entity resolution (`typescript/src/resolution.ts`).
 *
 * Derived from HydraDB SelfGraph (https://github.com/hydra-db/selfgraph, Apache-2.0).
 * Copyright 2026 HydraDB. Implements Jaro-Winkler similarity, token Jaccard overlap,
 * SelfGraph's `distinctNames` guard (preventing false merges across numbers, single-letter
 * designators, generational suffixes, and mismatched multi-word names), and DefaultResolver.
 */

import type { EntityCategory, SelfGraphEntity, SelfGraphEntityInput } from '../types';
import { compareLex, cpLen, entityId, normalizeText, spellSymbols, wordRuns } from './ids';

const DEFAULT_THRESHOLD = 0.9;
const ALIAS_CONFIDENCE = 0.95;
const PREFIX_LIMIT = 4;
const PREFIX_SCALE = 0.1;
const GENERATIONAL = new Set(['jr', 'sr', 'ii', 'iii', 'iv']);
const DIGITS = /\d+/g;
const DECIMAL_CHAR = /^\d$/;

export interface ResolutionDecision {
	readonly target_id: string | null;
	readonly confidence: number;
	readonly reason: 'id' | 'alias' | 'similarity' | 'no_match';
}

export function foldText(text: string): string {
	return normalizeText(text).trim().toLowerCase().replace(/\s+/g, ' ');
}

export function contentTokens(text: string): Set<string> {
	return new Set(wordRuns(spellSymbols(foldText(text))).filter((token) => token.length > 0));
}

export function jaroWinkler(a: string, b: string): number {
	if (a === b) return 1;
	const x = Array.from(a);
	const y = Array.from(b);
	const la = x.length;
	const lb = y.length;
	if (!la || !lb) return 0;

	const window = Math.max(Math.floor(Math.max(la, lb) / 2) - 1, 0);
	const aHit = new Array<boolean>(la).fill(false);
	const bHit = new Array<boolean>(lb).fill(false);
	let matches = 0;

	for (let i = 0; i < la; i++) {
		const start = Math.max(0, i - window);
		const end = Math.min(lb, i + window + 1);
		for (let j = start; j < end; j++) {
			if (!bHit[j] && y[j] === x[i]) {
				aHit[i] = true;
				bHit[j] = true;
				matches++;
				break;
			}
		}
	}
	if (!matches) return 0;

	let transposed = 0;
	let j = 0;
	for (let i = 0; i < la; i++) {
		if (!aHit[i]) continue;
		while (!bHit[j]) j++;
		if (x[i] !== y[j]) transposed++;
		j++;
	}

	const jaro = (matches / la + matches / lb + (matches - transposed / 2) / matches) / 3;
	let prefix = 0;
	for (let i = 0; i < Math.min(PREFIX_LIMIT, la, lb); i++) {
		if (x[i] !== y[i]) break;
		prefix++;
	}
	return jaro + prefix * PREFIX_SCALE * (1 - jaro);
}

export function tokenJaccard(a: string, b: string): number {
	const ta = contentTokens(a);
	const tb = contentTokens(b);
	if (!ta.size || !tb.size) return 0;
	let shared = 0;
	for (const token of ta) {
		if (tb.has(token)) shared++;
	}
	return shared / (ta.size + tb.size - shared);
}

export function nameSimilarity(a: string, b: string): number {
	return Math.max(jaroWinkler(foldText(a), foldText(b)), tokenJaccard(a, b));
}

function distinguishers(tokens: string[]): [string[], string[], string[]] {
	const digits = tokens
		.flatMap((t) => Array.from(t.matchAll(DIGITS), (m) => m[0]))
		.sort(compareLex);
	const letters = tokens.filter((t) => cpLen(t) === 1 && !DECIMAL_CHAR.test(t)).sort(compareLex);
	const generations = tokens.filter((t) => GENERATIONAL.has(t)).sort(compareLex);
	return [digits, letters, generations];
}

function words(name: string): string[] {
	return wordRuns(spellSymbols(foldText(name)));
}

function covered(mine: string[], others: string[], threshold: number): boolean {
	return mine.every((w) =>
		others.some((o) => w.startsWith(o) || o.startsWith(w) || jaroWinkler(w, o) >= threshold)
	);
}

/**
 * SelfGraph `distinctNames` guard: prevents false similarity merges when digit runs,
 * generational suffixes (Jr/Sr/II/III/IV), single-letter designators (Model A vs Model B),
 * or multi-word components diverge.
 */
export function distinctNames(a: string, b: string, threshold = DEFAULT_THRESHOLD): boolean {
	const wordsA = words(a);
	const wordsB = words(b);
	const [digitsA, lettersA, generationsA] = distinguishers(wordsA);
	const [digitsB, lettersB, generationsB] = distinguishers(wordsB);
	const same = (x: string[], y: string[]) =>
		x.length === y.length && x.every((token, i) => token === y[i]);

	if (!same(digitsA, digitsB) || !same(generationsA, generationsB)) return true;
	if (lettersA.length > 0 && lettersB.length > 0 && !same(lettersA, lettersB)) return true;
	if (wordsA.length < 2 || wordsB.length < 2) return false;

	return (
		(wordsA.length <= wordsB.length && !covered(wordsA, wordsB, threshold)) ||
		(wordsB.length <= wordsA.length && !covered(wordsB, wordsA, threshold))
	);
}

function surfaceForms(name: string, aliases: readonly string[] = []): Set<string> {
	const set = new Set<string>();
	for (const form of [name, ...aliases]) {
		const f = foldText(form);
		if (f) set.add(f);
	}
	return set;
}

function hasOverlap(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
	for (const value of a) {
		if (b.has(value)) return true;
	}
	return false;
}

function typesCompatible(a: EntityCategory, b: EntityCategory): boolean {
	if (a === b) return true;
	if (a === 'Entity' || b === 'Entity') return true;
	if ((a === 'Concept' && b === 'Topic') || (a === 'Topic' && b === 'Concept')) return true;
	return false;
}

export class DefaultResolver {
	readonly fuzzy: boolean;
	readonly threshold: number;

	constructor(options: { fuzzy?: boolean; threshold?: number } = {}) {
		this.fuzzy = options.fuzzy ?? true;
		this.threshold = Math.min(1, Math.max(0.75, options.threshold ?? DEFAULT_THRESHOLD));
	}

	resolve(
		candidate: SelfGraphEntityInput,
		existing: readonly SelfGraphEntity[]
	): ResolutionDecision {
		const cid = candidate.id || entityId(candidate.type, candidate.name);
		const candidateForms = surfaceForms(candidate.name, candidate.aliases);
		let best: { id: string; confidence: number; reason: 'id' | 'alias' | 'similarity' } | null =
			null;

		for (const ent of existing) {
			let hit: { confidence: number; reason: 'id' | 'alias' | 'similarity' } | null = null;
			if (cid === ent.id) {
				hit = { confidence: 1, reason: 'id' };
			} else if (
				typesCompatible(candidate.type, ent.type) &&
				hasOverlap(candidateForms, surfaceForms(ent.name, ent.aliases))
			) {
				hit = { confidence: ALIAS_CONFIDENCE, reason: 'alias' };
			} else if (
				this.fuzzy &&
				typesCompatible(candidate.type, ent.type) &&
				!distinctNames(candidate.name, ent.name, this.threshold)
			) {
				const sim = nameSimilarity(candidate.name, ent.name);
				if (sim >= this.threshold) {
					hit = { confidence: sim, reason: 'similarity' };
				}
			}

			if (!hit) continue;
			if (
				best === null ||
				hit.confidence > best.confidence ||
				(hit.confidence === best.confidence && compareLex(ent.id, best.id) < 0)
			) {
				best = { id: ent.id, confidence: hit.confidence, reason: hit.reason };
			}
		}

		if (!best) {
			return { target_id: null, confidence: 0, reason: 'no_match' };
		}
		return { target_id: best.id, confidence: best.confidence, reason: best.reason };
	}
}
