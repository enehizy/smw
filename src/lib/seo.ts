// What search engines and link previews read: the site's public address, page descriptions and
// structured data (schema.org JSON-LD). Texts come from the CMS; this file only shapes them.
import { aboutPage, artists, site } from '#lib/content.ts';

/** The public website. Canonical links, the sitemap and structured data always point here. */
export const SITE_URL = 'https://sleshmusicworldwide.com';

/** An on-site path or upload as a full address; outside links stay as they are. */
export const absoluteUrl = (href: string) => (href.startsWith('/') ? SITE_URL + encodeURI(href) : href);

/** Plain text from CMS HTML or Markdown, cut at a word boundary to about `max` characters. */
export function excerpt(value: string, max = 160) {
	const plain = value
		.replace(/<[^>]+>/g, ' ')
		.replace(/[#*_>`]/g, '')
		.replace(/&nbsp;/g, ' ')
		.replace(/&amp;/g, '&')
		.replace(/&quot;/g, '"')
		.replace(/&#39;|&rsquo;/g, '’')
		.replace(/\s+/g, ' ')
		.trim();
	if (plain.length <= max) return plain;
	return plain.slice(0, plain.lastIndexOf(' ', max - 1)).replace(/[,;:.\s]+$/, '') + '…';
}

/** The site-wide description: Site settings → Search & sharing, else the About intro. */
export const siteDescription = () => site.seoDescription || excerpt(aboutPage.intro) || excerpt(aboutPage.subtitle);

/** Picture for link previews when a page has none of its own. */
export const defaultShareImage = () => site.shareImage || artists[0]?.banner || site.logo;

/** Profile links that point at an actual account, not a placeholder such as https://x.com. */
export const profileLinks = (links: { href: string }[]) =>
	links.map((l) => l.href).filter((href) => {
		try {
			return new URL(href).pathname.replace(/\/+$/, '') !== '';
		} catch {
			return false;
		}
	});

/** The label itself, for search engines (name, logo, socials, phone numbers). */
export function organizationData() {
	return {
		'@type': 'Organization',
		'@id': `${SITE_URL}/#organization`,
		name: site.name,
		alternateName: 'SMW',
		url: SITE_URL,
		logo: absoluteUrl(site.logo),
		description: siteDescription(),
		sameAs: profileLinks(site.socials),
		contactPoint: site.phones.map((telephone) => ({ '@type': 'ContactPoint', telephone, contactType: 'customer service' }))
	};
}

/**
 * JSON-LD as a <script> tag. `<` is escaped so text in the data can never close the tag early.
 */
export function jsonLdTag(data: object) {
	const json = JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c');
	return `<script type="application/ld+json">${json}</script>`;
}
