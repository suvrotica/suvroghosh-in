<script lang="ts">
	import { asset } from '$app/paths';
	import type {
		DocumentMetrics,
		ExtractorMode,
		GenerationOptions,
		GenerationProgress,
		SampleDocument,
		SelfGraphWarning
	} from '$lib/visualizations/knowledge-graph/types';
	import {
		formatByteSize,
		MAX_DOCUMENT_BYTES,
		validateTxtFile
	} from '$lib/visualizations/knowledge-graph/textProcessor';

	interface Props {
		text: string;
		fileName: string;
		metrics: DocumentMetrics;
		samples: readonly SampleDocument[];
		activeSampleId: string | null;
		options: GenerationOptions;
		busy: boolean;
		progress: GenerationProgress | null;
		error: string | null;
		warnings: readonly SelfGraphWarning[];
		onTextChange: (nextText: string, nextFileName?: string) => void;
		onSelectSample: (sampleId: string) => void;
		onClear: () => void;
		onOptionsChange: (next: GenerationOptions) => void;
		onGenerate: () => void;
	}

	let {
		text,
		fileName,
		metrics,
		samples,
		activeSampleId,
		options,
		busy,
		progress,
		error,
		warnings,
		onTextChange,
		onSelectSample,
		onClear,
		onOptionsChange,
		onGenerate
	}: Props = $props();

	let dragging = $state(false);
	let uploadError = $state<string | null>(null);
	let showEngineOptions = $state(false);
	let fileInput: HTMLInputElement;

	export function openFilePicker() {
		fileInput?.click();
	}

	async function handleFile(file: File) {
		uploadError = null;
		try {
			validateTxtFile({ name: file.name, size: file.size, type: file.type });
			const content = await file.text();
			onTextChange(content, file.name);
			onGenerate();
		} catch (err) {
			uploadError = err instanceof Error ? err.message : 'Unable to read this file.';
		}
	}

	function handleInputChange(event: Event) {
		const target = event.currentTarget as HTMLInputElement;
		const file = target.files?.[0];
		if (file) {
			void handleFile(file);
		}
		target.value = '';
	}

	function handleDrop(event: DragEvent) {
		event.preventDefault();
		dragging = false;
		const file = event.dataTransfer?.files?.[0];
		if (file) {
			void handleFile(file);
		}
	}

	function updateExtractorMode(mode: ExtractorMode) {
		onOptionsChange({ ...options, extractorMode: mode });
	}
</script>

<div class="skg-pane-scroll" aria-label="Document Input and Processing Controls">
	<div class="skg-section-header">
		<h2 class="skg-section-title">TXT Document Input</h2>
		<span class="skg-pill" title="Runs 100% locally in a browser Web Worker with no external APIs">
			<span class="skg-dot" style="background: var(--skg-accent);"></span>
			Local · No API
		</span>
	</div>

	<input
		bind:this={fileInput}
		type="file"
		accept=".txt,.md,.text,text/plain,text/markdown"
		class="sr-only"
		aria-label="Upload a plain-text (.txt) file"
		onchange={handleInputChange}
	/>

	<div
		class="skg-dropzone"
		role="button"
		tabindex="0"
		data-dragging={dragging}
		aria-label="Drop a .txt file here or press Enter to choose a file"
		onclick={() => fileInput?.click()}
		onkeydown={(e) => {
			if (e.key === 'Enter' || e.key === ' ') {
				e.preventDefault();
				fileInput?.click();
			}
		}}
		ondragover={(e) => {
			e.preventDefault();
			dragging = true;
		}}
		ondragleave={() => (dragging = false)}
		ondrop={handleDrop}
	>
		<div class="skg-drop-icon" aria-hidden="true">
			<svg
				width="20"
				height="20"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
			>
				<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
				<polyline points="17 8 12 3 7 8" />
				<line x1="12" y1="3" x2="12" y2="15" />
			</svg>
		</div>
		<p class="skg-drop-title">Drop a <strong>.txt</strong> file or click to browse</p>
		<p class="skg-drop-sub">
			UTF-8 plain text or Markdown up to {formatByteSize(MAX_DOCUMENT_BYTES)} · Never leaves your device
		</p>
	</div>

	<div class="skg-file-bar">
		<div class="skg-file-meta" title={fileName}>
			<span class="skg-file-name skg-mono">{fileName}</span>
			<span class="skg-file-size">{formatByteSize(metrics.byteSize)}</span>
		</div>
		<div class="skg-file-actions">
			<button
				type="button"
				class="skg-btn skg-btn-sm"
				onclick={() => fileInput?.click()}
				disabled={busy}
			>
				Replace
			</button>
			<button
				type="button"
				class="skg-btn skg-btn-sm"
				onclick={() => {
					uploadError = null;
					onClear();
				}}
				disabled={busy || !text}
			>
				Clear
			</button>
		</div>
	</div>

	<div class="skg-sample-row">
		<label class="skg-label" for="skg-sample-select">Try a sample TXT</label>
		<div class="skg-sample-controls">
			<select
				id="skg-sample-select"
				class="skg-select"
				value={activeSampleId ?? ''}
				onchange={(e) => {
					const val = (e.currentTarget as HTMLSelectElement).value;
					if (val) onSelectSample(val);
				}}
				disabled={busy}
			>
				<option value="">Custom document…</option>
				{#each samples as sample (sample.id)}
					<option value={sample.id}>{sample.title}</option>
				{/each}
			</select>
			<a
				href={asset('/samples/knowledge-graph-sample.txt')}
				download="knowledge-graph-sample.txt"
				class="skg-btn skg-btn-sm"
				title="Download example .txt file for testing upload"
			>
				.txt ↓
			</a>
		</div>
	</div>

	<div class="skg-editor-wrap">
		<label class="skg-label" for="skg-text-editor">Paste or edit text</label>
		<textarea
			id="skg-text-editor"
			class="skg-editor-textarea"
			placeholder="Paste any plain-text article, research notes, transcript, or upload a .txt file above…"
			value={text}
			oninput={(e) => {
				uploadError = null;
				onTextChange((e.currentTarget as HTMLTextAreaElement).value);
			}}
			spellcheck="false"
		></textarea>
	</div>

	<div class="skg-stats-strip" aria-label="Document statistics">
		<div class="skg-stat-box">
			<span class="skg-stat-label">Words</span>
			<span class="skg-stat-value">{metrics.wordCount.toLocaleString()}</span>
		</div>
		<div class="skg-stat-box">
			<span class="skg-stat-label">Characters</span>
			<span class="skg-stat-value">{metrics.characterCount.toLocaleString()}</span>
		</div>
		<div class="skg-stat-box">
			<span class="skg-stat-label">Sentences</span>
			<span class="skg-stat-value">{metrics.sentenceCount.toLocaleString()}</span>
		</div>
	</div>

	<div class="skg-options-box">
		<button
			type="button"
			class="skg-options-toggle"
			aria-expanded={showEngineOptions}
			onclick={() => (showEngineOptions = !showEngineOptions)}
		>
			<span>SelfGraph Engine Settings</span>
			<span aria-hidden="true">{showEngineOptions ? '−' : '+'}</span>
		</button>

		{#if showEngineOptions}
			<div class="skg-options-body">
				<div class="skg-field">
					<span class="skg-label">Extractor Mode</span>
					<div class="skg-segmented">
						<button
							type="button"
							class="skg-seg-btn"
							data-active={options.extractorMode === 'local-nlp'}
							onclick={() => updateExtractorMode('local-nlp')}
						>
							Local NLP
						</button>
						<button
							type="button"
							class="skg-seg-btn"
							data-active={options.extractorMode === 'selfgraph-regex'}
							onclick={() => updateExtractorMode('selfgraph-regex')}
						>
							SelfGraph Regex
						</button>
					</div>
				</div>

				<label class="skg-field">
					<div class="skg-range-head">
						<span class="skg-label">Max Displayed Nodes</span>
						<span class="skg-mono">{options.maxNodes}</span>
					</div>
					<input
						type="range"
						min="30"
						max="220"
						step="10"
						value={options.maxNodes}
						oninput={(e) =>
							onOptionsChange({
								...options,
								maxNodes: Number((e.currentTarget as HTMLInputElement).value)
							})}
					/>
				</label>

				<label class="skg-check">
					<input
						type="checkbox"
						checked={options.fuzzyResolution}
						onchange={(e) =>
							onOptionsChange({
								...options,
								fuzzyResolution: (e.currentTarget as HTMLInputElement).checked
							})}
					/>
					<span>SelfGraph fuzzy entity deduplication</span>
				</label>

				<label class="skg-check">
					<input
						type="checkbox"
						checked={options.includeCoOccurrence}
						onchange={(e) =>
							onOptionsChange({
								...options,
								includeCoOccurrence: (e.currentTarget as HTMLInputElement).checked
							})}
					/>
					<span>Include sentence co-occurrence links</span>
				</label>
			</div>
		{/if}
	</div>

	<button
		type="button"
		class="skg-btn skg-btn-primary skg-generate-btn"
		onclick={onGenerate}
		disabled={busy || !text.trim()}
	>
		{#if busy}
			<span class="skg-spinner" aria-hidden="true"></span>
			Generating Knowledge Graph…
		{:else}
			Generate Knowledge Graph
		{/if}
	</button>

	{#if busy && progress}
		<div class="skg-progress-wrap" role="status" aria-live="polite">
			<div class="skg-progress-top">
				<span>{progress.message}</span>
				<span class="skg-mono">{progress.percent}%</span>
			</div>
			<div class="skg-progress-track">
				<div class="skg-progress-bar" style={`width: ${progress.percent}%`}></div>
			</div>
		</div>
	{/if}

	{#if uploadError || error}
		<div class="skg-alert skg-alert-error" role="alert">
			<strong>Could not process document:</strong>
			{uploadError ?? error}
		</div>
	{/if}

	{#if warnings.length > 0 && !busy}
		{#each warnings as warning (warning.code + warning.message)}
			<div class="skg-alert skg-alert-warn" role="status">
				{warning.message}
			</div>
		{/each}
	{/if}
</div>

<style>
	.skg-section-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}
	.skg-drop-icon {
		color: var(--skg-accent);
		margin-bottom: 4px;
		display: inline-flex;
	}
	.skg-drop-title {
		margin: 0;
		font-size: 12.5px;
		color: var(--skg-ink);
	}
	.skg-drop-sub {
		margin: 3px 0 0;
		font-size: 11px;
		color: var(--skg-ink-faint);
	}
	.skg-file-bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 7px 10px;
		border-radius: 9px;
		background: var(--skg-bg-card);
		border: 1px solid var(--skg-border);
	}
	.skg-file-meta {
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.skg-file-name {
		font-size: 11.5px;
		font-weight: 600;
		color: var(--skg-ink);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.skg-file-size {
		font-size: 11px;
		color: var(--skg-ink-faint);
	}
	.skg-file-actions {
		display: flex;
		gap: 5px;
		flex-shrink: 0;
	}
	.skg-sample-row,
	.skg-editor-wrap,
	.skg-field {
		display: flex;
		flex-direction: column;
		gap: 5px;
	}
	.skg-editor-wrap {
		flex: 1;
		min-height: 180px;
	}
	.skg-label {
		font-size: 11.5px;
		font-weight: 600;
		color: var(--skg-ink-muted);
	}
	.skg-sample-controls {
		display: flex;
		gap: 6px;
	}
	.skg-select {
		flex: 1;
		min-width: 0;
		min-height: 30px;
		padding: 0 8px;
		border-radius: 7px;
		border: 1px solid var(--skg-border);
		background: var(--skg-bg-input);
		font-size: 12px;
	}
	.skg-options-box {
		border-radius: 9px;
		border: 1px solid var(--skg-border);
		background: var(--skg-bg-card);
		overflow: hidden;
	}
	.skg-options-toggle {
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 8px 10px;
		border: 0;
		background: transparent;
		font-size: 12px;
		font-weight: 600;
		color: var(--skg-ink-muted);
		cursor: pointer;
	}
	.skg-options-body {
		padding: 0 10px 10px;
		display: flex;
		flex-direction: column;
		gap: 9px;
		border-top: 1px solid var(--skg-border);
		padding-top: 9px;
	}
	.skg-segmented {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 4px;
		padding: 3px;
		border-radius: 8px;
		background: var(--skg-bg-input);
		border: 1px solid var(--skg-border);
	}
	.skg-seg-btn {
		min-height: 26px;
		border: 0;
		border-radius: 6px;
		background: transparent;
		color: var(--skg-ink-muted);
		font-size: 11.5px;
		font-weight: 600;
		cursor: pointer;
	}
	.skg-seg-btn[data-active='true'] {
		background: var(--skg-accent-soft);
		color: var(--skg-accent);
	}
	.skg-range-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		font-size: 11.5px;
	}
	.skg-check {
		display: flex;
		align-items: center;
		gap: 7px;
		font-size: 12px;
		color: var(--skg-ink-muted);
		cursor: pointer;
	}
	.skg-generate-btn {
		width: 100%;
		min-height: 40px;
		font-size: 13.5px;
	}
	.skg-progress-top {
		display: flex;
		justify-content: space-between;
		gap: 8px;
		font-size: 11.5px;
	}
	.skg-spinner {
		width: 14px;
		height: 14px;
		border-radius: 999px;
		border: 2px solid currentColor;
		border-top-color: transparent;
		animation: skg-spin 700ms linear infinite;
	}
	@keyframes skg-spin {
		to {
			transform: rotate(360deg);
		}
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}
</style>
