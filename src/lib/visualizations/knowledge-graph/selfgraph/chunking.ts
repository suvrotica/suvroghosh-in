/**
 * Browser-native port of hydra-db/selfgraph chunking (`typescript/src/chunking.ts`).
 *
 * Derived from HydraDB SelfGraph (https://github.com/hydra-db/selfgraph, Apache-2.0).
 * Copyright 2026 HydraDB. Preserves overlapping word-boundary token-estimated chunking
 * and ATX heading-aware Markdown section chunking with code-point offsets.
 */

import type { SelfGraphChunk } from '../types';
import { cpLen } from './ids';

const CHARS_PER_TOKEN = 4;
const WS_CHAR = /^\s$/u;
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/;
const CLOSING = /(?:^|[ \t]+)#+$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const FENCE_END = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;

export interface ChunkOptions {
	readonly max_tokens?: number;
	readonly overlap_tokens?: number;
}

export function countTokens(text: string): number {
	if (!text.trim()) return 0;
	return Math.max(1, Math.floor(cpLen(text) / CHARS_PER_TOKEN));
}

function resolveSizes(options: ChunkOptions): [number, number] {
	const maxTokens = Math.max(32, Math.floor(options.max_tokens ?? 512));
	const defaultOverlap = Math.min(64, Math.floor(maxTokens / 4));
	const overlapTokens = Math.max(
		0,
		Math.min(Math.floor(options.overlap_tokens ?? defaultOverlap), maxTokens - 1)
	);
	return [maxTokens, overlapTokens];
}

export function chunkByChars(text: string, sizeIn: number, overlapIn: number): SelfGraphChunk[] {
	const cps = Array.from(text);
	const space = cps.map((ch) => WS_CHAR.test(ch));
	const size = Math.max(1, sizeIn);
	const overlap = Math.max(0, Math.min(overlapIn, size - 1));
	const chunks: SelfGraphChunk[] = [];
	const n = cps.length;
	let start = 0;
	while (start < n && space[start]) start++;
	let index = 0;

	while (start < n) {
		let end = Math.min(start + size, n);
		if (end < n) {
			let cut = end;
			// Prefer paragraph or sentence boundary near the end of the window
			const sentenceMin = Math.floor(start + size * 0.65);
			let preferred = -1;
			for (let probe = end; probe >= sentenceMin; probe--) {
				if (cps[probe - 1] === '\n' && cps[probe - 2] === '\n') {
					preferred = probe;
					break;
				}
				if (
					preferred < 0 &&
					(cps[probe - 1] === '.' || cps[probe - 1] === '!' || cps[probe - 1] === '?') &&
					space[probe]
				) {
					preferred = probe;
				}
			}
			if (preferred > start) {
				end = preferred;
			} else {
				while (cut > start && !space[cut]) cut--;
				if (cut > start) end = cut;
			}
		}

		const piece = cps.slice(start, end).join('');
		if (piece.trim()) {
			chunks.push({ index, text: piece, start_offset: start, end_offset: end });
			index++;
		}
		if (end >= n) break;

		let next = Math.max(end - overlap, start + 1);
		while (next < end && !space[next - 1]) next++;
		while (next < n && space[next]) next++;
		start = next;
	}
	return chunks;
}

export function chunkText(text: string, options: ChunkOptions = {}): SelfGraphChunk[] {
	if (!text.trim()) return [];
	const [maxTokens, overlapTokens] = resolveSizes(options);
	return chunkByChars(text, maxTokens * CHARS_PER_TOKEN, overlapTokens * CHARS_PER_TOKEN);
}

export function chunkMarkdown(text: string, options: ChunkOptions = {}): SelfGraphChunk[] {
	if (!text.trim()) return [];
	const [maxTokens, overlapTokens] = resolveSizes(options);
	const sections: Array<[number, number, string]> = [[0, 0, '']];
	let path: Array<[number, string]> = [];
	let fence = '';
	let offset = 0;
	const rows = text.split('\n');
	const frontEnd =
		rows[0]?.replace(/\r$/, '') === '---'
			? rows.findIndex((row, i) => i > 0 && /^(---|\.\.\.)\r?$/.test(row))
			: 0;

	for (let number = 0; number < rows.length; number++) {
		const line = rows[number]!;
		const row = line.endsWith('\r') ? line.slice(0, -1) : line;
		const length = cpLen(line) + 1;
		const heading = HEADING.exec(row);
		const mark = FENCE.exec(row);
		if (frontEnd > 0 && number <= frontEnd) {
			// Skip YAML front matter
		} else if (fence) {
			const close = FENCE_END.exec(row);
			if (close?.[1]?.startsWith(fence)) fence = '';
		} else if (mark) {
			fence = mark[1]!;
		} else if (heading) {
			const level = heading[1]!.length;
			path = path.filter(([depth]) => depth < level);
			const headingTitle = (heading[2] ?? '').replace(CLOSING, '').replace(/^[ \t]+|[ \t]+$/g, '');
			path.push([level, headingTitle]);
			const names = path.map(([, title]) => title).filter(Boolean);
			sections.push([offset, offset + length, names.join(' > ')]);
		}
		offset += length;
	}

	const cps = Array.from(text);
	const chunks: SelfGraphChunk[] = [];
	sections.forEach(([start, body, section], i) => {
		const end = sections[i + 1]?.[0] ?? cps.length;
		if (!cps.slice(body, end).join('').trim()) return;
		const part = cps.slice(start, end).join('');
		const pieces = chunkByChars(part, maxTokens * CHARS_PER_TOKEN, overlapTokens * CHARS_PER_TOKEN);
		for (const piece of pieces) {
			chunks.push({
				index: chunks.length,
				text: piece.text,
				start_offset: start + piece.start_offset,
				end_offset: start + piece.end_offset,
				section
			});
		}
	});
	return chunks;
}
