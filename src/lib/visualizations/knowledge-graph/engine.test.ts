import { describe, expect, it } from 'vitest';
import { blake2bHex } from './selfgraph/blake2b';
import { canonicalName, entityId, normalizeRelType, relationId, utf8 } from './selfgraph/ids';
import { chunkMarkdown, chunkText } from './selfgraph/chunking';
import {
	DefaultResolver,
	distinctNames,
	jaroWinkler,
	nameSimilarity
} from './selfgraph/resolution';
import { DocumentValidationError, processDocument, validateTxtFile } from './textProcessor';
import { generateKnowledgeGraph } from './knowledgeGraphGenerator';
import { buildExportPayload } from './exportManager';
import { SAMPLE_DOCUMENTS } from './samples';

describe('SelfGraph browser-native core parity', () => {
	it('computes RFC 7693 BLAKE2b digests matching standard test vectors', () => {
		// RFC 7693 standard 64-byte BLAKE2b("") test vector
		const empty64 = blake2bHex(new Uint8Array(0), 64);
		expect(empty64).toBe(
			'786a02f742015903c6c6fd852552d272912f4740e15847618a86e217f71f5419d25e1031afee585313896444934eb04b903a685b1448b755d56f701afe9be2ce'
		);
		// RFC 7693 BLAKE2b("abc") 64-byte vector
		const abc64 = blake2bHex(utf8('abc'), 64);
		expect(abc64).toBe(
			'ba80a53f981c4d0d6a2797b69f12f6e94c212f14685ac4b74b12bb6fdbffa2d17d87c5392aab792dc252d5de4533cc9518d38aa8dbf1925ab92386edd4009923'
		);
		// SelfGraph uses 12-byte (24-hex-char) digests
		expect(blake2bHex(utf8('selfgraph'), 12)).toHaveLength(24);
	});

	it('derives SelfGraph-compatible canonical entity and relation IDs', () => {
		expect(entityId('Person', 'Jane Doe')).toBe('person:jane-doe');
		expect(entityId('Organization', 'The Acme Corp.')).toBe('organization:acme');
		expect(entityId('Technology', 'C++')).toBe('technology:c-plus-plus');
		expect(entityId('Technology', 'C#')).toBe('technology:c-sharp');
		expect(canonicalName('Company', 'HydraDB Holdings LLC')).toBe('hydradb');
		expect(normalizeRelType('worksAt')).toBe('WORKS_AT');
		expect(normalizeRelType('built with')).toBe('BUILT_WITH');

		const rid = relationId('person:jane-doe', 'works at', 'organization:acme');
		expect(rid).toMatch(/^relation:[0-9a-f]{24}$/);
	});

	it('protects distinct names in SelfGraph DefaultResolver', () => {
		expect(distinctNames('GPT-4', 'GPT-5')).toBe(true);
		expect(distinctNames('Model A', 'Model B')).toBe(true);
		expect(distinctNames('Bobby Tables Jr', 'Bobby Tables')).toBe(true);
		expect(distinctNames('Katherine Smith', 'Katherine Jones')).toBe(true);
		expect(distinctNames('Jonathan Smithers', 'Jon Smithers')).toBe(false);
		expect(jaroWinkler('martha', 'marhta')).toBeGreaterThan(0.95);
		expect(nameSimilarity('SelfGraph', 'SelfGraph')).toBe(1);

		const resolver = new DefaultResolver({ fuzzy: true, threshold: 0.9 });
		const existing = [
			{
				id: 'technology:gpt-4',
				type: 'Technology' as const,
				name: 'GPT-4',
				aliases: [],
				description: '',
				properties: {},
				evidence: [],
				mentionCount: 1
			},
			{
				id: 'concept:knowledge-graph',
				type: 'Concept' as const,
				name: 'Knowledge Graph',
				aliases: ['KG'],
				description: '',
				properties: {},
				evidence: [],
				mentionCount: 2
			}
		];

		// GPT-5 must NOT merge with GPT-4
		expect(resolver.resolve({ type: 'Technology', name: 'GPT-5' }, existing).target_id).toBeNull();
		// Alias KG MUST merge with Knowledge Graph
		const aliasMatch = resolver.resolve({ type: 'Concept', name: 'KG' }, existing);
		expect(aliasMatch.target_id).toBe('concept:knowledge-graph');
		expect(aliasMatch.reason).toBe('alias');
	});

	it('splits plain text and Markdown into offset-accurate chunks', () => {
		const sample = SAMPLE_DOCUMENTS[0]!;
		const mdChunks = chunkMarkdown(sample.text, { max_tokens: 180 });
		expect(mdChunks.length).toBeGreaterThanOrEqual(4);
		expect(mdChunks.some((c) => c.section?.includes('Early Foundations'))).toBe(true);
		for (const chunk of mdChunks) {
			expect(chunk.end_offset).toBeGreaterThan(chunk.start_offset);
		}

		const plainChunks = chunkText('Alpha beta gamma. '.repeat(200), { max_tokens: 120 });
		expect(plainChunks.length).toBeGreaterThan(1);
	});
});

describe('TextProcessor validation', () => {
	it('rejects empty, binary, oversized, and unsupported inputs cleanly', () => {
		expect(() => processDocument('   \n  ')).toThrow(DocumentValidationError);
		expect(() => processDocument('hello\u0000world')).toThrow(DocumentValidationError);
		expect(() =>
			validateTxtFile({ name: 'report.pdf', size: 1024, type: 'application/pdf' })
		).toThrow(DocumentValidationError);
		expect(() =>
			validateTxtFile({ name: 'huge.txt', size: 5 * 1024 * 1024, type: 'text/plain' })
		).toThrow(DocumentValidationError);
	});
});

describe('KnowledgeGraphGenerator end-to-end grounded extraction', () => {
	it('extracts grounded entities, semantic relationships, and clusters from real text without fabrication', () => {
		const sample = SAMPLE_DOCUMENTS[0]!;
		const result = generateKnowledgeGraph(sample.text, sample.fileName);

		expect(result.nodes.length).toBeGreaterThanOrEqual(15);
		expect(result.edges.length).toBeGreaterThanOrEqual(15);
		expect(result.clusters.length).toBeGreaterThanOrEqual(2);

		const names = new Set(result.nodes.map((n) => n.name));
		expect(names.has('SelfGraph')).toBe(true);
		expect(names.has('HydraDB')).toBe(true);
		expect(names.has('Tim Berners-Lee')).toBe(true);
		expect(names.has('Knowledge Graph')).toBe(true);

		// Verify acronym alias resolution merged KG into Knowledge Graph (not a separate KG node)
		const kgNode = result.nodes.find((n) => n.name === 'Knowledge Graph');
		expect(kgNode?.aliases.includes('KG')).toBe(true);
		expect(names.has('KG')).toBe(false);

		// Every single edge quote must appear verbatim inside the source text
		for (const edge of result.edges) {
			expect(edge.evidence.length).toBeGreaterThan(0);
			for (const ev of edge.evidence) {
				expect(sample.text.includes(ev.quote)).toBe(true);
			}
		}

		// Should detect real semantic relation types (not just generic co-occurrence)
		const relTypes = new Set(result.edges.map((e) => e.type));
		expect([...relTypes].some((t) => t !== 'CO_OCCURS_WITH' && t !== 'RELATED_TO')).toBe(true);
	});

	it('accurately classifies categories and semantic relations across diverse domains', () => {
		const kg = generateKnowledgeGraph(SAMPLE_DOCUMENTS[0]!.text, SAMPLE_DOCUMENTS[0]!.fileName);
		const catOf = (res: typeof kg, name: string) =>
			res.nodes.find((n) => n.name.toLowerCase() === name.toLowerCase())?.category;

		expect(catOf(kg, 'Tim Berners-Lee')).toBe('Person');
		expect(catOf(kg, 'CERN')).toBe('Organization');
		expect(catOf(kg, 'Geneva')).toBe('Location');
		expect(catOf(kg, 'SelfGraph')).toBe('Technology');

		const calcutta = generateKnowledgeGraph(
			SAMPLE_DOCUMENTS[2]!.text,
			SAMPLE_DOCUMENTS[2]!.fileName
		);
		expect(catOf(calcutta, 'Calcutta')).toBe('Location');
		expect(catOf(calcutta, 'Rabindranath Tagore')).toBe('Person');
		expect(catOf(calcutta, 'Jagadish Chandra Bose')).toBe('Person');
		expect(catOf(calcutta, 'Presidency College')).toBe('Organization');

		const foundedEdge = calcutta.edges.find(
			(e) =>
				e.type === 'FOUNDED' &&
				(e.source.includes('sircar') || e.source.includes('tagore') || e.source.includes('bose'))
		);
		expect(foundedEdge).toBeDefined();

		const energy = generateKnowledgeGraph(SAMPLE_DOCUMENTS[1]!.text, SAMPLE_DOCUMENTS[1]!.fileName);
		expect(catOf(energy, 'International Energy Agency')).toBe('Organization');
		expect(catOf(energy, 'Paris')).toBe('Location');
		expect(catOf(energy, 'Texas')).toBe('Location');
		// Acronym IEA should merge as alias of International Energy Agency
		const ieaNode = energy.nodes.find((n) => n.name === 'International Energy Agency');
		expect(ieaNode?.aliases.includes('IEA')).toBe(true);
	});

	it('supports SelfGraph baseline regex parity mode', () => {
		const sample = SAMPLE_DOCUMENTS[2]!;
		const result = generateKnowledgeGraph(sample.text, sample.fileName, {
			extractorMode: 'selfgraph-regex'
		});
		expect(result.extractorTier).toBe('regex');
		expect(result.nodes.length).toBeGreaterThan(8);
		expect(result.edges.every((e) => e.type === 'RELATED_TO')).toBe(true);
		expect(result.warnings.some((w) => w.code === 'basic_extraction')).toBe(true);
	});

	it('handles large multi-thousand-word documents quickly without duplicate IDs', () => {
		const block = SAMPLE_DOCUMENTS.map((s) => s.text).join('\n\n');
		const largeText = Array.from({ length: 8 }, (_, i) => `${block}\n\nNote batch ${i + 1}.`).join(
			'\n\n'
		);
		const result = generateKnowledgeGraph(largeText, 'large-corpus.txt', { maxNodes: 80 });

		expect(result.document.metrics.wordCount).toBeGreaterThan(5000);
		expect(result.nodes.length).toBeLessThanOrEqual(80);
		expect(new Set(result.nodes.map((n) => n.id)).size).toBe(result.nodes.length);
		expect(new Set(result.edges.map((e) => e.id)).size).toBe(result.edges.length);
		expect(result.stats.processingMs).toBeLessThan(5000);
	});

	it('exports valid SelfGraph Facts JSON, GraphML, Mermaid, DOT, and Obsidian Vault', () => {
		const sample = SAMPLE_DOCUMENTS[1]!;
		const result = generateKnowledgeGraph(sample.text, sample.fileName);

		const facts = buildExportPayload('selfgraph-facts', result);
		const parsedFacts = JSON.parse(facts.content);
		expect(parsedFacts.entities.length).toBe(result.nodes.length);
		expect(parsedFacts.relations.length).toBe(result.edges.length);

		const graphml = buildExportPayload('graphml', result);
		expect(graphml.content).toContain('<graphml ');
		expect(graphml.content).toContain('<node id=');
		expect(graphml.content).toContain('<edge id=');

		const mermaid = buildExportPayload('mermaid', result);
		expect(mermaid.content.startsWith('flowchart LR')).toBe(true);

		const dot = buildExportPayload('dot', result);
		expect(dot.content.startsWith('digraph KnowledgeGraph {')).toBe(true);

		const obsidian = buildExportPayload('obsidian', result);
		const vault = JSON.parse(obsidian.content);
		expect(Object.keys(vault).length).toBe(result.nodes.length);
	});
});
