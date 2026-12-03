# ADR 0029: Browser-local SelfGraph TXT-to-Knowledge-Graph Studio

- **Date:** 2026-12-03
- **Status:** Accepted

## Context

The blog requires a production-ready, embeddable TXT-to-Knowledge-Graph explorer built on HydraDB's
open-source SelfGraph project (`https://github.com/hydra-db/selfgraph`, `@hydradb/selfgraph` v0.2.2,
Apache-2.0 — note that the prompt URL `hydra-db/selfgraphthis` returns 404). The owner explicitly
requires **no paid services and no external API keys**, no unnecessary storage of uploaded documents,
non-blocking processing of multi-thousand-word `.txt` files, and style-isolated blog embedding via
iframe, JavaScript snippet, or native Svelte component.

Inspecting `@hydradb/selfgraph` v0.2.2 established two constraints:

1. Its published TypeScript entry point is Node-only (`node:fs`, `node:async_hooks`,
   `node:child_process`, `neo4j-driver`, `commander`) and targets external graph databases
   (Neo4j, Memgraph, FalkorDB, HydraDB, or native C++ Kuzu).
2. Its built-in LLM-free fallback (`NERExtractor`) only links consecutive capitalized runs with
   generic `RELATED_TO` edges, whereas its `Extractor` protocol explicitly allows plugging in richer
   deterministic extractors while reusing SelfGraph's chunking, canonical IDs, `DefaultResolver`,
   evidence provenance, and export contracts.

## Decision

1. **Browser-native SelfGraph core (zero API, zero server cost):** Port SelfGraph's core Apache-2.0
   algorithms (`ids.ts` with pure-TS RFC 7693 BLAKE2b, `chunking.ts`, `resolution.ts` with
   `DefaultResolver` + `distinctNames` guard, `schema.ts`, `basicExtractor.ts`, and an ephemeral
   `InMemoryGraphStore`) into `src/lib/visualizations/knowledge-graph/selfgraph/`.
2. **Deterministic zero-API Local NLP Extractor + Louvain Clustering in a Web Worker:** Implement
   `LocalNLPExtractor` (multi-signal proper/technical entity extraction, parenthetical acronym
   merging, salient lowercase concept keyphrases, context-weighted category classification, and
   syntactic verb/passive/appositive/spatial relationship extraction grounded in verbatim sentence
   excerpts and character offsets) alongside `SelfGraphBasicExtractor` (exact upstream regex parity)
   and `graphology` + `graphology-communities-louvain` clustering inside `graph.worker.ts`.
3. **Interactive D3 SVG Explorer & Portable Exporters:** Render four interactive layouts (`force`,
   `radial-clusters`, `concentric`, `hierarchical`) with zoom, pan, node dragging/pinning, 1-hop
   highlighting, search, category/relation/cluster filtering, and client-side export to SelfGraph
   Facts JSON, GraphML, Graph JSON, Mermaid, Graphviz DOT, Obsidian Vault JSON, and SVG.
4. **Scoped same-origin embed boundary:** Keep `/tools/knowledge-graph` prerendered with default
   `X-Frame-Options: DENY` / `frame-ancestors 'none'`. Serve `/tools/knowledge-graph/embed`
   (`prerender = false`, `noindex, nofollow`) with route-scoped `X-Frame-Options: SAMEORIGIN` and
   CSP `frame-ancestors 'self'` in `src/hooks.server.ts` and `vercel.json`, accompanied by the
   zero-dependency `static/embed/knowledge-graph.js` widget loader.

## Alternatives considered

- **Server endpoint calling `@hydradb/selfgraph` + Kuzu/Neo4j:** Rejected because it requires hosted
  database infrastructure or native server binaries, adds attack surface/compute cost on Vercel
  serverless functions, and conflicts with keeping visitor TXT uploads ephemeral and local.
- **LLM API extraction (OpenAI/Anthropic/Gemini/AI Gateway):** Rejected per explicit user
  requirement (`i dont want to use api or pay`).
- **Relaxing `frame-ancestors` globally for iframe embeds:** Rejected because it would weaken
  clickjacking protection across authenticated `/notes/studio` and other routes.

## Consequences

- **Privacy & zero operating cost:** All processing stays strictly in ephemeral browser/worker
  memory; zero API keys, zero network egress, and zero Vercel serverless compute for graph generation.
- **Extraction trade-off:** Deterministic local NLP cannot match frontier LLM semantic reasoning on
  implicit metaphors or cross-paragraph pronouns, but guarantees zero hallucinated entities or
  fabricated relationships—every edge is backed by a verbatim source quote and character offset.
- **Security boundary preserved:** Only `/tools/knowledge-graph/embed` permits same-origin framing;
  all other routes keep `X-Frame-Options: DENY` and `frame-ancestors 'none'`.

## Verification

- Unit tests (`npm run knowledge-graph:test`): RFC 7693 BLAKE2b parity, SelfGraph ID/resolver/chunking
  parity, validation guards, verbatim source grounding across three sample domains, 5,000+ word
  performance, and all export serializers.
- Route motion tests (`npm run motion:unit:test`): `/tools/knowledge-graph` and `/embed` opt out of
  site ambient motion.
- Browser E2E tests (`npm run knowledge-graph:browser:test`): live rendering, `.txt` file upload,
  search/filter/layout switching, node details navigation, dark/light toggle, export generation, and
  same-origin `/embed` iframe framing verification.
- Architecture gate (`node scripts/check-architecture.mjs --base origin/main --head HEAD`),
  `npm run check`, and `npm run build`.

## Links

- [Canonical architecture — Routes & SelfGraph Studio](../ARCHITECTURE.md#selfgraph-studio-browser-local-txt-to-knowledge-graph-explorer)
- [SelfGraph Studio guide](../../knowledge-graph-studio.md)
