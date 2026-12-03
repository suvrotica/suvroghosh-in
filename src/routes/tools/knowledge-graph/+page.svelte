<script lang="ts">
	import SEO from '$lib/components/seo/SEO.svelte';
	import { breadcrumbSchema, siteUrl, withSiteGraph } from '$lib/components/seo/SEO';
	import KnowledgeGraphApp from '$lib/components/visualizations/knowledge-graph/KnowledgeGraphApp.svelte';

	const title = 'SelfGraph Studio — Interactive TXT-to-Knowledge-Graph Explorer | Suvro Ghosh';
	const description =
		'Upload or paste any TXT document to generate an interactive, evidence-grounded knowledge graph 100% locally in your browser—no API keys, no payments, powered by SelfGraph core.';
	const canonicalUrl = `${siteUrl}/tools/knowledge-graph`;
</script>

<SEO
	{title}
	{description}
	{canonicalUrl}
	ogImageUrl={`${siteUrl}/images/visualizations/knowledge-graph/social.png`}
	ogImageAlt="Dark interactive knowledge graph showing SelfGraph Core, HydraDB, Entity Resolution, Louvain Clusters, and GraphML nodes connected across glowing communities."
	ogImageWidth={1200}
	ogImageHeight={630}
	keywords={[
		'Knowledge Graph Generator',
		'TXT to Knowledge Graph',
		'SelfGraph',
		'HydraDB',
		'Browser NLP',
		'Graph Visualization',
		'GraphML Export',
		'Entity Resolution',
		'Louvain Clustering'
	]}
	schema={withSiteGraph([
		{
			'@context': 'https://schema.org',
			'@type': 'WebApplication',
			name: 'SelfGraph Studio — TXT-to-Knowledge-Graph Explorer',
			url: canonicalUrl,
			applicationCategory: 'DeveloperApplication',
			operatingSystem: 'Any (Browser-Local)',
			isAccessibleForFree: true,
			description,
			author: { '@id': `${siteUrl}/#person` }
		},
		breadcrumbSchema([
			{ name: 'Home', url: siteUrl },
			{ name: 'Apps', url: `${siteUrl}/blog/apps` },
			{ name: 'SelfGraph Studio', url: canonicalUrl }
		])
	])}
/>

<KnowledgeGraphApp />
