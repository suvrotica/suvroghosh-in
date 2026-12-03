/**
 * Zero-dependency embeddable widget loader for SelfGraph Studio.
 *
 * Usage on any blog page:
 *   <div
 *     data-kg-embed
 *     data-theme="dark"
 *     data-height="760px"
 *     data-sample="knowledge-graphs-and-computing"
 *   ></div>
 *   <script src="/embed/knowledge-graph.js" defer></script>
 */
(function initSelfGraphEmbed() {
	if (typeof window === 'undefined' || typeof document === 'undefined') return;

	function resolveBaseOrigin() {
		const currentScript = document.currentScript;
		if (currentScript && currentScript instanceof HTMLScriptElement && currentScript.src) {
			try {
				return new URL(currentScript.src, window.location.href).origin;
			} catch {
				// Fall back to current origin
			}
		}
		return window.location.origin;
	}

	const defaultOrigin = resolveBaseOrigin();

	function buildEmbedUrl(hostEl) {
		const explicitSrc = hostEl.getAttribute('data-src');
		if (explicitSrc) {
			try {
				const parsed = new URL(explicitSrc, window.location.href);
				if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
					return parsed.toString();
				}
			} catch {
				// Fall back to safe same-origin embed route
			}
		}

		const url = new URL('/tools/knowledge-graph/embed', defaultOrigin);
		const theme = hostEl.getAttribute('data-theme');
		if (theme === 'light' || theme === 'dark') url.searchParams.set('theme', theme);
		const sample = hostEl.getAttribute('data-sample');
		if (sample) url.searchParams.set('sample', sample);
		const panel = hostEl.getAttribute('data-panel');
		if (panel === 'collapsed') url.searchParams.set('panel', 'collapsed');
		return url.toString();
	}

	function mountElement(hostEl) {
		if (!hostEl || hostEl.getAttribute('data-kg-mounted') === 'true') return null;

		const height = hostEl.getAttribute('data-height') || '760px';
		const title = hostEl.getAttribute('data-title') || 'Interactive Knowledge Graph Explorer';
		const src = buildEmbedUrl(hostEl);

		const iframe = document.createElement('iframe');
		iframe.src = src;
		iframe.title = title;
		iframe.loading = 'lazy';
		iframe.setAttribute('allow', 'fullscreen');
		iframe.style.width = '100%';
		iframe.style.height = height;
		iframe.style.minHeight = '560px';
		iframe.style.border = '0';
		iframe.style.borderRadius = '14px';
		iframe.style.display = 'block';
		iframe.style.background = '#080c14';

		hostEl.textContent = '';
		hostEl.appendChild(iframe);
		hostEl.setAttribute('data-kg-mounted', 'true');

		const initialText = hostEl.getAttribute('data-text');
		if (initialText) {
			iframe.addEventListener('load', () => {
				try {
					const targetOrigin = new URL(src).origin;
					iframe.contentWindow?.postMessage(
						{
							type: 'skg:load-text',
							text: initialText,
							fileName: hostEl.getAttribute('data-filename') || 'embedded.txt'
						},
						targetOrigin
					);
				} catch {
					// Cross-origin postMessage ignored safely
				}
			});
		}

		return iframe;
	}

	function mountAll() {
		const nodes = document.querySelectorAll('[data-kg-embed]');
		nodes.forEach((el) => mountElement(el));
	}

	window.SelfGraphEmbed = {
		mount: mountElement,
		mountAll,
		loadText(containerOrIframe, text, fileName) {
			const iframe =
				containerOrIframe instanceof HTMLIFrameElement
					? containerOrIframe
					: containerOrIframe?.querySelector?.('iframe');
			if (!iframe || !iframe.contentWindow) return false;
			try {
				const targetOrigin = new URL(iframe.src, window.location.href).origin;
				iframe.contentWindow.postMessage(
					{ type: 'skg:load-text', text, fileName: fileName || 'document.txt' },
					targetOrigin
				);
				return true;
			} catch {
				return false;
			}
		}
	};

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', mountAll, { once: true });
	} else {
		mountAll();
	}
})();
