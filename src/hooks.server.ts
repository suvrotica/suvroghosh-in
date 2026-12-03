import { building } from '$app/environment';
import { redirect, type Handle } from '@sveltejs/kit';
import { slugifyCategory } from '$lib/content/categories';
import { notesAuthReferrerPolicy } from '$lib/server/notes/referrer-policy';
import { resolveNotesUser } from '$lib/server/notes/supabase';

export const BARNUM_LAB_PATHNAME =
	'/blog/visualizations/the-profile-that-knows-almost-nothing-about-you';

export function applyRoutePreloadPolicy(pathname: string, headers: Headers): void {
	if (pathname === BARNUM_LAB_PATHNAME) headers.delete('link');
}

export const handle: Handle = async ({ event, resolve }) => {
	const path = event.url.pathname;
	event.locals.supabase = null;
	event.locals.user = null;
	event.locals.requestId = crypto.randomUUID();
	event.locals.supabaseResponseHeaders = {};

	const match = path.match(/^\/blog\/([^/]+)(\/.*)?$/);
	if (match) {
		const rawCategory = decodeURIComponent(match[1]);
		const normalized = slugifyCategory(rawCategory);
		const rest = match[2] ?? '';

		if (rawCategory !== normalized) {
			throw redirect(301, `/blog/${normalized}${rest}`);
		}
	}

	const matchesPath = (base: string) => path === base || path.startsWith(`${base}/`);
	const isStudio = matchesPath('/notes/studio');
	const isSignIn = matchesPath('/notes/sign-in');
	const isForgotPassword = matchesPath('/notes/forgot-password');
	const isResetPassword = matchesPath('/notes/reset-password');
	const isNotesAuthCallback = matchesPath('/notes/auth');
	const isNotesAuth = isSignIn || isForgotPassword || isResetPassword || isNotesAuthCallback;
	const isProtectedNotesApi = matchesPath('/api/notes');
	const isCommentEmailAction = matchesPath('/api/comments/moderate');
	const isPromptAtlasApi = matchesPath('/api/prompt-atlas');
	const isMindmapStudioApi = matchesPath('/api/mindmap-studio');
	const isUmlApi = matchesPath('/api/uml');
	const isRecorderTool = matchesPath('/tools/recorder');
	const isRadioTool = matchesPath('/tools/radio');
	const isRadioApi = matchesPath('/api/radio');
	const isKnowledgeGraphEmbed = path === '/tools/knowledge-graph/embed';
	const needsNotesSession = isStudio || isSignIn || isResetPassword || isProtectedNotesApi;
	if (needsNotesSession) {
		try {
			await resolveNotesUser(event);
		} catch {
			// Authentication must fail closed with private headers, including when its
			// provider does not respond. Never fall through to the owner report query.
			return new Response('The private workspace is temporarily unavailable. Please try again.', {
				status: 503,
				headers: {
					'cache-control': 'private, no-cache, no-store, must-revalidate, max-age=0',
					'x-robots-tag': 'noindex, nofollow, noarchive',
					'x-content-type-options': 'nosniff',
					'x-frame-options': 'DENY',
					'permissions-policy': 'camera=(), microphone=(), geolocation=()',
					'referrer-policy': 'no-referrer',
					'x-request-id': event.locals.requestId
				}
			});
		}
	}

	let response: Response;
	if (isRadioTool || isRadioApi) {
		const { withRadioPersistence } = await import('$lib/server/radio/persistence');
		response = await withRadioPersistence(event, async () => resolve(event));
	} else {
		response = await resolve(event);
	}
	response.headers.set('x-request-id', event.locals.requestId);
	for (const [name, value] of Object.entries(event.locals.supabaseResponseHeaders)) {
		response.headers.set(name, value);
	}
	response.headers.set(
		'referrer-policy',
		// A native form POST can serialize Origin as null under no-referrer, which
		// SvelteKit correctly rejects. Keep no-referrer only while a secret is still
		// present in the URL; clean auth pages never send a referrer cross-origin.
		isNotesAuth
			? notesAuthReferrerPolicy(event.url)
			: isCommentEmailAction || isRadioTool || isRadioApi
				? !building && event.url.search
					? 'no-referrer'
					: 'same-origin'
				: 'strict-origin-when-cross-origin'
	);
	response.headers.set('x-content-type-options', 'nosniff');
	response.headers.set('x-frame-options', isKnowledgeGraphEmbed ? 'SAMEORIGIN' : 'DENY');
	if (isKnowledgeGraphEmbed) {
		const csp = response.headers.get('content-security-policy');
		if (csp) {
			response.headers.set(
				'content-security-policy',
				csp.replace(/frame-ancestors\s+'none'/i, "frame-ancestors 'self'")
			);
		}
		response.headers.set('x-robots-tag', 'noindex, nofollow');
	}
	response.headers.set(
		'permissions-policy',
		isRecorderTool || isRadioTool
			? 'camera=(), microphone=(self), geolocation=()'
			: 'camera=(), microphone=(), geolocation=()'
	);
	if (
		isStudio ||
		isNotesAuth ||
		isProtectedNotesApi ||
		isCommentEmailAction ||
		isPromptAtlasApi ||
		isMindmapStudioApi ||
		isUmlApi ||
		isRadioTool ||
		isRadioApi
	) {
		response.headers.set(
			'cache-control',
			'private, no-cache, no-store, must-revalidate, max-age=0'
		);
		response.headers.set('pragma', 'no-cache');
		response.headers.set('expires', '0');
		response.headers.set('x-robots-tag', 'noindex, nofollow, noarchive');
	}
	applyRoutePreloadPolicy(path, response.headers);
	return response;
};
