# SelfGraph Studio — Embeddable TXT-to-Knowledge-Graph Explorer

**Live route:** `/tools/knowledge-graph`  
**Embed route:** `/tools/knowledge-graph/embed`  
**Zero-dependency JS widget:** `/embed/knowledge-graph.js`  
**Example `.txt` file:** `/samples/knowledge-graph-sample.txt`

SelfGraph Studio transforms uploaded or pasted `.txt` documents into interactive, evidence-grounded knowledge graphs **100% locally in the browser**—requiring **no external APIs, no LLM API keys, no paid services, and no server storage** of visitor documents.

---

## 1. How HydraDB SelfGraph Is Integrated

### Repository verification

During repository inspection, `https://github.com/hydra-db/selfgraphthis` returned HTTP 404 (repository not found). The official open-source HydraDB repository is **[`hydra-db/selfgraph`](https://github.com/hydra-db/selfgraph)** (`@hydradb/selfgraph` v0.2.2, Apache-2.0).

### Integration architecture & zero-API rationale

`@hydradb/selfgraph` is a Node.js (>= 20) / Python SDK whose published entry point imports Node-only APIs (`node:fs`, `node:async_hooks`, `node:child_process`, `neo4j-driver`, `commander`) and expects a graph database backend (Neo4j, Memgraph, FalkorDB, HydraDB, or native C++ Kuzu). Additionally, its built-in LLM-free fallback (`NERExtractor`) only extracts capitalized runs as untyped `Entity` nodes connected by generic `RELATED_TO` links.

To run **100% client-side with zero external APIs or paid services** while staying faithful to SelfGraph's architecture and data model, SelfGraph Studio implements a browser-native, Apache-2.0-attributed TypeScript SelfGraph core paired with a deterministic local NLP extractor:

| SelfGraph capability (`hydra-db/selfgraph`)                                                                            | Integration in SelfGraph Studio                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Canonical IDs (`ids.ts`: `entityId`, `relationId`, `normalizeRelType`, `evidenceId`, `sourceVersionId`, `contentHash`) | Browser-native port in `selfgraph/ids.ts` + pure-TypeScript RFC 7693 BLAKE2b (`selfgraph/blake2b.ts`) achieving exact 24-hex-char (`dkLen: 12`) hash parity, org-suffix canonicalization (`Inc.`, `Corp.`, `LLC`), and symbol spelling (`C++` → `c-plus-plus`, `C#` → `c-sharp`).                                                                                                                                        |
| Overlapping chunking (`chunking.ts`: `chunkText`, `chunkMarkdown`)                                                     | Browser-native port in `selfgraph/chunking.ts` preserving exact code-point `start_offset`/`end_offset` spans and Markdown heading paths (`H1 > H2`).                                                                                                                                                                                                                                                                     |
| Deterministic entity resolution (`resolution.ts`: `DefaultResolver`, `jaroWinkler`, `tokenJaccard`, `distinctNames`)   | Browser-native port in `selfgraph/resolution.ts` merging exact IDs, parenthetical acronym aliases (`Knowledge Graph (KG)`), and fuzzy lexical variants while enforcing `distinctNames` so distinct identifiers like `GPT-4` vs `GPT-5` or `Model A` vs `Model B` never falsely merge.                                                                                                                                    |
| Graph store & evidence provenance (`protocols.ts`, `insert.ts`)                                                        | Ephemeral `InMemoryGraphStore` (`selfgraph/store.ts`) storing entities, relations, merge audit logs, and verbatim source quotes solely in browser memory—nothing is persisted to disk or transmitted to a server.                                                                                                                                                                                                        |
| Baseline LLM-free extractor (`extraction/basic.ts`: `NERExtractor`)                                                    | Preserved as selectable **SelfGraph Regex** parity mode (`selfgraph/basicExtractor.ts`).                                                                                                                                                                                                                                                                                                                                 |
| Custom `Extractor` protocol                                                                                            | Extended via **`LocalNLPExtractor`** (`extractor.ts`): zero-API multi-signal proper/technical NER, parenthetical alias extraction, RAKE-style recurring domain concept extraction, context-weighted entity typing (`Person`, `Organization`, `Technology`, `Concept`, `Location`, `Event`, `Topic`), and syntactic active/passive/appositive/spatial relation extraction—with 100% verbatim sentence quotes and offsets. |
| Community discovery & interactive rendering                                                                            | Added via `graphology` + `graphology-communities-louvain` (modularity clustering) and D3 (`d3-force`, `d3-zoom`, `d3-drag`, `d3-polygon`) inside a non-blocking Web Worker (`graph.worker.ts`).                                                                                                                                                                                                                          |
| Export interoperability (`export.ts`, `diagram.ts`)                                                                    | Exports **SelfGraph Facts JSON** (directly loadable by upstream `graph.insert.facts(...)`), **GraphML**, **Full Graph JSON**, **Mermaid**, **Graphviz DOT**, **Obsidian Vault Markdown JSON**, and standalone **SVG**.                                                                                                                                                                                                   |

---

## 2. Project Directory Structure

```text
src/lib/visualizations/knowledge-graph/
├── types.ts                        # Shared SelfGraph & UI graph contracts
├── textProcessor.ts                # TextProcessor: validation, binary/size guards, metrics
├── extractor.ts                    # LocalNLPExtractor (zero-API, verbatim evidence)
├── knowledgeGraphGenerator.ts      # KnowledgeGraphGenerator + Louvain clustering
├── exportManager.ts                # ExportManager (SelfGraph JSON, GraphML, Mermaid, DOT, Obsidian)
├── graph.worker.ts                 # Dedicated Web Worker for non-blocking large-TXT processing
├── samples.ts                      # Built-in sample TXT documents (processed live)
├── engine.test.ts                  # Vitest unit & parity test suite
└── selfgraph/
    ├── blake2b.ts                  # Pure-TS RFC 7693 BLAKE2b (12-byte SelfGraph digests)
    ├── ids.ts                      # Canonical entity/relation/evidence/chunk IDs
    ├── chunking.ts                 # Overlapping text & heading-aware Markdown chunker
    ├── resolution.ts               # DefaultResolver (Jaro-Winkler, Jaccard, distinctNames)
    ├── schema.ts                   # Ontology categories, colors & label formatting
    ├── store.ts                    # Ephemeral InMemoryGraphStore & SelfGraph Facts export
    └── basicExtractor.ts           # Upstream SelfGraph NERExtractor regex parity mode

src/lib/components/visualizations/knowledge-graph/
├── KnowledgeGraphApp.svelte        # Top-level isolated workspace & Web Worker coordinator
├── DocumentUploader.svelte         # Drag-and-drop .txt uploader, editor, stats, engine options
├── GraphVisualizer.svelte          # D3 SVG renderer (Force, Radial Clusters, Concentric, Hierarchy)
├── GraphControls.svelte            # Search, category/relation/cluster filters, layout & view controls
├── NodeDetailsPanel.svelte         # Entity/edge inspector, clickable navigation, highlighted excerpts
├── ExportManagerMenu.svelte        # Multi-format download & copy menu
├── EmbedIntegrationModal.svelte    # Interactive blog embed snippet generator
└── styles.css                      # Scoped `.skg-root` dark/light design system

src/routes/tools/knowledge-graph/
├── +page.ts                        # prerender = true
├── +page.svelte                    # Standalone public tool route with SEO & JSON-LD
└── embed/
    ├── +page.ts                    # prerender = false (route-scoped SAMEORIGIN headers)
    └── +page.svelte                # Clean embeddable iframe target (noindex)

static/
├── embed/knowledge-graph.js        # Zero-dependency vanilla JS embed widget
├── samples/knowledge-graph-sample.txt # Example TXT document for testing
└── images/visualizations/knowledge-graph/social.svg
```

---

## 3. Installation & Local Development

All dependencies (`d3`, `graphology`, `graphology-communities-louvain`, SvelteKit 2, Svelte 5, Vite 7) are already included in `package.json`—no additional npm installs or API keys are required.

```bash
# Install project dependencies (first time only)
npm install

# Run local development server
npm run dev
# Open http://localhost:5173/tools/knowledge-graph
# Embed route: http://localhost:5173/tools/knowledge-graph/embed
```

### Verification commands

```bash
# Unit tests (SelfGraph parity, NLP grounding, clustering, exports, 5,000+ word stress test)
npm run knowledge-graph:test

# TypeScript & Svelte checks
npm run check

# End-to-end Playwright browser tests
npm run knowledge-graph:browser:test
```

---

## 4. Production Deployment

The application builds directly with the existing SvelteKit + `@sveltejs/adapter-vercel` site build and deploys to Vercel with zero environment variables or external services:

```powershell
# On Windows (matches repository publishing guidance)
$env:NODE_OPTIONS = "--max-old-space-size=8192"
npm run build
```

- `/tools/knowledge-graph` is statically prerendered and served via Vercel CDN.
- `/tools/knowledge-graph/embed` runs as a lightweight shell route returning route-scoped `X-Frame-Options: SAMEORIGIN` and CSP `frame-ancestors 'self'` headers (`src/hooks.server.ts` and `vercel.json`), while all other routes keep strict `DENY` / `'none'` clickjacking protection.

---

## 5. Blog Embedding Instructions

### Option A: Responsive Iframe (same-origin blog posts)

```html
<iframe
	src="https://www.suvroghosh.in/tools/knowledge-graph/embed?theme=dark"
	title="Interactive Knowledge Graph Explorer"
	style="width: 100%; height: 760px; border: 0; border-radius: 14px;"
	loading="lazy"
	allow="fullscreen"
></iframe>
```

Supported query parameters: `theme=dark|light`, `sample=knowledge-graphs-and-computing|clean-energy-grids|calcutta-science-renaissance`, `panel=collapsed`.

### Option B: Zero-Dependency JavaScript Widget

```html
<div
	data-kg-embed
	data-theme="dark"
	data-height="760px"
	data-sample="knowledge-graphs-and-computing"
></div>
<script src="https://www.suvroghosh.in/embed/knowledge-graph.js" defer></script>
```

You can also push custom text programmatically on the same origin:

```js
window.SelfGraphEmbed.loadText(
	document.querySelector('[data-kg-embed]'),
	rawTxtString,
	'notes.txt'
);
```

### Option C: Direct Svelte / mdsvex Embed Inside `suvroghosh-in` Posts

```svelte
<script>
	import KnowledgeGraphApp from '$lib/components/visualizations/knowledge-graph/KnowledgeGraphApp.svelte';
</script>

<div style="height: 760px;">
	<KnowledgeGraphApp embedMode={true} initialTheme="dark" />
</div>
```

All CSS rules are strictly scoped under `.skg-root` custom properties so embedding never affects blog typography or theme variables.

---

## 6. Known Limitations & Safety Bounds

- **Maximum input size:** 2 MiB / 600,000 characters (~90,000 words) per upload or paste; binary payloads containing NUL bytes or control bytes are rejected cleanly.
- **Deterministic NLP scope:** Without an LLM API, extraction relies on syntactic patterns, entity casing/acronyms, context cues, and recurring keyphrases. Implicit cross-paragraph coreferences ("he"/"it" across paragraphs) and unstated background knowledge are intentionally not inferred—guaranteeing zero hallucinated relationships.
- **Same-origin framing default:** `/tools/knowledge-graph/embed` permits `SAMEORIGIN` framing by default to protect the site's security invariants. If deploying on a separate external domain, allowlist only the specific parent origin in `frame-ancestors` in your hosting configuration.
