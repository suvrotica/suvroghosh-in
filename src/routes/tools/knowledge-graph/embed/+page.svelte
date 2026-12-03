<script lang="ts">
	import KnowledgeGraphApp from '$lib/components/visualizations/knowledge-graph/KnowledgeGraphApp.svelte';
</script>

<svelte:head>
	<title>SelfGraph Studio (Embed) | Suvro Ghosh</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<div class="skg-embed-frame">
	<KnowledgeGraphApp embedMode={true} showBackLink={false} />
</div>

<style>
	.skg-embed-frame {
		width: 100%;
		height: 100dvh;
		min-height: 560px;
		overflow: hidden;
	}
</style>
