/**
 * TextProcessor — validates, normalizes, and measures uploaded or pasted TXT documents.
 * Runs 100% in browser/worker memory with strict safety bounds and zero storage/API calls.
 */

import type { DocumentMetrics, ProcessedDocument } from './types';
import { countTokens } from './selfgraph/chunking';

export const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024; // 2 MB hard safety ceiling
export const MAX_DOCUMENT_CHARS = 600_000; // ~90,000-100,000 words
export const LARGE_DOCUMENT_WARNING_WORDS = 8_000;

export class DocumentValidationError extends Error {
	readonly code: 'EMPTY' | 'TOO_LARGE' | 'INVALID_FORMAT' | 'BINARY_CONTENT';

	constructor(code: 'EMPTY' | 'TOO_LARGE' | 'INVALID_FORMAT' | 'BINARY_CONTENT', message: string) {
		super(message);
		this.name = 'DocumentValidationError';
		this.code = code;
	}
}

export function formatByteSize(bytes: number): string {
	if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function sanitizeFileName(raw: string | null | undefined): string {
	const cleaned = Array.from(raw ?? '', (ch) => {
		const code = ch.codePointAt(0) ?? 0;
		return code < 0x20 || '/\\:*?"<>|'.includes(ch) ? ' ' : ch;
	})
		.join('')
		.replace(/\s+/g, ' ')
		.trim();
	return cleaned.slice(0, 120) || 'pasted-document.txt';
}

export function computeDocumentMetrics(
	text: string,
	fileName = 'pasted-document.txt'
): DocumentMetrics {
	const byteSize = new TextEncoder().encode(text).length;
	const normalized = text.replace(/\r\n?/g, '\n');
	const trimmed = normalized.trim();
	const characterCount = normalized.length;
	const wordCount = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
	const lineCount = trimmed ? normalized.split('\n').length : 0;
	const paragraphCount = trimmed
		? trimmed.split(/\n\s*\n+/).filter((p) => p.trim().length > 0).length
		: 0;
	const sentenceCount = trimmed
		? trimmed
				.split(/(?<=[.!?])\s+|\n{2,}/)
				.map((s) => s.trim())
				.filter((s) => s.length > 2).length
		: 0;
	const estimatedTokens = countTokens(normalized);

	return {
		fileName: sanitizeFileName(fileName),
		byteSize,
		characterCount,
		wordCount,
		lineCount,
		sentenceCount,
		paragraphCount,
		estimatedTokens
	};
}

export function validateTxtFile(file: { name: string; size: number; type?: string }): void {
	const lowerName = file.name.toLowerCase();
	const allowedExtension =
		lowerName.endsWith('.txt') || lowerName.endsWith('.md') || lowerName.endsWith('.text');
	const allowedMime =
		!file.type ||
		file.type.startsWith('text/plain') ||
		file.type.startsWith('text/markdown') ||
		file.type === 'application/octet-stream';

	if (!allowedExtension && !allowedMime) {
		throw new DocumentValidationError(
			'INVALID_FORMAT',
			`Unsupported file "${file.name}". Please upload a plain-text (.txt) document.`
		);
	}
	if (file.size === 0) {
		throw new DocumentValidationError(
			'EMPTY',
			`The file "${file.name}" is empty. Choose a TXT document containing text.`
		);
	}
	if (file.size > MAX_DOCUMENT_BYTES) {
		throw new DocumentValidationError(
			'TOO_LARGE',
			`The file "${file.name}" (${formatByteSize(file.size)}) exceeds the ${formatByteSize(MAX_DOCUMENT_BYTES)} browser processing limit.`
		);
	}
}

export function processDocument(
	rawText: string,
	fileName = 'pasted-document.txt'
): ProcessedDocument {
	if (typeof rawText !== 'string') {
		throw new DocumentValidationError('INVALID_FORMAT', 'Document input must be plain text.');
	}

	// Reject binary payloads containing NUL bytes or excessive non-printable control characters
	if (rawText.includes('\u0000')) {
		throw new DocumentValidationError(
			'BINARY_CONTENT',
			'This file appears to contain binary NUL bytes rather than plain UTF-8 text.'
		);
	}

	// Strip UTF-8 BOM and normalize line endings
	const normalized = rawText.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');

	// Detect accidental binary content (e.g. renamed PDF/ZIP/PNG)
	const sampleSlice = normalized.slice(0, 4096);
	let controlCount = 0;
	for (let i = 0; i < sampleSlice.length; i++) {
		const code = sampleSlice.charCodeAt(i);
		if ((code < 9 || (code > 13 && code < 32)) && code !== 27) {
			controlCount++;
		}
	}
	if (sampleSlice.length > 0 && controlCount / sampleSlice.length > 0.05) {
		throw new DocumentValidationError(
			'BINARY_CONTENT',
			'This file looks like binary data rather than a plain-text (.txt) file.'
		);
	}

	const cleaned = normalized.trim();
	if (!cleaned) {
		throw new DocumentValidationError(
			'EMPTY',
			'Please upload a .txt file or paste some text before generating a knowledge graph.'
		);
	}

	const byteSize = new TextEncoder().encode(normalized).length;
	if (byteSize > MAX_DOCUMENT_BYTES || normalized.length > MAX_DOCUMENT_CHARS) {
		throw new DocumentValidationError(
			'TOO_LARGE',
			`Document size (${formatByteSize(byteSize)}, ${normalized.length.toLocaleString()} characters) exceeds the ${formatByteSize(MAX_DOCUMENT_BYTES)} / ${MAX_DOCUMENT_CHARS.toLocaleString()}-character browser processing limit.`
		);
	}

	const metrics = computeDocumentMetrics(normalized, fileName);
	if (metrics.wordCount < 3) {
		throw new DocumentValidationError(
			'EMPTY',
			'Please provide at least a short sentence or paragraph (3+ words) so entities and relationships can be extracted.'
		);
	}

	const warnings: string[] = [];
	if (metrics.wordCount >= LARGE_DOCUMENT_WARNING_WORDS) {
		warnings.push(
			`Large document detected (${metrics.wordCount.toLocaleString()} words). Automatic SelfGraph chunking and entity ranking are active to keep graph visualization responsive.`
		);
	}

	const isMarkdownLike = /^ {0,3}#{1,6}[ \t]+\S/m.test(normalized);
	const safeName = sanitizeFileName(fileName);
	const sourceId =
		safeName
			.toLowerCase()
			.replace(/\.[^.]+$/, '')
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '') || 'document';

	return {
		sourceId,
		fileName: safeName,
		text: normalized,
		isMarkdownLike,
		metrics,
		warnings
	};
}
