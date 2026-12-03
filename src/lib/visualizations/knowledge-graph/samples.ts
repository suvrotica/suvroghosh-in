/**
 * Built-in demonstration TXT documents for instant exploration.
 * Every sample is processed LIVE through the exact same SelfGraph extraction
 * pipeline as visitor-uploaded .txt files (never pre-baked fake graph data).
 */

import type { SampleDocument } from './types';

export const SAMPLE_DOCUMENTS: readonly SampleDocument[] = [
	{
		id: 'knowledge-graphs-and-computing',
		title: 'Knowledge Graphs & SelfGraph Architecture',
		fileName: 'knowledge-graphs-and-selfgraph.txt',
		summary:
			'How semantic networks, temporal knowledge graphs, entity resolution, and open-source graph databases organize unstructured research notes.',
		text: `# From Semantic Networks to Temporal Knowledge Graphs

## Early Foundations
In 1945, Vannevar Bush proposed the Memex, an associative memory system that inspired modern hypertext and knowledge representation. Later, Tim Berners-Lee invented the World Wide Web at CERN in Geneva and proposed the Semantic Web to connect structured facts across documents. RDF and OWL provided formal standards for knowledge representation, while SPARQL enabled structured queries over linked triples.

In the 1960s, Ross Quillian developed semantic networks to model human memory as linked concepts. Decades later, Google introduced the Google Knowledge Graph to ground web search in real-world entities rather than isolated keywords. Knowledge graphs represent people, organizations, technologies, and domain concepts as typed nodes connected by explicit relationships.

## Modern Graph Databases and SelfGraph
Modern AI engineering teams rely on graph databases to preserve structured memory across changing documents. HydraDB builds a high-performance graph database designed for AI agents, and the HydraDB team developed SelfGraph as an open-source toolkit in Python and TypeScript. SelfGraph connects to Neo4j, Memgraph, FalkorDB, Kuzu, and HydraDB through a unified API.

SelfGraph transforms unstructured plain text into versioned knowledge graphs without requiring a vector store. Every extracted relation records exact provenance, including source chunks and verbatim evidence quotes. When newer documents update a fact, SelfGraph retires the older relation instead of deleting history, enabling temporal queries across past states.

## Entity Resolution and Community Discovery
Duplicate mentions often fragment large document collections. SelfGraph uses canonical ID derivation and DefaultResolver to merge aliases and close surface variants while protecting distinct names such as Model A and Model B or GPT-4 and GPT-5. Entity resolution ensures that acronyms like Knowledge Graph (KG) and Retrieval-Augmented Generation (RAG) collapse into unified nodes instead of scattered duplicates.

Once entities and relationships are resolved, community detection algorithms organize densely connected ideas into topical clusters. Louvain modularity partitions a knowledge graph into coherent themes, while PageRank and degree centrality highlight the bridge concepts linking different parts of a corpus.

## Local-First Analysis in the Browser
Browser-native visualization tools combine D3, Graphology, and Web Workers to run document chunking, entity extraction, and force-directed layouts locally on a reader's device. Local-first processing eliminates external API keys, preserves document privacy, and exports portable snapshots in SelfGraph Facts JSON, GraphML, Mermaid, and Graphviz DOT.`
	},
	{
		id: 'clean-energy-grids',
		title: 'Clean Energy & Resilient Power Grids',
		fileName: 'clean-energy-and-resilient-grids.txt',
		summary:
			'Solar photovoltaics, lithium-iron-phosphate storage, HVDC transmission, and grid modernization across Europe, India, and Texas.',
		text: `# Resilient Power Grids and the Clean Energy Transition

## Generation and Falling Costs
Solar photovoltaics and offshore wind power now supply the fastest-growing share of global electricity. The International Energy Agency (IEA) monitors global generation capacity from Paris and reports that solar photovoltaics reduced wholesale generation costs across India, Europe, and Texas. Utility-scale solar farms depend on semiconductor inverters to convert direct current into grid-synchronized alternating current.

In India, the National Solar Mission accelerated utility-scale deployment across Rajasthan and Gujarat. Meanwhile, Denmark and the United Kingdom expanded North Sea offshore wind farms to stabilize winter electricity supply.

## Grid Storage and Flexibility
Variable renewable generation creates rapid afternoon ramps that require fast-response energy storage. Lithium Iron Phosphate (LFP) batteries improved grid safety and cycle life compared with older cobalt chemistries. Utility operators pair LFP battery storage with pumped hydroelectric storage to shift midday solar surpluses into evening peak demand.

Grid-forming inverters provide synthetic inertia that replaces the mechanical stability formerly supplied by coal turbines. Demand response platforms coordinate smart thermostats, electric vehicle chargers, and industrial heat pumps to reduce peak congestion during heatwaves.

## High-Voltage Transmission
High-Voltage Direct Current (HVDC) transmission lines connect distant wind corridors and solar deserts to coastal load centers with lower electrical losses than conventional alternating-current lines. European grid operators built subsea HVDC interconnectors across the North Sea to link Norway's hydroelectric reservoirs with Germany and Britain.

In Texas, the Electric Reliability Council of Texas (ERCOT) integrated massive wind generation and battery storage by expanding transmission corridors from West Texas toward Austin, Dallas, and San Antonio. Resilient power grids combine long-distance transmission, distributed battery storage, and weather-aware forecasting models to prevent blackouts while lowering carbon emissions.`
	},
	{
		id: 'calcutta-science-renaissance',
		title: 'Calcutta’s Scientific & Literary Renaissance',
		fileName: 'calcutta-scientific-renaissance.txt',
		summary:
			'How Jagadish Chandra Bose, Satyendra Nath Bose, Meghnad Saha, C. V. Raman, and Rabindranath Tagore shaped modern science and culture in Calcutta.',
		text: `# Calcutta’s Scientific and Literary Renaissance

## Institutions of Inquiry
During the late nineteenth and early twentieth centuries, Calcutta became a vibrant center of modern science, education, and literature in Bengal. Mahendralal Sircar founded the Indian Association for the Cultivation of Science (IACS) in Calcutta in 1876 to support independent Indian research. Asutosh Mookerjee later expanded the University of Calcutta and established the University College of Science to attract young physicists and chemists.

Presidency College trained a remarkable generation of scholars who bridged laboratory physics, mathematics, and humanistic writing. The Asiatic Society preserved manuscripts and promoted comparative scholarship across South Asia.

## Pioneers of Radio, Optics, and Quantum Physics
Jagadish Chandra Bose taught physics at Presidency College and pioneered millimeter-wave radio research before founding the Bose Institute in Calcutta. He also invented the crescograph to measure minute growth responses in plants, demonstrating delicate links between physical instrumentation and plant physiology.

Working at the Indian Association for the Cultivation of Science, C. V. Raman discovered inelastic light scattering—later known as the Raman Effect—which earned the Nobel Prize in Physics. Alongside him, K. S. Krishnan collaborated on optical experiments that confirmed the molecular scattering shifts.

Satyendra Nath Bose derived quantum statistics for photons and collaborated with Albert Einstein, giving rise to Bose-Einstein statistics and the theoretical prediction of Bose-Einstein condensates. Meghnad Saha, who studied alongside Satyendra Nath Bose at Presidency College, formulated the Saha Ionization Equation, which transformed modern astrophysics by linking stellar spectra to temperature and pressure.

## Literature and Global Exchange
Rabindranath Tagore authored Gitanjali, founded Visva-Bharati University in Santiniketan, and corresponded regularly with Jagadish Chandra Bose and Albert Einstein on science, music, and human perception. Together, these institutions and thinkers forged an enduring scientific culture in Calcutta that connected local curiosity to global discovery.`
	}
];

export const DEFAULT_SAMPLE_DOCUMENT = SAMPLE_DOCUMENTS[0]!;
