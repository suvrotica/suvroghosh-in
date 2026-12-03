/**
 * LocalNLPExtractor — deterministic, zero-API, 100% source-grounded entity & relationship
 * extractor implementing SelfGraph's `Extractor` protocol.
 *
 * Zero external API calls, zero LLM keys, zero fabricated entities or relationships.
 * Every extracted entity and relationship carries exact verbatim evidence sentences and
 * document character offsets.
 */

import type {
	EntityCategory,
	ProcessedDocument,
	SelfGraphChunk,
	SelfGraphEntityInput,
	SelfGraphEvidence,
	SelfGraphExtraction,
	SelfGraphExtractor,
	SelfGraphRelationInput
} from './types';
import { chunkId, contentHash, entityId, sourceVersionId, utf8 } from './selfgraph/ids';
import { foldText } from './selfgraph/resolution';

interface SentenceSpan {
	readonly text: string;
	readonly start: number;
	readonly end: number;
	readonly chunkId: string;
	readonly section?: string;
}

interface MentionSpan {
	readonly key: string;
	readonly raw: string;
	readonly start: number;
	readonly end: number;
	readonly isProper: boolean;
}

interface EntityAccumulator {
	key: string;
	displayName: string;
	aliases: Set<string>;
	mentions: number;
	midSentenceProperCount: number;
	isKeyphrase: boolean;
	isHeadingTopic: boolean;
	categoryScores: Record<EntityCategory, number>;
	evidence: SelfGraphEvidence[];
	definitionalQuote: string;
	sections: Set<string>;
}

const ABBREVIATIONS = new Set([
	'dr',
	'prof',
	'mr',
	'mrs',
	'ms',
	'sr',
	'jr',
	'st',
	'vs',
	'etc',
	'inc',
	'corp',
	'ltd',
	'co',
	'fig',
	'no',
	'vol',
	'ch',
	'al',
	'eg',
	'ie',
	'e.g',
	'i.e',
	'u.s',
	'u.k',
	'u.n',
	'e.u',
	'jan',
	'feb',
	'mar',
	'apr',
	'jun',
	'jul',
	'aug',
	'sep',
	'sept',
	'oct',
	'nov',
	'dec'
]);

const SENTENCE_START_STOPWORDS = new Set([
	'the',
	'a',
	'an',
	'this',
	'that',
	'these',
	'those',
	'there',
	'here',
	'it',
	'its',
	'he',
	'she',
	'they',
	'we',
	'you',
	'i',
	'his',
	'her',
	'their',
	'our',
	'your',
	'my',
	'however',
	'therefore',
	'moreover',
	'furthermore',
	'meanwhile',
	'instead',
	'otherwise',
	'nevertheless',
	'nonetheless',
	'consequently',
	'accordingly',
	'similarly',
	'conversely',
	'additionally',
	'finally',
	'first',
	'second',
	'third',
	'next',
	'then',
	'later',
	'earlier',
	'today',
	'now',
	'yesterday',
	'tomorrow',
	'recently',
	'historically',
	'originally',
	'eventually',
	'ultimately',
	'initially',
	'overall',
	'notably',
	'importantly',
	'critically',
	'specifically',
	'generally',
	'typically',
	'usually',
	'often',
	'sometimes',
	'always',
	'never',
	'still',
	'yet',
	'already',
	'also',
	'even',
	'only',
	'just',
	'both',
	'each',
	'every',
	'all',
	'most',
	'many',
	'some',
	'several',
	'few',
	'other',
	'another',
	'such',
	'certain',
	'various',
	'numerous',
	'multiple',
	'unlike',
	'despite',
	'although',
	'though',
	'because',
	'since',
	'while',
	'when',
	'where',
	'whereas',
	'whether',
	'if',
	'unless',
	'until',
	'before',
	'after',
	'during',
	'through',
	'throughout',
	'between',
	'among',
	'within',
	'without',
	'across',
	'along',
	'around',
	'under',
	'over',
	'above',
	'below',
	'beyond',
	'against',
	'toward',
	'towards',
	'into',
	'onto',
	'from',
	'with',
	'for',
	'about',
	'by',
	'in',
	'on',
	'at',
	'to',
	'of',
	'as',
	'but',
	'and',
	'or',
	'nor',
	'so',
	'modern',
	'recent',
	'early',
	'late',
	'new',
	'old',
	'major',
	'key',
	'core',
	'main',
	'primary',
	'central',
	'important',
	'critical',
	'significant',
	'large',
	'small',
	'high',
	'low',
	'global',
	'local',
	'public',
	'private',
	'digital',
	'future',
	'current',
	'traditional',
	'conventional',
	'existing',
	'standard',
	'typical',
	'common',
	'popular',
	'famous',
	'one',
	'two',
	'three',
	'four',
	'five',
	'six',
	'seven',
	'eight',
	'nine',
	'ten',
	'chapter',
	'section',
	'figure',
	'table',
	'appendix',
	'note',
	'example',
	'examples',
	'summary',
	'overview',
	'introduction',
	'conclusion',
	'background',
	'references',
	'what',
	'which',
	'who',
	'whom',
	'whose',
	'why',
	'how',
	'yes',
	'no',
	'not'
]);

const FUNCTION_WORDS = new Set([
	...SENTENCE_START_STOPWORDS,
	'is',
	'are',
	'was',
	'were',
	'be',
	'been',
	'being',
	'have',
	'has',
	'had',
	'having',
	'do',
	'does',
	'did',
	'doing',
	'can',
	'could',
	'will',
	'would',
	'shall',
	'should',
	'may',
	'might',
	'must',
	'make',
	'makes',
	'made',
	'making',
	'use',
	'uses',
	'used',
	'using',
	'get',
	'gets',
	'got',
	'take',
	'takes',
	'took',
	'give',
	'gives',
	'gave',
	'allow',
	'allows',
	'allowed',
	'enable',
	'enables',
	'enabled',
	'provide',
	'provides',
	'provided',
	'include',
	'includes',
	'included',
	'including',
	'become',
	'becomes',
	'became',
	'remain',
	'remains',
	'remained',
	'help',
	'helps',
	'helped',
	'create',
	'creates',
	'created',
	'build',
	'builds',
	'built',
	'show',
	'shows',
	'showed',
	'shown',
	'work',
	'works',
	'worked',
	'need',
	'needs',
	'needed',
	'require',
	'requires',
	'required',
	'keep',
	'keeps',
	'kept',
	'turn',
	'turns',
	'turned',
	'bring',
	'brings',
	'brought',
	'find',
	'finds',
	'found',
	'see',
	'sees',
	'saw',
	'seen',
	'know',
	'knows',
	'knew',
	'known',
	'think',
	'thinks',
	'thought',
	'say',
	'says',
	'said',
	'tell',
	'tells',
	'told',
	'call',
	'calls',
	'called',
	'mean',
	'means',
	'meant',
	'seem',
	'seems',
	'seemed',
	'lead',
	'leads',
	'led',
	'run',
	'runs',
	'ran',
	'move',
	'moves',
	'moved',
	'play',
	'plays',
	'played',
	'set',
	'sets',
	'put',
	'puts',
	'way',
	'ways',
	'time',
	'times',
	'year',
	'years',
	'day',
	'days',
	'part',
	'parts',
	'place',
	'case',
	'cases',
	'point',
	'points',
	'thing',
	'things',
	'people',
	'person',
	'world',
	'life',
	'kind',
	'kinds',
	'type',
	'types',
	'form',
	'forms',
	'level',
	'levels',
	'number',
	'numbers',
	'amount',
	'result',
	'results',
	'change',
	'changes',
	'order',
	'fact',
	'facts',
	'well',
	'very',
	'more',
	'less',
	'much',
	'than',
	'too',
	'quite',
	'rather',
	'almost',
	'nearly',
	'really',
	'highly',
	'widely',
	'deeply',
	'strongly',
	'largely',
	'mostly',
	'mainly',
	'directly',
	'quickly',
	'slowly',
	'easily',
	'clearly',
	'closely',
	'simply',
	'entirely',
	'fully',
	'partially',
	'increasingly',
	'significantly',
	'effectively',
	'efficiently',
	'automatically',
	'essentially',
	'especially',
	'particularly',
	'frequently',
	'commonly',
	'previously',
	'subsequently',
	'formerly',
	'currently',
	'still',
	'able',
	'available',
	'possible',
	'likely',
	'different',
	'similar',
	'same',
	'better',
	'best',
	'worse',
	'worst',
	'greater',
	'higher',
	'lower',
	'larger',
	'smaller',
	'longer',
	'shorter',
	'faster',
	'slower',
	'strong',
	'weak',
	'good',
	'bad',
	'great',
	'real',
	'true',
	'false',
	'full',
	'empty',
	'free',
	'open',
	'closed',
	'single',
	'double',
	'own',
	'same',
	'enough',
	'many',
	'much',
	'little',
	'less',
	'least',
	'most',
	'own',
	'other',
	'others',
	'anyone',
	'everyone',
	'someone',
	'nothing',
	'everything',
	'something',
	'anything',
	'itself',
	'themselves',
	'himself',
	'herself',
	'ourselves',
	'upon',
	'per',
	'via',
	'versus',
	'etc'
]);

const HONORIFICS = new Set([
	'dr',
	'dr.',
	'prof',
	'prof.',
	'professor',
	'sir',
	'lady',
	'lord',
	'mr',
	'mr.',
	'mrs',
	'mrs.',
	'ms',
	'ms.',
	'president',
	'chancellor',
	'captain',
	'general',
	'rabindranath',
	'acharya',
	'swami'
]);

const ORG_WORDS = new Set([
	'inc',
	'incorporated',
	'corp',
	'corporation',
	'ltd',
	'limited',
	'llc',
	'llp',
	'plc',
	'gmbh',
	'university',
	'institute',
	'institution',
	'laboratory',
	'laboratories',
	'lab',
	'labs',
	'foundation',
	'association',
	'society',
	'agency',
	'department',
	'ministry',
	'bank',
	'press',
	'consortium',
	'commission',
	'council',
	'committee',
	'hospital',
	'college',
	'school',
	'academy',
	'observatory',
	'center',
	'centre',
	'systems',
	'technologies',
	'group',
	'holdings',
	'team',
	'studio',
	'studios',
	'authority',
	'board',
	'union',
	'organization',
	'organisation',
	'alliance',
	'coalition',
	'federation',
	'bureau',
	'office',
	'division',
	'project',
	'initiative',
	'trust',
	'fund',
	'company',
	'enterprises',
	'industries',
	'partners',
	'research',
	'bell',
	'nasa',
	'cern',
	'mit',
	'darpa',
	'ieee',
	'w3c',
	'iso',
	'who',
	'un',
	'unesco',
	'ipcc',
	'iea',
	'openai',
	'anthropic',
	'google',
	'deepmind',
	'microsoft',
	'apple',
	'meta',
	'amazon',
	'nvidia',
	'ibm',
	'intel',
	'xerox',
	'parc',
	'hydradb',
	'vercel',
	'supabase',
	'github'
]);

const TECH_WORDS = new Set([
	'db',
	'database',
	'databases',
	'sdk',
	'api',
	'apis',
	'cli',
	'mcp',
	'engine',
	'framework',
	'library',
	'protocol',
	'compiler',
	'browser',
	'server',
	'platform',
	'algorithm',
	'algorithms',
	'architecture',
	'runtime',
	'kernel',
	'network',
	'networks',
	'store',
	'index',
	'parser',
	'renderer',
	'worker',
	'shader',
	'canvas',
	'webgl',
	'wasm',
	'webassembly',
	'svg',
	'html',
	'css',
	'json',
	'yaml',
	'xml',
	'graphml',
	'cypher',
	'sparql',
	'rdf',
	'owl',
	'sql',
	'nosql',
	'graphql',
	'rest',
	'grpc',
	'http',
	'https',
	'tcp',
	'udp',
	'tls',
	'dns',
	'ip',
	'llm',
	'llms',
	'nlp',
	'rag',
	'bm25',
	'pagerank',
	'louvain',
	'transformer',
	'transformers',
	'python',
	'typescript',
	'javascript',
	'rust',
	'golang',
	'java',
	'kotlin',
	'swift',
	'mojo',
	'c++',
	'c#',
	'svelte',
	'sveltekit',
	'react',
	'vue',
	'angular',
	'vite',
	'd3',
	'three.js',
	'graphology',
	'neo4j',
	'memgraph',
	'falkordb',
	'kuzu',
	'selfgraph',
	'hydradb',
	'postgresql',
	'postgres',
	'sqlite',
	'redis',
	'kafka',
	'docker',
	'kubernetes',
	'linux',
	'unix',
	'git',
	'spacy',
	'pytorch',
	'tensorflow',
	'scikit-learn',
	'numpy',
	'scipy',
	'fhir',
	'hl7',
	'crispr',
	'lidar',
	'photovoltaic',
	'inverter',
	'microgrid',
	'electrolyzer',
	'transistor',
	'microprocessor',
	'telegraph',
	'computer',
	'analytical',
	'machine',
	'software',
	'hardware',
	'chip',
	'gpu',
	'cpu',
	'tpu',
	'obsidian',
	'mermaid',
	'graphviz',
	'dot'
]);

const LOCATION_WORDS = new Set([
	'city',
	'valley',
	'river',
	'bay',
	'island',
	'islands',
	'mountain',
	'mountains',
	'ocean',
	'sea',
	'lake',
	'desert',
	'forest',
	'peninsula',
	'province',
	'state',
	'county',
	'district',
	'region',
	'street',
	'road',
	'avenue',
	'port',
	'harbor',
	'harbour',
	'bridge',
	'square',
	'park',
	'coast',
	'delta',
	'basin',
	'plateau',
	'plain',
	'plains',
	'gulf',
	'strait',
	'cape',
	'north',
	'south',
	'east',
	'west'
]);

const KNOWN_LOCATIONS = new Set([
	'london',
	'paris',
	'berlin',
	'rome',
	'athens',
	'madrid',
	'lisbon',
	'vienna',
	'zurich',
	'geneva',
	'amsterdam',
	'brussels',
	'stockholm',
	'oslo',
	'copenhagen',
	'helsinki',
	'dublin',
	'edinburgh',
	'cambridge',
	'oxford',
	'manchester',
	'new york',
	'san francisco',
	'silicon valley',
	'boston',
	'chicago',
	'seattle',
	'austin',
	'san antonio',
	'los angeles',
	'washington',
	'toronto',
	'montreal',
	'vancouver',
	'tokyo',
	'kyoto',
	'osaka',
	'seoul',
	'beijing',
	'shanghai',
	'shenzhen',
	'hong kong',
	'taipei',
	'singapore',
	'sydney',
	'melbourne',
	'calcutta',
	'kolkata',
	'bengal',
	'west bengal',
	'delhi',
	'new delhi',
	'mumbai',
	'bombay',
	'bengaluru',
	'bangalore',
	'chennai',
	'madras',
	'hyderabad',
	'pune',
	'shantiniketan',
	'santiniketan',
	'hooghly',
	'howrah',
	'dubai',
	'abu dhabi',
	'riyadh',
	'doha',
	'cairo',
	'nairobi',
	'johannesburg',
	'india',
	'china',
	'japan',
	'korea',
	'germany',
	'france',
	'britain',
	'england',
	'scotland',
	'ireland',
	'italy',
	'spain',
	'netherlands',
	'switzerland',
	'sweden',
	'norway',
	'denmark',
	'finland',
	'poland',
	'russia',
	'ukraine',
	'canada',
	'mexico',
	'brazil',
	'argentina',
	'chile',
	'australia',
	'new zealand',
	'united states',
	'united kingdom',
	'europe',
	'asia',
	'africa',
	'americas',
	'north america',
	'south america',
	'middle east',
	'texas',
	'california',
	'massachusetts',
	'bletchley park',
	'princeton',
	'stanford',
	'berkeley',
	'göttingen',
	'gottingen'
]);

const EVENT_WORDS = new Set([
	'conference',
	'summit',
	'symposium',
	'congress',
	'war',
	'revolution',
	'renaissance',
	'crisis',
	'treaty',
	'accord',
	'agreement',
	'expedition',
	'mission',
	'launch',
	'release',
	'outbreak',
	'pandemic',
	'election',
	'festival',
	'exhibition',
	'movement',
	'era',
	'age',
	'period',
	'century',
	'convention',
	'forum',
	'workshop',
	'reformation',
	'partition',
	'independence',
	'depression',
	'boom',
	'winter',
	'bubble'
]);

const TOPIC_WORDS = new Set([
	'physics',
	'biology',
	'chemistry',
	'mathematics',
	'history',
	'economics',
	'literature',
	'philosophy',
	'linguistics',
	'astronomy',
	'ecology',
	'medicine',
	'healthcare',
	'computing',
	'engineering',
	'architecture',
	'sociology',
	'psychology',
	'anthropology',
	'neuroscience',
	'genetics',
	'climatology',
	'energy',
	'climate',
	'education',
	'science',
	'technology',
	'artificial intelligence',
	'machine learning',
	'computer science',
	'information retrieval',
	'knowledge representation',
	'natural language processing',
	'data science'
]);

const PERSON_ROLE_WORDS = new Set([
	'mathematician',
	'scientist',
	'physicist',
	'chemist',
	'biologist',
	'engineer',
	'developer',
	'programmer',
	'architect',
	'founder',
	'co-founder',
	'director',
	'professor',
	'researcher',
	'scholar',
	'author',
	'writer',
	'poet',
	'novelist',
	'journalist',
	'historian',
	'philosopher',
	'economist',
	'physician',
	'doctor',
	'inventor',
	'pioneer',
	'polymath',
	'botanist',
	'educator',
	'reformer',
	'ceo',
	'cto',
	'president',
	'chair',
	'laureate'
]);

const MONTH_OR_DAY = new Set([
	'january',
	'february',
	'march',
	'april',
	'may',
	'june',
	'july',
	'august',
	'september',
	'october',
	'november',
	'december',
	'monday',
	'tuesday',
	'wednesday',
	'thursday',
	'friday',
	'saturday',
	'sunday'
]);

interface RelationRule {
	readonly regex: RegExp;
	readonly type: string;
	readonly reverse?: boolean;
	readonly confidence: number;
}

const RELATION_RULES: readonly RelationRule[] = [
	// Passive creation / authorship / founding (reverse direction: object -> subject)
	{
		regex: /\b(?:was|were|is|been)\s+(?:co-)?founded\s+by\b/i,
		type: 'FOUNDED',
		reverse: true,
		confidence: 0.92
	},
	{
		regex:
			/\b(?:was|were|is|been)\s+(?:created|invented|designed|developed|built|engineered|authored|written|composed|pioneered|introduced|proposed|established)\s+by\b/i,
		type: 'CREATED',
		reverse: true,
		confidence: 0.9
	},
	{
		regex: /\b(?:was|were|is|been)\s+(?:led|directed|headed|managed|chaired)\s+by\b/i,
		type: 'LEADS',
		reverse: true,
		confidence: 0.88
	},
	{
		regex: /\b(?:was|were|is|been)\s+(?:acquired|bought|purchased)\s+by\b/i,
		type: 'ACQUIRED',
		reverse: true,
		confidence: 0.92
	},
	{
		regex: /\b(?:was|were|is|been)\s+(?:influenced|inspired|shaped)\s+by\b/i,
		type: 'INFLUENCED',
		reverse: true,
		confidence: 0.85
	},
	{
		regex: /\b(?:was|were|is|been)\s+(?:replaced|superseded)\s+by\b/i,
		type: 'REPLACED',
		reverse: true,
		confidence: 0.86
	},
	{
		regex: /\b(?:was|were|is|been)\s+(?:powered|backed|driven|supported)\s+by\b/i,
		type: 'POWERED_BY',
		confidence: 0.86
	},
	{
		regex: /\b(?:was|were|is|been)\s+(?:built|written|implemented)\s+(?:with|in|on|using)\b/i,
		type: 'BUILT_WITH',
		confidence: 0.88
	},
	{
		regex: /\b(?:was|were|is|been)\s+(?:used|utilized|employed|adopted)\s+(?:by|at|in)\b/i,
		type: 'USED_BY',
		confidence: 0.82
	},
	{
		regex:
			/\b(?:was|were|is|been)\s+(?:located|based|headquartered|situated|born|founded|held|established)\s+(?:in|at|near)\b/i,
		type: 'LOCATED_IN',
		confidence: 0.88
	},
	// Active founding / creation / authorship
	{
		regex: /\b(?:co-)?founded\b|\bestablished\b/i,
		type: 'FOUNDED',
		confidence: 0.92
	},
	{
		regex: /\b(?:authored|wrote|published|composed)\b/i,
		type: 'AUTHORED',
		confidence: 0.9
	},
	{
		regex: /\b(?:invented|pioneered|created|designed|formulated)\b/i,
		type: 'CREATED',
		confidence: 0.88
	},
	{
		regex: /\b(?:developed|built|engineered|constructed|maintained|maintains|builds|develops)\b/i,
		type: 'DEVELOPED',
		confidence: 0.88
	},
	{
		regex: /\b(?:proposed|introduced|demonstrated|proved|discovered|uncovered|identified)\b/i,
		type: 'DISCOVERED',
		confidence: 0.86
	},
	// Affiliation & organization
	{
		regex:
			/\b(?:works?\s+(?:at|for)|worked\s+(?:at|for)|joined|taught\s+at|studied\s+at|graduated\s+from)\b/i,
		type: 'AFFILIATED_WITH',
		confidence: 0.88
	},
	{
		regex:
			/\b(?:leads?|led|directs?|directed|heads?|headed|chairs?|chaired|runs?|manages?|oversees?)\b/i,
		type: 'LEADS',
		confidence: 0.86
	},
	{
		regex: /\b(?:acquired|bought|purchased)\b/i,
		type: 'ACQUIRED',
		confidence: 0.9
	},
	{
		regex:
			/\b(?:collaborated\s+with|partnered\s+with|worked\s+with|cooperated\s+with|teamed\s+up\s+with)\b/i,
		type: 'COLLABORATED_WITH',
		confidence: 0.86
	},
	// Dependency, implementation, integration, data flow
	{
		regex: /\b(?:depends?\s+on|relies?\s+on|requires?|needs?)\b/i,
		type: 'DEPENDS_ON',
		confidence: 0.84
	},
	{
		regex: /\b(?:uses?|used|using|utilizes?|leverages?|adopts?|employs?)\b/i,
		type: 'USES',
		confidence: 0.82
	},
	{
		regex: /\b(?:implements?|implemented|supports?|supported|provides?|offers?|exposes?)\b/i,
		type: 'SUPPORTS',
		confidence: 0.82
	},
	{
		regex:
			/\b(?:integrates?\s+with|connects?\s+to|links?\s+to|interoperates?\s+with|communicates?\s+with|syncs?\s+with|bridges?)\b/i,
		type: 'INTEGRATES_WITH',
		confidence: 0.85
	},
	{
		regex: /\b(?:stores?|persists?|indexes?|records?|tracks?|versions?)\b/i,
		type: 'STORES',
		confidence: 0.82
	},
	{
		regex: /\b(?:queries?|retrieves?|searches?|traverses?|walks?|fetches?)\b/i,
		type: 'QUERIES',
		confidence: 0.82
	},
	{
		regex:
			/\b(?:transforms?|converts?|compiles?\s+to|translates?|maps?\s+to|exports?\s+to|renders?)\b/i,
		type: 'TRANSFORMS',
		confidence: 0.82
	},
	// Causal, influence, improvement, mitigation
	{
		regex: /\b(?:causes?|caused|triggers?|triggered|leads?\s+to|results?\s+in|drives?|drove)\b/i,
		type: 'CAUSES',
		confidence: 0.84
	},
	{
		regex: /\b(?:enables?|enabled|allows?|allowed|empowers?|facilitates?|unlocks?)\b/i,
		type: 'ENABLES',
		confidence: 0.82
	},
	{
		regex: /\b(?:produces?|produced|generates?|generated|emits?|outputs?|yields?)\b/i,
		type: 'PRODUCES',
		confidence: 0.82
	},
	{
		regex:
			/\b(?:influences?|influenced|shapes?|shaped|inspires?|inspired|affects?|affected|impacts?|impacted)\b/i,
		type: 'INFLUENCES',
		confidence: 0.8
	},
	{
		regex:
			/\b(?:reduces?|reduced|mitigates?|mitigated|prevents?|prevented|eliminates?|solves?|solved|lowers?)\b/i,
		type: 'MITIGATES',
		confidence: 0.83
	},
	{
		regex:
			/\b(?:improves?|improved|enhances?|enhanced|increases?|strengthens?|boosts?|accelerates?|optimizes?)\b/i,
		type: 'IMPROVES',
		confidence: 0.82
	},
	{
		regex:
			/\b(?:evolved\s+from|derived\s+from|descended\s+from|grew\s+out\s+of|succeeded|followed)\b/i,
		type: 'EVOLVED_FROM',
		confidence: 0.84
	},
	{
		regex: /\b(?:replaced|superseded|displaced|retired|outperformed)\b/i,
		type: 'REPLACED',
		confidence: 0.84
	},
	{
		regex:
			/\b(?:contrasts?\s+with|differs?\s+from|competes?\s+with|challenges?|critiques?|opposes?|contradicts?)\b/i,
		type: 'CONTRASTS_WITH',
		confidence: 0.82
	},
	// Structure, taxonomy, research
	{
		regex:
			/\b(?:part\s+of|component\s+of|member\s+of|subset\s+of|branch\s+of|belongs?\s+to|within)\b/i,
		type: 'PART_OF',
		confidence: 0.82
	},
	{
		regex: /\b(?:contains?|includes?|consists?\s+of|comprises?|encompasses?|combines?|unifies?)\b/i,
		type: 'CONTAINS',
		confidence: 0.82
	},
	{
		regex:
			/\b(?:studies?|studied|analyzes?|analyzed|examines?|examined|investigates?|measures?|measured|models?|modeled|simulates?|predicts?|monitors?)\b/i,
		type: 'ANALYZES',
		confidence: 0.82
	},
	{
		regex:
			/\b(?:is\s+an?|was\s+an?|are\s+an?|refers?\s+to|defined\s+as|known\s+as|serves?\s+as|acts?\s+as)\b/i,
		type: 'IS_A',
		confidence: 0.78
	}
];

function splitSentences(
	text: string,
	chunks: readonly SelfGraphChunk[],
	sourceVersion: string
): SentenceSpan[] {
	const sentences: SentenceSpan[] = [];
	const len = text.length;
	let start = 0;

	const findChunk = (offset: number): { id: string; section?: string } => {
		for (const chunk of chunks) {
			if (offset >= chunk.start_offset && offset <= chunk.end_offset) {
				return {
					id: chunkId(sourceVersion, chunk.index),
					...(chunk.section ? { section: chunk.section } : {})
				};
			}
		}
		const fallback = chunks[chunks.length - 1];
		return {
			id: fallback ? chunkId(sourceVersion, fallback.index) : `${sourceVersion}:chunk:0`,
			...(fallback?.section ? { section: fallback.section } : {})
		};
	};

	const pushSpan = (rawStart: number, rawEnd: number) => {
		let s = rawStart;
		let e = rawEnd;
		while (s < e && /\s/.test(text[s]!)) s++;
		while (e > s && /\s/.test(text[e - 1]!)) e--;
		if (e - s < 3) return;
		const chunkMeta = findChunk(s);
		sentences.push({
			text: text.slice(s, e),
			start: s,
			end: e,
			chunkId: chunkMeta.id,
			...(chunkMeta.section ? { section: chunkMeta.section } : {})
		});
	};

	for (let i = 0; i < len; i++) {
		const ch = text[i]!;

		// Hard break on double newline or heading newline
		if (ch === '\n' && text[i + 1] === '\n') {
			pushSpan(start, i);
			while (i + 1 < len && text[i + 1] === '\n') i++;
			start = i + 1;
			continue;
		}
		if (ch === '\n') {
			const prevLine = text.slice(start, i).trim();
			const nextLineStart = i + 1;
			const nextLineEnd = text.indexOf('\n', nextLineStart);
			const nextLine = text.slice(nextLineStart, nextLineEnd < 0 ? len : nextLineEnd).trim();
			if (
				prevLine.startsWith('#') ||
				nextLine.startsWith('#') ||
				nextLine.startsWith('- ') ||
				nextLine.startsWith('* ') ||
				/^\d+\.\s/.test(nextLine)
			) {
				pushSpan(start, i);
				start = i + 1;
				continue;
			}
		}

		if (ch === '.' || ch === '!' || ch === '?') {
			const next = text[i + 1] ?? '';
			const afterQuote =
				next === '"' || next === "'" || next === ')' || next === ']' ? (text[i + 2] ?? '') : next;
			if (afterQuote !== '' && !/\s/.test(afterQuote)) continue;

			if (ch === '.') {
				// Do not break decimals (3.14) or abbreviations (Dr., U.S., e.g.)
				if (/\d/.test(text[i - 1] ?? '') && /\d/.test(text[i + 1] ?? '')) continue;
				const before = text.slice(Math.max(start, i - 10), i);
				const tokenMatch = /([A-Za-z.]+)$/.exec(before);
				if (tokenMatch) {
					const word = tokenMatch[1]!.toLowerCase().replace(/^\.+/, '');
					if (ABBREVIATIONS.has(word) || (word.length === 1 && /^[a-z]$/.test(word))) {
						continue;
					}
				}
			}

			let end = i + 1;
			while (end < len && /["')\]!?]/.test(text[end]!)) end++;
			pushSpan(start, end);
			start = end;
			i = end - 1;
		}
	}

	if (start < len) {
		pushSpan(start, len);
	}

	return sentences;
}

function cleanSurface(raw: string): string {
	return raw
		.replace(/^[\s"'([{“‘]+|[\s"',.;:!?)\]}”’]+$/g, '')
		.replace(/['’]s$/i, '')
		.replace(/\s+/g, ' ')
		.trim();
}

function isUsefulEntityName(name: string): boolean {
	if (name.length < 2 || name.length > 64) return false;
	if (/^\d+(?:[.,:/-]\d+)*$/.test(name)) return false;
	const lower = name.toLowerCase();
	if (FUNCTION_WORDS.has(lower) || MONTH_OR_DAY.has(lower)) return false;
	const words = lower.split(/\s+/);
	if (words.length > 6) return false;
	if (words.every((w) => FUNCTION_WORDS.has(w) || /^\d+$/.test(w))) return false;
	return true;
}

function toTitleDisplay(phrase: string): string {
	const minor = new Set([
		'of',
		'in',
		'on',
		'at',
		'to',
		'for',
		'and',
		'or',
		'the',
		'a',
		'an',
		'with',
		'by'
	]);
	return phrase
		.split(/\s+/)
		.map((word, index) => {
			if (/[A-Z]/.test(word)) return word;
			if (index > 0 && minor.has(word.toLowerCase())) return word.toLowerCase();
			return word.charAt(0).toUpperCase() + word.slice(1);
		})
		.join(' ');
}

function initScores(): Record<EntityCategory, number> {
	return {
		Person: 0,
		Organization: 0,
		Technology: 0,
		Concept: 0,
		Location: 0,
		Event: 0,
		Topic: 0,
		Entity: 0.25
	};
}

function scoreSurfaceCategory(name: string, scores: Record<EntityCategory, number>): void {
	const lower = name.toLowerCase();
	const tokens = lower.split(/[\s/-]+/).filter(Boolean);

	if (KNOWN_LOCATIONS.has(lower)) scores.Location += 5;
	if (TOPIC_WORDS.has(lower)) scores.Topic += 4;
	if (TECH_WORDS.has(lower)) scores.Technology += 5;
	if (ORG_WORDS.has(lower)) scores.Organization += 5;

	// Mixed camelCase or symbol-bearing tech tokens (e.g. SvelteKit, HydraDB, C++, Neo4j, GPT-4)
	if (
		/[a-z][A-Z]/.test(name) ||
		/[+#]/.test(name) ||
		/\.[jpt]s$/i.test(name) ||
		/^[A-Z]{2,5}-\d+(?:\.\d+)?$/.test(name) ||
		/^[A-Z][a-z]+\d+[a-z]?$/i.test(name)
	) {
		scores.Technology += 4;
	}

	if (tokens.length >= 2 && HONORIFICS.has(tokens[0]!)) {
		scores.Person += 6;
	}

	for (const token of tokens) {
		if (ORG_WORDS.has(token)) scores.Organization += 3.2;
		if (TECH_WORDS.has(token)) scores.Technology += 3.0;
		if (LOCATION_WORDS.has(token)) scores.Location += 3.0;
		if (EVENT_WORDS.has(token)) scores.Event += 3.5;
		if (TOPIC_WORDS.has(token)) scores.Topic += 2.2;
	}

	// Abstract nominal suffixes -> Concept
	if (
		tokens.some(
			(t) => /(?:tion|sion|ism|ity|ogy|ics|ment|ance|ence|ship|ware)$/.test(t) && t.length > 5
		)
	) {
		scores.Concept += 2.2;
	}

	// Short uppercase acronyms (2-5 chars) lean Technology/Organization unless known location
	if (/^[A-Z]{2,6}$/.test(name) && !KNOWN_LOCATIONS.has(lower)) {
		scores.Technology += 1.5;
		scores.Organization += 1.2;
	}
}

function scoreContextCategory(
	name: string,
	sentence: string,
	spanStart: number,
	spanEnd: number,
	scores: Record<EntityCategory, number>
): void {
	const before = sentence.slice(Math.max(0, spanStart - 48), spanStart).toLowerCase();
	const after = sentence.slice(spanEnd, Math.min(sentence.length, spanEnd + 64)).toLowerCase();
	const words = name.split(/\s+/);

	// Person cues
	if (
		/\b(?:dr|prof|professor|sir|lady|mr|mrs|ms|author|founder|scientist|engineer|poet|researcher)\.?\s*$/.test(
			before
		)
	) {
		scores.Person += 5;
	}
	if (
		words.length >= 2 &&
		words.length <= 4 &&
		words.every((w) => /^[A-Z](?:[a-z'.-]|-[A-Z]|'[A-Z])*\.?$/.test(w)) &&
		/^\s*(?:,|who\b|(?:later|also|subsequently|first|regularly|then)\s+)?(?:founded|co-founded|invented|wrote|authored|published|argued|proposed|discovered|born|died|led|studied|taught|worked|designed|created|developed|pioneered|derived|formulated|expanded|established|corresponded|collaborated|said|explained|noted|earned|won)\b/.test(
			after
		)
	) {
		scores.Person += 3.8;
	}
	// Strong biographical mention inside sentence ("alongside Albert Einstein", "with Jagadish Chandra Bose")
	if (
		words.length >= 2 &&
		words.length <= 4 &&
		words.every((w) => /^[A-Z](?:[a-z'.-]|-[A-Z]|'[A-Z])*\.?$/.test(w)) &&
		/\b(?:with|alongside|by|for)\s+$/.test(before) &&
		!words.some(
			(w) =>
				ORG_WORDS.has(w.toLowerCase()) ||
				TECH_WORDS.has(w.toLowerCase()) ||
				LOCATION_WORDS.has(w.toLowerCase()) ||
				EVENT_WORDS.has(w.toLowerCase())
		)
	) {
		scores.Person += 2.2;
	}
	if (
		new RegExp(
			`^\\s*,\\s*(?:an?|the)\\s+(?:[a-z-]+\\s+){0,2}(?:${[...PERSON_ROLE_WORDS].join('|')})\\b`
		).test(after)
	) {
		scores.Person += 5;
	}

	// Organization cues
	if (/\b(?:at|for|from|joined|founded|acquired|by)\s+(?:the\s+)?$/.test(before)) {
		if (words.some((w) => ORG_WORDS.has(w.toLowerCase()))) scores.Organization += 3;
	}
	if (
		/^\s*(?:announced|acquired|employs|launched|released|headquartered|operates|maintains|developed|funds)\b/.test(
			after
		)
	) {
		scores.Organization += 2.5;
	}

	// Technology cues
	if (
		/\b(?:built with|written in|powered by|runs on|uses|using|via|implemented in|stores? in|backed by|protocol|framework|library|database|engine|sdk|api|tool|format)\s+$/.test(
			before
		)
	) {
		scores.Technology += 3.4;
	}
	if (
		/^\s*(?:sdk|api|cli|database|framework|library|protocol|engine|compiler|server|runtime|parser|stores|indexes|queries|renders|exports)\b/.test(
			after
		)
	) {
		scores.Technology += 3.2;
	}

	// Location cues
	if (
		/\b(?:located in|based in|headquartered in|born in|situated in|city of|capital of|near|across|throughout)\s+(?:the\s+)?$/.test(
			before
		)
	) {
		scores.Location += 4;
	}

	// Event cues
	if (
		/\b(?:during|after|before|following|at)\s+(?:the\s+)?$/.test(before) &&
		/\b\d{4}\b/.test(sentence)
	) {
		scores.Event += 1.6;
	}
	if (/^\s*(?:took place|occurred|began in|ended in|was held|brought together)\b/.test(after)) {
		scores.Event += 4;
	}

	// Concept cues
	if (
		/^\s*(?:is a|is an|refers to|means|describes|represents)\s+(?:a|an|the)?\s*(?:method|process|technique|concept|theory|principle|approach|strategy|phenomenon|property|mechanism|metric|paradigm|model|structure|pattern)\b/.test(
			after
		)
	) {
		scores.Concept += 4.5;
	}
}

function pickCategory(acc: EntityAccumulator): EntityCategory {
	if (acc.isHeadingTopic && acc.categoryScores.Topic >= 2) {
		return 'Topic';
	}

	const scores = { ...acc.categoryScores };
	if (acc.isKeyphrase) {
		scores.Concept += 3.0;
	}

	// Two-word Title-Case names with no org/tech/loc/event cues get a slight Person nudge only if supported
	const words = acc.displayName.split(/\s+/);
	if (
		!acc.isKeyphrase &&
		words.length === 2 &&
		words.every((w) => /^[A-Z][a-z'-]{2,}$/.test(w)) &&
		scores.Organization === 0 &&
		scores.Technology === 0 &&
		scores.Location === 0 &&
		scores.Event === 0 &&
		scores.Concept === 0 &&
		scores.Topic === 0 &&
		scores.Person > 0
	) {
		scores.Person += 1;
	}

	let bestCat: EntityCategory = acc.isKeyphrase ? 'Concept' : 'Entity';
	let bestScore = scores[bestCat];

	for (const cat of [
		'Person',
		'Organization',
		'Technology',
		'Location',
		'Event',
		'Concept',
		'Topic',
		'Entity'
	] as const) {
		if (scores[cat] > bestScore) {
			bestScore = scores[cat];
			bestCat = cat;
		}
	}

	if (bestCat === 'Entity' && acc.isKeyphrase) return 'Concept';
	return bestCat;
}

function classifyRelationBetween(
	between: string,
	fromCat: EntityCategory,
	toCat: EntityCategory
): { type: string; reverse: boolean; confidence: number } | null {
	const cleaned = between.replace(/\s+/g, ' ').trim();
	if (!cleaned || cleaned.length > 96) return null;
	// Do not bridge across semicolons or unrelated parenthetical clauses
	if (/[;!?]/.test(cleaned)) return null;

	for (const rule of RELATION_RULES) {
		if (rule.regex.test(cleaned)) {
			return {
				type: rule.type,
				reverse: Boolean(rule.reverse),
				confidence: rule.confidence
			};
		}
	}

	// Spatial preposition linking to a known Location
	if (toCat === 'Location' && /^(?:,?\s*)?(?:in|at|near|from)\s+(?:the\s+)?$/i.test(cleaned)) {
		return { type: 'LOCATED_IN', reverse: false, confidence: 0.78 };
	}

	// Appositive definition: "Ada Lovelace, the mathematician," or "SelfGraph, an open-source toolkit"
	if (/^,\s+(?:an?|the)\s+(?:[a-z-]+\s+){0,3}$/i.test(cleaned)) {
		return { type: 'IS_A', reverse: false, confidence: 0.74 };
	}

	// Possessive / prepositional ownership: "'s" or "of"
	if (/^(?:'s|’s)\s*$/.test(cleaned)) {
		return { type: 'HAS_PART', reverse: false, confidence: 0.72 };
	}
	if (/^\s*of\s+(?:the\s+)?$/i.test(cleaned)) {
		if (toCat === 'Location') return { type: 'LOCATED_IN', reverse: false, confidence: 0.76 };
		if (fromCat === 'Concept' || fromCat === 'Technology') {
			return { type: 'PART_OF', reverse: false, confidence: 0.7 };
		}
	}

	return null;
}

function extractParentheticalAliases(text: string): Map<string, string> {
	// Maps acronym/short form (folded) -> full phrase display form
	const aliasToFull = new Map<string, string>();
	const pattern =
		/\b([A-Z][A-Za-z0-9'-]+(?:\s+(?:of|for|and|the|in|to|[A-Z][A-Za-z0-9'-]+)){1,5})\s*\(([A-Z][A-Za-z0-9.+-]{1,10})\)/g;
	for (const match of text.matchAll(pattern)) {
		const full = cleanSurface(match[1]!)
			.replace(/^The\s+/i, '')
			.trim();
		const abbr = cleanSurface(match[2]!);
		if (!isUsefulEntityName(full) || abbr.length < 2) continue;
		const initials = full
			.split(/\s+/)
			.filter((w) => !['of', 'for', 'and', 'the', 'in', 'to'].includes(w.toLowerCase()))
			.map((w) => w[0]?.toUpperCase() ?? '')
			.join('');
		const abbrLetters = abbr.replace(/[^A-Za-z]/g, '').toUpperCase();
		if (
			abbrLetters.length >= 2 &&
			(initials.startsWith(abbrLetters) ||
				abbrLetters.startsWith(initials.slice(0, 2)) ||
				full.toLowerCase().includes(abbr.toLowerCase()))
		) {
			aliasToFull.set(foldText(abbr), full);
		}
	}

	// Also catch lowercase keyphrase + acronym: "knowledge graph (KG)"
	const lowerPattern = /\b([a-z][a-z-]+(?:\s+[a-z][a-z-]+){1,3})\s*\(([A-Z][A-Z0-9-]{1,8})\)/g;
	for (const match of text.matchAll(lowerPattern)) {
		const fullRaw = cleanSurface(match[1]!);
		const abbr = cleanSurface(match[2]!);
		if (!isUsefulEntityName(fullRaw)) continue;
		const words = fullRaw.split(/\s+/);
		if (words.some((w) => FUNCTION_WORDS.has(w))) continue;
		const initials = words.map((w) => w[0]?.toUpperCase() ?? '').join('');
		if (initials === abbr.replace(/[^A-Z]/g, '')) {
			aliasToFull.set(foldText(abbr), toTitleDisplay(fullRaw));
		}
	}

	return aliasToFull;
}

function extractSalientKeyphrases(
	sentences: readonly SentenceSpan[],
	properKeys: ReadonlySet<string>
): Map<string, { display: string; count: number }> {
	const counts = new Map<string, number>();
	const docSpread = new Map<string, Set<string>>();

	for (const sentence of sentences) {
		// Split sentence into word tokens preserving punctuation boundaries
		const fragments = sentence.text.split(/[,.;:!?()[\]{}"'“”‘’/\\]+|\s+—\s+|\s+-\s+/);
		for (const frag of fragments) {
			const words = frag
				.trim()
				.split(/\s+/)
				.map((w) => w.replace(/^[^a-zA-Z0-9-]+|[^a-zA-Z0-9-]+$/g, ''))
				.filter(Boolean);

			// Build stopword-delimited candidate content spans (RAKE-style)
			let run: string[] = [];
			const flushRun = () => {
				if (run.length >= 2 && run.length <= 3) {
					const phrase = run.join(' ').toLowerCase();
					if (
						phrase.length >= 6 &&
						!properKeys.has(phrase) &&
						!/\d/.test(phrase) &&
						!MONTH_OR_DAY.has(run[0]!.toLowerCase())
					) {
						counts.set(phrase, (counts.get(phrase) ?? 0) + 1);
						const spread = docSpread.get(phrase) ?? new Set<string>();
						spread.add(sentence.chunkId);
						docSpread.set(phrase, spread);
					}
				}
				// Also extract 2-word suffix/prefix sub-phrases from 4-word runs
				if (run.length === 4) {
					for (const sub of [run.slice(0, 2), run.slice(2, 4)]) {
						const phrase = sub.join(' ').toLowerCase();
						if (phrase.length >= 6 && !properKeys.has(phrase) && !/\d/.test(phrase)) {
							counts.set(phrase, (counts.get(phrase) ?? 0) + 1);
						}
					}
				}
				run = [];
			};

			for (const word of words) {
				const lower = word.toLowerCase();
				if (
					lower.length < 3 ||
					FUNCTION_WORDS.has(lower) ||
					/^\d+$/.test(lower) ||
					lower.endsWith('ly')
				) {
					flushRun();
				} else {
					run.push(lower);
				}
			}
			flushRun();
		}
	}

	// Keep keyphrases occurring >= 2 times (or >= 1 in very short documents if strongly domain-like)
	const minCount = sentences.length <= 12 ? 1 : 2;
	const sorted = [...counts.entries()]
		.filter(([phrase, count]) => {
			if (count >= minCount) return true;
			return TOPIC_WORDS.has(phrase);
		})
		.sort((a, b) => {
			const spreadA = docSpread.get(a[0])?.size ?? 1;
			const spreadB = docSpread.get(b[0])?.size ?? 1;
			return b[1] * (1 + spreadB * 0.2) - a[1] * (1 + spreadA * 0.2) || b[0].length - a[0].length;
		})
		.slice(0, 45);

	const kept = new Map<string, { display: string; count: number }>();
	for (const [phrase, count] of sorted) {
		kept.set(phrase, { display: toTitleDisplay(phrase), count });
	}
	return kept;
}

export class LocalNLPExtractor implements SelfGraphExtractor {
	readonly tier = 'local-nlp';
	readonly name = 'SelfGraph Local NLP Extractor (Zero-API)';

	private readonly includeCoOccurrence: boolean;

	constructor(options: { includeCoOccurrence?: boolean } = {}) {
		this.includeCoOccurrence = options.includeCoOccurrence ?? true;
	}

	extract(document: ProcessedDocument, chunks: readonly SelfGraphChunk[]): SelfGraphExtraction {
		const sourceVersion = sourceVersionId(document.sourceId, contentHash(utf8(document.text)));
		const sentences = splitSentences(document.text, chunks, sourceVersion);
		const aliasToFull = extractParentheticalAliases(document.text);

		// Pass 1: Extract proper nouns, technical tokens, acronyms, and heading topics
		const properPattern =
			/\b(?:(?:Dr|Prof|Mr|Mrs|Ms|Sir|Lady|St)\.?\s+)?(?:[A-Z][a-zA-Z0-9'+/#-]*|[a-z]+[A-Z][a-zA-Z0-9]*)(?:(?:\s+(?:of|for|and|the|in|de|van|von|&))?\s+(?:[A-Z][a-zA-Z0-9'+/#-]*|[a-z]+[A-Z][a-zA-Z0-9]*|(?:\d+(?:\.\d+)?)) ){0,4}(?:(?:\s+(?:of|for|and|the|in|de|van|von|&))?\s+(?:[A-Z][a-zA-Z0-9'+/#-]*|[a-z]+[A-Z][a-zA-Z0-9]*|\d+(?:\.\d+)?))?/g;
		// Cleaner deterministic regex for proper & technical phrases (keep "in", "on", "and" as entity separators)
		const properPhraseRegex =
			/(?<![a-zA-Z0-9])(?:(?:Dr|Prof|Mr|Mrs|Ms|Sir|Lady|St)\.?\s+)?(?:[A-Z][a-zA-Z0-9+#/-]*\.?|[a-z]+[A-Z][a-zA-Z0-9+#]*)(?:(?:[ \t]+(?:of|for|the|de|van|von|&)(?:[ \t]+the)?)[ \t]+(?:[A-Z][a-zA-Z0-9+#/-]*\.?|[a-z]+[A-Z][a-zA-Z0-9+#]*)|[ \t]+(?:[A-Z][a-zA-Z0-9+#/-]*\.?|[a-z]+[A-Z][a-zA-Z0-9+#]*|\d+(?:\.\d+)?)){0,5}/g;
		void properPattern;

		const entitiesByKey = new Map<string, EntityAccumulator>();
		const sentenceProperMentions = new Map<number, MentionSpan[]>();

		const getOrCreateEntity = (
			rawName: string,
			opts: { isKeyphrase?: boolean; isHeadingTopic?: boolean } = {}
		): EntityAccumulator | null => {
			let surface = cleanSurface(rawName);
			if (!isUsefulEntityName(surface)) return null;

			// Trim leading "The " on phrases unless a known title
			if (/^The\s+/i.test(surface) && surface.split(/\s+/).length >= 2) {
				surface = surface.replace(/^The\s+/i, '').trim();
			}
			if (!isUsefulEntityName(surface)) return null;

			const folded = foldText(surface);
			const mappedFull = aliasToFull.get(folded);
			const canonicalSurface = mappedFull ?? surface;
			const key = foldText(canonicalSurface);

			let acc = entitiesByKey.get(key);
			if (!acc) {
				acc = {
					key,
					displayName: canonicalSurface,
					aliases: new Set<string>(),
					mentions: 0,
					midSentenceProperCount: 0,
					isKeyphrase: Boolean(opts.isKeyphrase),
					isHeadingTopic: Boolean(opts.isHeadingTopic),
					categoryScores: initScores(),
					evidence: [],
					definitionalQuote: '',
					sections: new Set<string>()
				};
				scoreSurfaceCategory(canonicalSurface, acc.categoryScores);
				entitiesByKey.set(key, acc);
			}
			if (mappedFull && foldText(surface) !== key) {
				acc.aliases.add(surface);
			} else if (surface !== acc.displayName && foldText(surface) === key) {
				// Keep cleaner capitalized casing if available
				if (/[A-Z]/.test(surface) && !/[A-Z]/.test(acc.displayName)) {
					acc.displayName = surface;
				}
			}
			if (opts.isHeadingTopic) {
				acc.isHeadingTopic = true;
				acc.categoryScores.Topic += 3.5;
			}
			return acc;
		};

		// Extract explicit Markdown / short TXT section headings as Topic candidates
		for (const chunk of chunks) {
			if (!chunk.section) continue;
			const leafHeading = chunk.section.split(' > ').pop()?.trim() ?? '';
			const headingWords = leafHeading.split(/\s+/).filter(Boolean);
			if (
				leafHeading.length >= 3 &&
				leafHeading.length <= 42 &&
				headingWords.length <= 5 &&
				isUsefulEntityName(leafHeading)
			) {
				const acc = getOrCreateEntity(leafHeading, { isHeadingTopic: true });
				if (acc) {
					acc.mentions += 1;
					acc.midSentenceProperCount += 1;
					acc.sections.add(chunk.section);
				}
			}
		}

		// Scan every sentence for proper/technical entity spans
		sentences.forEach((sentence, sIdx) => {
			// Skip markdown heading prefix lines from body extraction
			if (/^#{1,6}\s+/.test(sentence.text)) return;

			const mentions: MentionSpan[] = [];
			for (const match of sentence.text.matchAll(properPhraseRegex)) {
				const raw = match[0];
				const mStart = match.index ?? 0;
				const mEnd = mStart + raw.length;
				const surface = cleanSurface(raw);
				if (!isUsefulEntityName(surface)) continue;

				const words = surface.split(/\s+/);
				const atSentenceStart = mStart <= 2 || /^["'“‘(\s]*$/.test(sentence.text.slice(0, mStart));

				// Strip leading stopword from a sentence-initial match (e.g., "When Alan Turing" -> "Alan Turing")
				let adjusted = surface;
				let adjustedStart = mStart;
				if (
					atSentenceStart &&
					words.length > 1 &&
					SENTENCE_START_STOPWORDS.has(words[0]!.toLowerCase())
				) {
					const trimmed = words.slice(1).join(' ');
					if (!isUsefulEntityName(trimmed)) continue;
					adjusted = trimmed;
					adjustedStart = mStart + raw.indexOf(trimmed);
				}

				const acc = getOrCreateEntity(adjusted);
				if (!acc) continue;

				acc.mentions += 1;
				if (
					!atSentenceStart ||
					adjusted.includes(' ') ||
					/^[A-Z]{2,6}$/.test(adjusted) ||
					/[a-z][A-Z]/.test(adjusted) ||
					TECH_WORDS.has(adjusted.toLowerCase()) ||
					KNOWN_LOCATIONS.has(adjusted.toLowerCase()) ||
					ORG_WORDS.has(adjusted.toLowerCase())
				) {
					acc.midSentenceProperCount += 1;
				}

				if (sentence.section) acc.sections.add(sentence.section);
				scoreContextCategory(adjusted, sentence.text, adjustedStart, mEnd, acc.categoryScores);

				const ev: SelfGraphEvidence = {
					source_id: document.sourceId,
					source_version: sourceVersion,
					chunk_id: sentence.chunkId,
					quote: sentence.text,
					start_offset: sentence.start,
					end_offset: sentence.end,
					confidence: 0.85,
					...(sentence.section ? { section: sentence.section } : {})
				};
				if (acc.evidence.length < 10) {
					acc.evidence.push(ev);
				}

				// Capture definitional sentence if present
				if (
					!acc.definitionalQuote &&
					new RegExp(
						`\\b${adjusted.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b\\s+(?:is|was|are|refers?\\s+to|represents?|provides?)\\b`,
						'i'
					).test(sentence.text)
				) {
					acc.definitionalQuote = sentence.text;
				}

				mentions.push({
					key: acc.key,
					raw: adjusted,
					start: adjustedStart,
					end: mEnd,
					isProper: true
				});
			}

			sentenceProperMentions.set(sIdx, mentions);
		});

		// Prune single-word sentence-initial false positives that never appeared mid-sentence
		for (const [key, acc] of entitiesByKey.entries()) {
			if (
				!acc.isHeadingTopic &&
				acc.midSentenceProperCount === 0 &&
				!acc.displayName.includes(' ')
			) {
				entitiesByKey.delete(key);
			}
		}

		// Pass 2: Extract salient lowercase multi-word Concepts/Topics
		const properKeySet = new Set(entitiesByKey.keys());
		const keyphrases = extractSalientKeyphrases(sentences, properKeySet);

		for (const [, info] of keyphrases.entries()) {
			const acc = getOrCreateEntity(info.display, { isKeyphrase: true });
			if (!acc) continue;
			acc.isKeyphrase = true;
			acc.categoryScores.Concept += 2.6;
			acc.mentions = Math.max(acc.mentions, info.count);
		}

		// Scan sentences to locate keyphrase spans and enrich evidence/mentions
		const keyphraseRegexes = [...keyphrases.keys()].map((phrase) => ({
			key: phrase,
			regex: new RegExp(`\\b${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\\b`, 'gi')
		}));

		const allSentenceMentions = new Map<number, MentionSpan[]>();
		sentences.forEach((sentence, sIdx) => {
			if (/^#{1,6}\s+/.test(sentence.text)) return;
			const spans = (sentenceProperMentions.get(sIdx) ?? []).filter((m) =>
				entitiesByKey.has(m.key)
			);

			for (const kp of keyphraseRegexes) {
				const acc = entitiesByKey.get(kp.key);
				if (!acc) continue;
				for (const match of sentence.text.matchAll(kp.regex)) {
					const mStart = match.index ?? 0;
					const mEnd = mStart + match[0].length;
					// Skip if overlapping an already-captured proper span
					if (spans.some((s) => !(mEnd <= s.start || mStart >= s.end))) continue;

					if (sentence.section) acc.sections.add(sentence.section);
					scoreContextCategory(acc.displayName, sentence.text, mStart, mEnd, acc.categoryScores);

					const ev: SelfGraphEvidence = {
						source_id: document.sourceId,
						source_version: sourceVersion,
						chunk_id: sentence.chunkId,
						quote: sentence.text,
						start_offset: sentence.start,
						end_offset: sentence.end,
						confidence: 0.78,
						...(sentence.section ? { section: sentence.section } : {})
					};
					if (acc.evidence.length < 10) acc.evidence.push(ev);
					if (
						!acc.definitionalQuote &&
						new RegExp(
							`\\b${kp.key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\\b\\s+(?:is|are|was|refers?\\s+to|enables?|provides?)\\b`,
							'i'
						).test(sentence.text)
					) {
						acc.definitionalQuote = sentence.text;
					}

					spans.push({
						key: acc.key,
						raw: match[0],
						start: mStart,
						end: mEnd,
						isProper: false
					});
				}
			}

			spans.sort((a, b) => a.start - b.start);
			// Deduplicate overlapping spans (keep longer span)
			const deduped: MentionSpan[] = [];
			for (const span of spans) {
				const prev = deduped[deduped.length - 1];
				if (prev && span.start < prev.end) {
					if (span.end - span.start > prev.end - prev.start) {
						deduped[deduped.length - 1] = span;
					}
					continue;
				}
				deduped.push(span);
			}
			allSentenceMentions.set(sIdx, deduped);
		});

		// Finalize categories and canonical IDs for every extracted entity
		const entityCategoryByKey = new Map<string, EntityCategory>();
		const entityIdByKey = new Map<string, string>();
		const entityInputs: SelfGraphEntityInput[] = [];

		for (const acc of entitiesByKey.values()) {
			if (acc.evidence.length === 0 && !acc.isHeadingTopic) continue;
			const category = pickCategory(acc);
			const eid = entityId(category, acc.displayName);
			entityCategoryByKey.set(acc.key, category);
			entityIdByKey.set(acc.key, eid);

			const bestQuote = acc.definitionalQuote || acc.evidence[0]?.quote || '';
			const description =
				bestQuote.length > 260 ? `${bestQuote.slice(0, 257).trimEnd()}…` : bestQuote;

			entityInputs.push({
				id: eid,
				type: category,
				name: acc.displayName,
				aliases: [...acc.aliases],
				description,
				properties: {
					mentions: Math.max(1, acc.mentions),
					...(acc.sections.size > 0 ? { section: [...acc.sections][0]! } : {})
				},
				evidence: acc.evidence
			});
		}

		// Pass 3: Extract verbatim-grounded relationships between co-occurring entities
		const relationInputs: SelfGraphRelationInput[] = [];
		const explicitPairs = new Set<string>();

		sentences.forEach((sentence, sIdx) => {
			const spans = allSentenceMentions.get(sIdx);
			if (!spans || spans.length < 2) return;

			const baseEvidence: SelfGraphEvidence = {
				source_id: document.sourceId,
				source_version: sourceVersion,
				chunk_id: sentence.chunkId,
				quote: sentence.text,
				start_offset: sentence.start,
				end_offset: sentence.end,
				confidence: 0.8,
				...(sentence.section ? { section: sentence.section } : {})
			};

			// Evaluate nearby pairs (within up to 2 hops in the same sentence)
			for (let i = 0; i < spans.length; i++) {
				const a = spans[i]!;
				const fromId = entityIdByKey.get(a.key);
				const fromCat = entityCategoryByKey.get(a.key);
				if (!fromId || !fromCat) continue;

				for (let j = i + 1; j < Math.min(spans.length, i + 3); j++) {
					const b = spans[j]!;
					const toId = entityIdByKey.get(b.key);
					const toCat = entityCategoryByKey.get(b.key);
					if (!toId || !toCat || fromId === toId) continue;

					const between = sentence.text.slice(a.end, b.start);
					const matched = classifyRelationBetween(between, fromCat, toCat);
					if (matched) {
						const src = matched.reverse ? toId : fromId;
						const dst = matched.reverse ? fromId : toId;
						const pairKey = [src, dst].sort().join('::');
						explicitPairs.add(pairKey);
						relationInputs.push({
							from_entity: src,
							type: matched.type,
							to_entity: dst,
							confidence: matched.confidence,
							properties: { basis: 'syntactic-pattern' },
							evidence: [{ ...baseEvidence, confidence: matched.confidence }]
						});
					} else if (this.includeCoOccurrence && j === i + 1 && between.length <= 120) {
						const pairKey = [fromId, toId].sort().join('::');
						if (!explicitPairs.has(pairKey)) {
							relationInputs.push({
								from_entity: fromId,
								type: 'CO_OCCURS_WITH',
								to_entity: toId,
								confidence: 0.48,
								properties: { basis: 'sentence-co-occurrence' },
								evidence: [{ ...baseEvidence, confidence: 0.48 }]
							});
						}
					}
				}
			}

			// Link section Topic node to primary entities introduced in this section
			if (sentence.section) {
				const leafHeading = sentence.section.split(' > ').pop()?.trim() ?? '';
				const headingKey = foldText(leafHeading);
				const headingId = entityIdByKey.get(headingKey);
				if (headingId) {
					const firstSpan = spans[0]!;
					const targetId = entityIdByKey.get(firstSpan.key);
					if (targetId && targetId !== headingId) {
						relationInputs.push({
							from_entity: headingId,
							type: 'COVERS',
							to_entity: targetId,
							confidence: 0.65,
							properties: { basis: 'section-heading' },
							evidence: [{ ...baseEvidence, confidence: 0.65 }]
						});
					}
				}
			}
		});

		// Prune CO_OCCURS_WITH between two entities if an explicit semantic relation already exists between them
		const semanticPairSet = new Set<string>();
		for (const rel of relationInputs) {
			if (rel.type !== 'CO_OCCURS_WITH') {
				semanticPairSet.add([rel.from_entity, rel.to_entity].sort().join('::'));
			}
		}
		const filteredRelations = relationInputs.filter((rel) => {
			if (rel.type !== 'CO_OCCURS_WITH') return true;
			return !semanticPairSet.has([rel.from_entity, rel.to_entity].sort().join('::'));
		});

		return {
			entities: entityInputs,
			relations: filteredRelations,
			warnings: []
		};
	}
}
