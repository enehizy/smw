import { artists, news, services } from '#lib/content.ts';
import { SITE_URL } from '#lib/seo.ts';
import type { RequestHandler } from './$types';

// /sitemap.xml: every public page, so search engines find new artists and articles without
// waiting to stumble on a link. Built from the CMS content on each request.
export const prerender = false;

const xml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const GET: RequestHandler = () => {
	const pages: { path: string; lastmod?: string }[] = [
		{ path: '/' },
		{ path: '/about' },
		{ path: '/artists' },
		{ path: '/music' },
		{ path: '/music/releases' },
		{ path: '/videos' },
		{ path: '/news', lastmod: news.map((n) => n.date).sort().at(-1) },
		{ path: '/contact' },
		{ path: '/shop' },
		...artists.map((a) => ({ path: `/artists/${a.slug}` })),
		...news.map((n) => ({ path: `/news/${n.slug}`, lastmod: n.date })),
		...services.map((s) => ({ path: `/services/${s.slug}` }))
	];

	const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages
	.map(
		(p) =>
			`<url><loc>${xml(SITE_URL + p.path)}</loc>${/^\d{4}-\d{2}-\d{2}/.test(p.lastmod ?? '') ? `<lastmod>${p.lastmod!.slice(0, 10)}</lastmod>` : ''}</url>`
	)
	.join('\n')}
</urlset>
`;
	return new Response(body, {
		headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' }
	});
};
