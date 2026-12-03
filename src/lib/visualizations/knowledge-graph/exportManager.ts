/**
 * ExportManager — serializes generated knowledge graphs into standard interoperable formats:
 *   - SelfGraph Facts JSON (directly compatible with hydra-db/selfgraph `insert.facts(...)`)
 *   - Full Interactive Graph JSON (including clusters, metrics, and evidence quotes)
 *   - GraphML XML (compatible with Gephi, Cytoscape, yEd, NetworkX)
 *   - Mermaid Flowchart (mirroring SelfGraph `neighborsMermaid`)
 *   - Graphviz DOT (mirroring SelfGraph `neighborsDot`)
 *   - Obsidian Vault Markdown Bundle JSON (mirroring SelfGraph `obsidianVault`)
 */

import type { KnowledgeEdge, KnowledgeGraphResult, KnowledgeNode } from './types';
import { compareLex } from './selfgraph/ids';

export type ExportFormat =
	| 'selfgraph-facts'
	| 'graph-json'
	| 'graphml'
	| 'mermaid'
	| 'dot'
	| 'obsidian'
	| 'svg';

export interface ExportPayload {
	readonly format: ExportFormat;
	readonly fileName: string;
	readonly mimeType: string;
	readonly content: string;
}

function escapeXml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;');
}

function escapeMermaid(text: string): string {
	let out = '';
	for (const ch of text) {
		const code = ch.codePointAt(0) ?? 0;
		if (code < 0x20 || code === 0x7f || '"#&<>()[]{}|`'.includes(ch)) {
			out += `#${code};`;
		} else {
			out += ch;
		}
	}
	return out;
}

function escapeDot(text: string): string {
	return text
		.replace(/\\/g, '\\\\')
		.replace(/"/g, '\\"')
		.replace(/\n/g, '\\n')
		.replace(/\r/g, '\\r');
}

function baseStem(result: KnowledgeGraphResult): string {
	return result.document.sourceId || 'knowledge-graph';
}

export function exportSelfGraphFactsJson(result: KnowledgeGraphResult): string {
	return JSON.stringify(result.selfGraphFacts, null, 2);
}

export function exportFullGraphJson(
	result: KnowledgeGraphResult,
	nodes: readonly KnowledgeNode[] = result.nodes,
	edges: readonly KnowledgeEdge[] = result.edges
): string {
	return JSON.stringify(
		{
			generator: 'SuvroGhosh.IN Knowledge Graph Studio (powered by SelfGraph core)',
			source: {
				id: result.document.sourceId,
				fileName: result.document.fileName,
				version: result.sourceVersion,
				metrics: result.document.metrics
			},
			extractor: {
				mode: result.extractorMode,
				tier: result.extractorTier
			},
			stats: result.stats,
			clusters: result.clusters,
			nodes,
			edges,
			merges: result.merges
		},
		null,
		2
	);
}

export function exportGraphML(
	result: KnowledgeGraphResult,
	nodes: readonly KnowledgeNode[] = result.nodes,
	edges: readonly KnowledgeEdge[] = result.edges
): string {
	const lines: string[] = [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<graphml xmlns="http://graphml.graphdrawing.org/xmlns"',
		'         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"',
		'         xsi:schemaLocation="http://graphml.graphdrawing.org/xmlns http://graphml.graphdrawing.org/xmlns/1.0/graphml.xsd">',
		'  <key id="d_name" for="node" attr.name="name" attr.type="string"/>',
		'  <key id="d_category" for="node" attr.name="category" attr.type="string"/>',
		'  <key id="d_cluster" for="node" attr.name="cluster" attr.type="string"/>',
		'  <key id="d_mentions" for="node" attr.name="mentions" attr.type="int"/>',
		'  <key id="d_degree" for="node" attr.name="degree" attr.type="int"/>',
		'  <key id="d_description" for="node" attr.name="description" attr.type="string"/>',
		'  <key id="e_type" for="edge" attr.name="type" attr.type="string"/>',
		'  <key id="e_weight" for="edge" attr.name="weight" attr.type="double"/>',
		'  <key id="e_confidence" for="edge" attr.name="confidence" attr.type="double"/>',
		'  <key id="e_evidence" for="edge" attr.name="evidence" attr.type="string"/>',
		`  <graph id="${escapeXml(baseStem(result))}" edgedefault="directed">`
	];

	for (const node of [...nodes].sort((a, b) => compareLex(a.id, b.id))) {
		lines.push(`    <node id="${escapeXml(node.id)}">`);
		lines.push(`      <data key="d_name">${escapeXml(node.name)}</data>`);
		lines.push(`      <data key="d_category">${escapeXml(node.category)}</data>`);
		lines.push(`      <data key="d_cluster">${escapeXml(node.clusterLabel)}</data>`);
		lines.push(`      <data key="d_mentions">${node.mentionCount}</data>`);
		lines.push(`      <data key="d_degree">${node.degree}</data>`);
		if (node.description) {
			lines.push(`      <data key="d_description">${escapeXml(node.description)}</data>`);
		}
		lines.push('    </node>');
	}

	const nodeSet = new Set(nodes.map((n) => n.id));
	for (const edge of [...edges].sort((a, b) => compareLex(a.id, b.id))) {
		if (!nodeSet.has(edge.source) || !nodeSet.has(edge.target)) continue;
		lines.push(
			`    <edge id="${escapeXml(edge.id)}" source="${escapeXml(edge.source)}" target="${escapeXml(edge.target)}">`
		);
		lines.push(`      <data key="e_type">${escapeXml(edge.type)}</data>`);
		lines.push(`      <data key="e_weight">${edge.weight}</data>`);
		lines.push(`      <data key="e_confidence">${edge.confidence}</data>`);
		if (edge.evidence[0]?.quote) {
			lines.push(`      <data key="e_evidence">${escapeXml(edge.evidence[0].quote)}</data>`);
		}
		lines.push('    </edge>');
	}

	lines.push('  </graph>', '</graphml>');
	return lines.join('\n');
}

export function exportMermaid(
	nodes: readonly KnowledgeNode[],
	edges: readonly KnowledgeEdge[]
): string {
	const sortedNodes = [...nodes].sort((a, b) => compareLex(a.id, b.id));
	const idToShort = new Map(sortedNodes.map((n, i) => [n.id, `n${i}`]));
	const sortedEdges = [...edges]
		.filter((e) => idToShort.has(e.source) && idToShort.has(e.target))
		.sort((a, b) => compareLex(a.id, b.id));

	return [
		'flowchart LR',
		...sortedNodes.map(
			(n) => `    ${idToShort.get(n.id)}["${escapeMermaid(n.name)} (${escapeMermaid(n.category)})"]`
		),
		...sortedEdges.map(
			(e) =>
				`    ${idToShort.get(e.source)} -->|"${escapeMermaid(e.type)}"| ${idToShort.get(e.target)}`
		)
	].join('\n');
}

export function exportDot(
	nodes: readonly KnowledgeNode[],
	edges: readonly KnowledgeEdge[]
): string {
	const sortedNodes = [...nodes].sort((a, b) => compareLex(a.id, b.id));
	const idToShort = new Map(sortedNodes.map((n, i) => [n.id, `n${i}`]));
	const sortedEdges = [...edges]
		.filter((e) => idToShort.has(e.source) && idToShort.has(e.target))
		.sort((a, b) => compareLex(a.id, b.id));

	return [
		'digraph KnowledgeGraph {',
		'    rankdir=LR;',
		...sortedNodes.map(
			(n) =>
				`    "${idToShort.get(n.id)}" [label="${escapeDot(n.name)} (${escapeDot(n.category)})"];`
		),
		...sortedEdges.map(
			(e) =>
				`    "${idToShort.get(e.source)}" -> "${idToShort.get(e.target)}" [label="${escapeDot(e.type)}"];`
		),
		'}'
	].join('\n');
}

/**
 * Mirrors SelfGraph's `obsidianVault(...)`: one Markdown note per entity with
 * YAML frontmatter and outgoing `[[wikilinks]]`.
 */
export function exportObsidianVaultJson(
	nodes: readonly KnowledgeNode[],
	edges: readonly KnowledgeEdge[]
): string {
	const sortedNodes = [...nodes].sort((a, b) => compareLex(a.id, b.id));
	const stems = new Map<string, string>();
	const taken = new Set<string>();

	for (const n of sortedNodes) {
		const base = n.name.replace(/[\\/:*?"<>|#^[\]]/g, '-').trim() || n.id;
		let candidate = base;
		let suffix = 2;
		while (taken.has(candidate.toLowerCase())) {
			candidate = `${base} (${n.category}) ${suffix++}`;
		}
		taken.add(candidate.toLowerCase());
		stems.set(n.id, candidate);
	}

	const outgoing = new Map<string, string[]>();
	for (const e of [...edges].sort((a, b) => compareLex(a.id, b.id))) {
		const targetStem = stems.get(e.target);
		if (!targetStem) continue;
		const list = outgoing.get(e.source) ?? [];
		list.push(`- ${e.type} [[${targetStem}]]`);
		outgoing.set(e.source, list);
	}

	const vault: Record<string, string> = {};
	for (const n of sortedNodes) {
		const lines = [
			'---',
			`id: ${JSON.stringify(n.id)}`,
			`type: ${JSON.stringify(n.category)}`,
			`cluster: ${JSON.stringify(n.clusterLabel)}`
		];
		if (n.aliases.length > 0) {
			lines.push(`aliases: ${JSON.stringify(n.aliases)}`);
		}
		lines.push('---', `# ${n.name}`);
		if (n.description) {
			lines.push('', n.description);
		}
		const links = outgoing.get(n.id) ?? [];
		if (links.length > 0) {
			lines.push('', '## Links', ...links);
		}
		if (n.evidence.length > 0) {
			lines.push('', '## Source Excerpts', ...n.evidence.slice(0, 4).map((ev) => `> ${ev.quote}`));
		}
		vault[`${stems.get(n.id)}.md`] = `${lines.join('\n')}\n`;
	}

	return JSON.stringify(vault, null, 2);
}

export function buildExportPayload(
	format: Exclude<ExportFormat, 'svg'>,
	result: KnowledgeGraphResult,
	visibleNodes?: readonly KnowledgeNode[],
	visibleEdges?: readonly KnowledgeEdge[]
): ExportPayload {
	const stem = baseStem(result);
	const nodes = visibleNodes ?? result.nodes;
	const edges = visibleEdges ?? result.edges;

	switch (format) {
		case 'selfgraph-facts':
			return {
				format,
				fileName: `${stem}.selfgraph.json`,
				mimeType: 'application/json;charset=utf-8',
				content: exportSelfGraphFactsJson(result)
			};
		case 'graph-json':
			return {
				format,
				fileName: `${stem}.graph.json`,
				mimeType: 'application/json;charset=utf-8',
				content: exportFullGraphJson(result, nodes, edges)
			};
		case 'graphml':
			return {
				format,
				fileName: `${stem}.graphml`,
				mimeType: 'application/graphml+xml;charset=utf-8',
				content: exportGraphML(result, nodes, edges)
			};
		case 'mermaid':
			return {
				format,
				fileName: `${stem}.mmd`,
				mimeType: 'text/plain;charset=utf-8',
				content: exportMermaid(nodes, edges)
			};
		case 'dot':
			return {
				format,
				fileName: `${stem}.dot`,
				mimeType: 'text/vnd.graphviz;charset=utf-8',
				content: exportDot(nodes, edges)
			};
		case 'obsidian':
			return {
				format,
				fileName: `${stem}.obsidian-vault.json`,
				mimeType: 'application/json;charset=utf-8',
				content: exportObsidianVaultJson(nodes, edges)
			};
	}
}
