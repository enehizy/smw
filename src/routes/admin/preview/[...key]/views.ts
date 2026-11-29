/**
 * Every CMS entry type with a live preview: folder collections by name, page/settings files as
 * "collection/file" (as in src/lib/server/cms/config.yml). Keep in sync with that file.
 */
export const previewKeys = [
	'news',
	'releases',
	'videos',
	'merch',
	'artists',
	'team',
	'services',
	'pages/home',
	'pages/about',
	'pages/music',
	'pages/releases',
	'pages/videos',
	'pages/artists',
	'pages/news',
	'pages/contact',
	'pages/shop',
	'settings/site',
	'settings/contact-form',
	'settings/emails',
	'settings/errors'
] as const;

export type PreviewKey = (typeof previewKeys)[number];
