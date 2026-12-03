<script lang="ts">
	import { SAMPLE_DOCUMENTS } from '$lib/visualizations/knowledge-graph/samples';

	interface Props {
		open: boolean;
		originUrl: string;
		onClose: () => void;
	}

	let { open, originUrl, onClose }: Props = $props();

	let embedTheme = $state<'dark' | 'light'>('dark');
	let embedHeight = $state(760);
	let embedSample = $state(SAMPLE_DOCUMENTS[0]!.id);
	let hideInput = $state(false);
	let copiedKey = $state<string | null>(null);

	const embedSrc = $derived.by(() => {
		const parts: string[] = [];
		if (embedTheme !== 'dark') parts.push(`theme=${encodeURIComponent(embedTheme)}`);
		if (embedSample) parts.push(`sample=${encodeURIComponent(embedSample)}`);
		if (hideInput) parts.push('panel=collapsed');
		const qs = parts.join('&');
		return `${originUrl}/tools/knowledge-graph/embed${qs ? `?${qs}` : ''}`;
	});

	const iframeSnippet = $derived(
		`<iframe
  src="${embedSrc}"
  title="Interactive Knowledge Graph Explorer"
  style="width: 100%; height: ${embedHeight}px; border: 0; border-radius: 14px;"
  loading="lazy"
  allow="fullscreen"
></iframe>`
	);

	const OPEN_SCRIPT = '<' + 'script';
	const CLOSE_SCRIPT = '</' + 'script>';

	const jsWidgetSnippet = $derived(
		`<div
  data-kg-embed
  data-theme="${embedTheme}"
  data-height="${embedHeight}px"
  data-sample="${embedSample}"${hideInput ? '\n  data-panel="collapsed"' : ''}
></div>
${OPEN_SCRIPT} src="${originUrl}/embed/knowledge-graph.js" defer>${CLOSE_SCRIPT}`
	);

	const svelteSnippet = $derived(
		`${OPEN_SCRIPT}>
  import KnowledgeGraphApp from '$lib/components/visualizations/knowledge-graph/KnowledgeGraphApp.svelte';
${CLOSE_SCRIPT}

<div style="height: ${embedHeight}px;">
  <KnowledgeGraphApp
    embedMode={true}
    initialTheme="${embedTheme}"
    initialSampleId="${embedSample}"
    hideInputByDefault={${hideInput}}
  />
</div>`
	);

	async function copyText(key: string, text: string) {
		try {
			await navigator.clipboard.writeText(text);
			copiedKey = key;
			setTimeout(() => {
				if (copiedKey === key) copiedKey = null;
			}, 1800);
		} catch {
			// Ignore if clipboard blocked
		}
	}
</script>

{#if open}
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="skg-modal-backdrop"
		onclick={(e) => {
			if (e.target === e.currentTarget) onClose();
		}}
	>
		<div class="skg-modal" role="dialog" aria-modal="true" aria-labelledby="skg-embed-title">
			<div class="skg-modal-head">
				<div>
					<h2 id="skg-embed-title" class="skg-modal-title">Embed Knowledge Graph Studio</h2>
					<p class="skg-modal-sub">
						Style-isolated, zero-API embed snippets for your blog posts. Runs 100% client-side with
						no external API keys or storage.
					</p>
				</div>
				<button type="button" class="skg-btn skg-btn-sm" onclick={onClose}>Close</button>
			</div>

			<div class="skg-embed-controls">
				<label class="skg-embed-field">
					<span>Theme</span>
					<select bind:value={embedTheme}>
						<option value="dark">Dark (Default)</option>
						<option value="light">Light</option>
					</select>
				</label>
				<label class="skg-embed-field">
					<span>Height (px)</span>
					<input type="number" min="560" max="1200" step="20" bind:value={embedHeight} />
				</label>
				<label class="skg-embed-field">
					<span>Initial sample</span>
					<select bind:value={embedSample}>
						{#each SAMPLE_DOCUMENTS as sample (sample.id)}
							<option value={sample.id}>{sample.title}</option>
						{/each}
					</select>
				</label>
				<label class="skg-embed-check">
					<input type="checkbox" bind:checked={hideInput} />
					<span>Start with input sidebar collapsed</span>
				</label>
			</div>

			<section class="skg-snippet-section">
				<div class="skg-snippet-head">
					<h3>1. Responsive Iframe Snippet (same-origin blog route)</h3>
					<button
						type="button"
						class="skg-btn skg-btn-sm"
						onclick={() => copyText('iframe', iframeSnippet)}
					>
						{copiedKey === 'iframe' ? 'Copied!' : 'Copy'}
					</button>
				</div>
				<pre class="skg-code-block">{iframeSnippet}</pre>
			</section>

			<section class="skg-snippet-section">
				<div class="skg-snippet-head">
					<h3>2. Zero-Dependency JavaScript Widget</h3>
					<button
						type="button"
						class="skg-btn skg-btn-sm"
						onclick={() => copyText('js', jsWidgetSnippet)}
					>
						{copiedKey === 'js' ? 'Copied!' : 'Copy'}
					</button>
				</div>
				<pre class="skg-code-block">{jsWidgetSnippet}</pre>
			</section>

			<section class="skg-snippet-section">
				<div class="skg-snippet-head">
					<h3>3. Direct Svelte / mdsvex Post Component (SuvroGhosh.IN)</h3>
					<button
						type="button"
						class="skg-btn skg-btn-sm"
						onclick={() => copyText('svelte', svelteSnippet)}
					>
						{copiedKey === 'svelte' ? 'Copied!' : 'Copy'}
					</button>
				</div>
				<pre class="skg-code-block">{svelteSnippet}</pre>
			</section>
		</div>
	</div>
{/if}

<style>
	.skg-modal-head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
	}
	.skg-modal-title {
		margin: 0;
		font-size: 18px;
		font-weight: 750;
	}
	.skg-modal-sub {
		margin: 4px 0 0;
		font-size: 12.5px;
		color: var(--skg-ink-muted);
	}
	.skg-embed-controls {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
		gap: 10px;
		padding: 12px;
		border-radius: 10px;
		background: var(--skg-bg-card);
		border: 1px solid var(--skg-border);
	}
	.skg-embed-field {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: 11.5px;
		font-weight: 600;
		color: var(--skg-ink-muted);
	}
	.skg-embed-field input,
	.skg-embed-field select {
		min-height: 30px;
		padding: 0 8px;
		border-radius: 7px;
		border: 1px solid var(--skg-border);
		background: var(--skg-bg-input);
		color: var(--skg-ink);
		font-size: 12px;
	}
	.skg-embed-check {
		display: flex;
		align-items: center;
		gap: 7px;
		font-size: 12px;
		color: var(--skg-ink-muted);
		grid-column: 1 / -1;
	}
	.skg-snippet-section {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.skg-snippet-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}
	.skg-snippet-head h3 {
		margin: 0;
		font-size: 13px;
		font-weight: 700;
	}
</style>
