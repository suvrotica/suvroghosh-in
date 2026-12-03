/**
 * SelfGraph-compatible ontology & visual category specification.
 *
 * Derived from HydraDB SelfGraph's schema/ontology concepts (Apache-2.0).
 * Colors are chosen for high legibility on both dark (#0d1117) and light (#f8fafc) canvases.
 */

import type { EntityCategory } from '../types';

export interface CategorySpec {
	readonly name: EntityCategory;
	readonly label: string;
	readonly synonyms: readonly string[];
	readonly description: string;
	readonly darkColor: string;
	readonly lightColor: string;
	readonly badgeBgDark: string;
	readonly badgeBgLight: string;
}

export const CATEGORY_SPECS: Readonly<Record<EntityCategory, CategorySpec>> = {
	Person: {
		name: 'Person',
		label: 'Person',
		synonyms: ['author', 'researcher', 'founder', 'scientist', 'leader', 'individual'],
		description: 'Named people, authors, researchers, founders, or historical figures.',
		darkColor: '#60a5fa',
		lightColor: '#1d4ed8',
		badgeBgDark: 'rgba(96, 165, 250, 0.16)',
		badgeBgLight: 'rgba(29, 78, 216, 0.12)'
	},
	Organization: {
		name: 'Organization',
		label: 'Organization',
		synonyms: ['company', 'institution', 'university', 'laboratory', 'firm', 'agency'],
		description: 'Companies, universities, research labs, institutions, teams, or consortia.',
		darkColor: '#f59e0b',
		lightColor: '#b45309',
		badgeBgDark: 'rgba(245, 158, 11, 0.16)',
		badgeBgLight: 'rgba(180, 83, 9, 0.12)'
	},
	Technology: {
		name: 'Technology',
		label: 'Technology',
		synonyms: ['tool', 'software', 'framework', 'database', 'protocol', 'model', 'system'],
		description: 'Software libraries, databases, algorithms, protocols, models, and tools.',
		darkColor: '#2dd4bf',
		lightColor: '#0f766e',
		badgeBgDark: 'rgba(45, 212, 191, 0.16)',
		badgeBgLight: 'rgba(15, 118, 110, 0.12)'
	},
	Concept: {
		name: 'Concept',
		label: 'Concept',
		synonyms: ['idea', 'theory', 'method', 'principle', 'mechanism', 'architecture'],
		description: 'Core ideas, domain concepts, technical methods, theories, and mechanisms.',
		darkColor: '#c084fc',
		lightColor: '#7e22ce',
		badgeBgDark: 'rgba(192, 132, 252, 0.16)',
		badgeBgLight: 'rgba(126, 34, 206, 0.12)'
	},
	Location: {
		name: 'Location',
		label: 'Location',
		synonyms: ['place', 'city', 'country', 'region', 'geography'],
		description: 'Cities, countries, regions, rivers, campuses, and geographic places.',
		darkColor: '#4ade80',
		lightColor: '#15803d',
		badgeBgDark: 'rgba(74, 222, 128, 0.16)',
		badgeBgLight: 'rgba(21, 128, 61, 0.12)'
	},
	Event: {
		name: 'Event',
		label: 'Event',
		synonyms: ['conference', 'release', 'milestone', 'incident', 'era', 'treaty'],
		description: 'Named historical events, conferences, missions, milestones, or releases.',
		darkColor: '#fb7185',
		lightColor: '#be123c',
		badgeBgDark: 'rgba(251, 113, 133, 0.16)',
		badgeBgLight: 'rgba(190, 18, 60, 0.12)'
	},
	Topic: {
		name: 'Topic',
		label: 'Topic',
		synonyms: ['subject', 'domain', 'section', 'theme', 'discipline'],
		description: 'High-level themes, document sections, and interdisciplinary domains.',
		darkColor: '#38bdf8',
		lightColor: '#0369a1',
		badgeBgDark: 'rgba(56, 189, 248, 0.16)',
		badgeBgLight: 'rgba(3, 105, 161, 0.12)'
	},
	Entity: {
		name: 'Entity',
		label: 'Entity',
		synonyms: ['item', 'artifact', 'object', 'name'],
		description: 'General named entities extracted without a narrower category signal.',
		darkColor: '#94a3b8',
		lightColor: '#475569',
		badgeBgDark: 'rgba(148, 163, 184, 0.18)',
		badgeBgLight: 'rgba(71, 85, 105, 0.12)'
	}
};

export const CLUSTER_PALETTE_DARK: readonly string[] = [
	'#38bdf8',
	'#a78bfa',
	'#2dd4bf',
	'#fbbf24',
	'#fb7185',
	'#4ade80',
	'#f97316',
	'#818cf8',
	'#e879f9',
	'#34d399'
];

export const CLUSTER_PALETTE_LIGHT: readonly string[] = [
	'#0284c7',
	'#7c3aed',
	'#0d9488',
	'#d97706',
	'#e11d48',
	'#16a34a',
	'#ea580c',
	'#4f46e5',
	'#c026d3',
	'#059669'
];

export function formatRelationLabel(relType: string): string {
	return relType.toLowerCase().replace(/_/g, ' ').trim();
}
