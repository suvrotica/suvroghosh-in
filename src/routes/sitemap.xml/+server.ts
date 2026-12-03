import { siteUrl } from '$lib/components/seo/SEO';
import { postPath } from '$lib/content/posts';
import { comicCatalog, comicPath } from '$lib/content/comics';
import { categoryTrail } from '$lib/content/categories';
import { sketchMuseumResource } from '$lib/content/site-resources';
import { promotedTopicPath, topicHeadquartersPath, topicPath } from '$lib/content/topics';
import {
	getCuratedReadingPaths,
	getPublishedArchiveMonths,
	getPublishedPosts,
	getPublishedPostsByCollection,
	getPublishedTopics
} from '$lib/server/content/posts';
import {
	getAllPublishedResources,
	newestPublishedResourceDate
} from '$lib/server/content/resources';
import { getTopicHeadquartersSummaries } from '$lib/server/content/topic-headquarters';

export const prerender = true;

function escapeXml(value: string) {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;');
}

export async function GET() {
	const categoryLastMod = new Map<string, string>();
	const yearLastMod = new Map<string, string>();
	const publishedPosts = getPublishedPosts();
	const publishedResources = getAllPublishedResources();

	const posts = publishedPosts.map((post) => {
		const category = post.categorySlug ?? 'uncategorized';
		const year = /^\d{4}/.exec(post.date)?.[0];
		const lastMod = post.dateModified ?? post.date;
		for (const categorySlug of categoryTrail(category)) {
			const previous = categoryLastMod.get(categorySlug);
			if (!previous || new Date(lastMod).getTime() > new Date(previous).getTime()) {
				categoryLastMod.set(categorySlug, lastMod);
			}
		}
		if (year) {
			const previousYear = yearLastMod.get(year);
			if (!previousYear || new Date(lastMod).getTime() > new Date(previousYear).getTime()) {
				yearLastMod.set(year, lastMod);
			}
		}

		return {
			url: siteUrl + postPath(post),
			lastMod
		};
	});
	const blogLastMod = posts.reduce(
		(latest, post) => (post.lastMod > latest ? post.lastMod : latest),
		'1970-01-01'
	);
	const appsLastMod = getPublishedPostsByCollection('apps').reduce((latest, post) => {
		const modified = post.dateModified ?? post.date;
		return modified > latest ? modified : latest;
	}, '1970-01-01');
	const comicsLastMod = comicCatalog.reduce<string | undefined>(
		(latest, comic) => (!latest || comic.published > latest ? comic.published : latest),
		undefined
	);
	const comics = comicCatalog.map((comic) => ({
		url: siteUrl + comicPath(comic),
		lastMod: comic.published
	}));

	const categories = Array.from(categoryLastMod.entries()).map(([category, lastMod]) => ({
		url: siteUrl + '/blog/' + category,
		lastMod
	}));
	const years = Array.from(yearLastMod.entries()).map(([year, lastMod]) => ({
		url: siteUrl + '/blog/archive/' + year,
		lastMod
	}));
	const months = getPublishedArchiveMonths().map((month) => ({
		url: `${siteUrl}/blog/archive/${month.year}/${month.month}`,
		lastMod: month.lastModified
	}));
	const publishedTopics = getPublishedTopics();
	const legacyTopics = publishedTopics.filter((topic) => !promotedTopicPath(topic.slug));
	const topics = legacyTopics.map((topic) => ({
		url: siteUrl + topicPath(topic.slug),
		lastMod: topic.lastModified
	}));
	const topicIndexLastMod = legacyTopics.reduce(
		(latest, topic) =>
			new Date(topic.lastModified).getTime() > new Date(latest).getTime()
				? topic.lastModified
				: latest,
		'1970-01-01'
	);
	const topicHeadquarters = getTopicHeadquartersSummaries();
	const headquartersPages = topicHeadquarters.map((topic) => ({
		url: siteUrl + topicHeadquartersPath(topic.slug),
		lastMod: topic.effectiveDateModified
	}));
	const headquartersIndexLastMod = topicHeadquarters.reduce(
		(latest, topic) =>
			topic.effectiveDateModified > latest ? topic.effectiveDateModified : latest,
		'1970-01-01'
	);
	const startHereLastMod = getCuratedReadingPaths()
		.flatMap((path) => path.posts)
		.reduce((latest, post) => {
			const lastModified = post.dateModified ?? post.date;
			return new Date(lastModified).getTime() > new Date(latest).getTime() ? lastModified : latest;
		}, '1970-01-01');
	const resources = publishedResources.map((resource) => ({
		url: siteUrl + resource.path,
		lastMod: resource.dateModified ?? resource.date
	}));

	const pages: { url: string; lastMod?: string }[] = [
		{
			url: siteUrl + '/',
			lastMod: comicsLastMod && comicsLastMod > blogLastMod ? comicsLastMod : blogLastMod
		},
		{ url: siteUrl + '/start-here', lastMod: startHereLastMod },
		{ url: siteUrl + '/about', lastMod: '2026-10-20' },
		{ url: siteUrl + '/privacy', lastMod: '2026-10-22' },
		{ url: siteUrl + '/resume', lastMod: '2026-10-20' },
		{ url: siteUrl + '/projects', lastMod: '2026-10-20' },
		{ url: siteUrl + '/tools/synthetic-data-lab' },
		{ url: siteUrl + '/tools/splat-studio' },
		{ url: siteUrl + '/tools/mondrian-studio' },
		{ url: siteUrl + '/tools/pointillism-studio' },
		{ url: siteUrl + '/tools/drip-painting-studio' },
		{ url: siteUrl + '/tools/color-field-studio' },
		{ url: siteUrl + '/tools/knowledge-graph' },
		{ url: siteUrl + '/blog/visualizations/bengali-life-through-impressionist-brushstrokes' },
		{ url: siteUrl + '/tools/recorder' },
		{ url: siteUrl + '/consulting', lastMod: '2026-10-20' },
		{ url: siteUrl + '/healthcare-it-gulf', lastMod: '2026-10-20' },
		{ url: siteUrl + '/writing', lastMod: blogLastMod },
		{ url: siteUrl + '/comics', lastMod: comicsLastMod },
		{ url: siteUrl + '/notes' },
		{ url: siteUrl + '/resources', lastMod: newestPublishedResourceDate() },
		{ url: siteUrl + '/images', lastMod: '2026-07-20' },
		{
			url: siteUrl + sketchMuseumResource.path,
			lastMod: sketchMuseumResource.dateModified ?? sketchMuseumResource.date
		},
		{ url: siteUrl + '/blog', lastMod: blogLastMod },
		{ url: siteUrl + '/blog/apps', lastMod: appsLastMod },
		{ url: siteUrl + '/blog/topics', lastMod: topicIndexLastMod },
		{ url: siteUrl + '/topics', lastMod: headquartersIndexLastMod },
		{ url: siteUrl + '/contact', lastMod: '2026-10-20' }
	];
	const urls = [
		...pages,
		...years,
		...months,
		...topics,
		...headquartersPages,
		...resources,
		...comics,
		...categories,
		...posts
	];

	const xml =
		'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
		urls
			.map(
				(page) =>
					'  <url>\n    <loc>' +
					escapeXml(page.url) +
					'</loc>\n    ' +
					(page.lastMod ? '<lastmod>' + new Date(page.lastMod).toISOString() + '</lastmod>' : '') +
					'\n  </url>'
			)
			.join('\n') +
		'\n</urlset>';

	return new Response(xml, {
		headers: {
			'Content-Type': 'application/xml; charset=utf-8',
			'Cache-Control': 'max-age=0, s-maxage=3600'
		}
	});
}
