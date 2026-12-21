// Editable content (managed in Sveltia CMS at /admin) lives as one JSON file per item
// under src/content/. Files are bundled at build time; a CMS commit triggers a rebuild.
import { marked } from 'marked';
import type { IconName } from './icons.ts';

export type StreamingPlatform = 'spotify' | 'apple' | 'audiomack' | 'boomplay' | 'youtube';

export const platforms: { key: StreamingPlatform; label: string }[] = [
	{ key: 'spotify', label: 'Spotify' },
	{ key: 'apple', label: 'Apple Music' },
	{ key: 'audiomack', label: 'Audiomack' },
	{ key: 'boomplay', label: 'Boomplay' },
	{ key: 'youtube', label: 'YouTube Music' }
];

export type Release = {
	slug: string;
	title: string;
	artists: string;
	cover: string;
	date: string;
	/** One link for all platforms (smart link such as lnk.to / vyd.co, or a YouTube link). */
	link: string;
	links: Partial<Record<StreamingPlatform, string>>;
	/** Label artists (by artist file name) whose pages list this; see `byArtist()`. */
	artistSlugs: string[];
};

export type Video = {
	slug: string;
	title: string;
	artists: string;
	youtube: string;
	youtubeId: string | null;
	date: string;
	artistSlugs: string[];
};

export type NewsItem = {
	slug: string;
	title: string;
	summary: string;
	date: string;
	image: string;
	imageFraming: Framing;
	/** Article body rendered from Markdown. Authored by trusted CMS editors only. */
	html: string;
	/** Optional button under the article (e.g. "Pre-Order"); shown only when both are set. */
	cta: { label: string; href: string } | null;
};

type Raw = Record<string, unknown>;

/**
 * How a photo sits in its frame, set per photo in the CMS ("Photo framing"): zoom in percent
 * (100 = as uploaded) and which point stays in view, 0–100 from the left and from the top.
 * The uploaded file is never changed.
 */
export type Framing = { zoom: number; x: number; y: number };

const between = (value: unknown, min: number, max: number, fallback: number) => {
	const n = Number(value);
	return value === undefined || value === null || value === '' || !Number.isFinite(n)
		? fallback
		: Math.min(max, Math.max(min, n));
};

/** Reads a framing as saved by the CMS framing field ("150 40 20"), or the older { zoom, x, y }. */
function toFraming(value: unknown, fallback: Partial<Framing> = {}): Framing {
	const parts = typeof value === 'string' ? value.trim().split(/\s+/) : [];
	const f = (
		parts.length === 3 ? { zoom: parts[0], x: parts[1], y: parts[2] } : value && typeof value === 'object' ? value : {}
	) as Raw;
	return {
		zoom: between(f.zoom, 100, 300, fallback.zoom ?? 100),
		x: between(f.x, 0, 100, fallback.x ?? 50),
		y: between(f.y, 0, 100, fallback.y ?? 50)
	};
}

/**
 * Inline style for a framed <img> (object-fit: cover, inside a box that clips). None for the
 * default framing, so untouched photos keep their stylesheet look.
 */
export function frameStyle({ zoom, x, y }: Framing): string | undefined {
	if (zoom === 100 && x === 50 && y === 50) return undefined;
	const point = `${x}% ${y}%`;
	return `object-position: ${point}; transform-origin: ${point};${zoom === 100 ? '' : ` scale: ${zoom / 100};`}`;
}

function load(files: Record<string, unknown>) {
	return Object.entries(files).map(([path, data]) => ({
		slug: path.split('/').pop()!.replace(/\.json$/, ''),
		data: (data ?? {}) as Raw
	}));
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

// ---------------------------------------------------------------------------
// Live preview. The CMS preview panel shows /admin/preview, which hands the unsaved entry to
// applyPreview(). Each collection and page/settings file below registers how to rebuild itself
// from one draft; the exported arrays and objects are updated in place, so the site's own pages
// and components show the draft when they are drawn again. Only ever called in that preview page.
// ---------------------------------------------------------------------------

type Previewer = (slug: string, data: Raw) => void;
const previewers = new Map<string, Previewer>();

/** Swap in a draft. `key` is the CMS collection name, or "collection/file" for page/settings files. */
export function applyPreview(key: string, slug: string, data: Raw): boolean {
	const apply = previewers.get(key);
	apply?.(slug, data);
	return !!apply;
}

/**
 * A folder collection (one JSON file per item) as a sorted list. Items failing `keep` (e.g. no
 * title yet) are left out, except the draft being previewed, so editors see it while they type.
 */
function itemList<T extends { slug: string }>(
	key: string,
	files: Record<string, unknown>,
	build: (slug: string, data: Raw) => T,
	keep: (item: T) => unknown,
	sort: (a: T, b: T) => number
): T[] {
	const sources = load(files);
	const items: T[] = [];
	const refresh = (draft?: { slug: string; data: Raw }) => {
		const all = draft ? [...sources.filter((s) => s.slug !== draft.slug), draft] : sources;
		const next = all
			.map(({ slug, data }) => build(slug, data))
			.filter((item) => item.slug === draft?.slug || keep(item))
			.sort(sort);
		items.splice(0, items.length, ...next);
	};
	refresh();
	previewers.set(key, (slug, data) => refresh({ slug, data }));
	return items;
}

const TRACKING_PARAMS = /^(utm_\w+|fbclid|gclid|igshid|si)$/;

/** A pasted web address missing its scheme ("www.youtube.com/@x", "x.com/name"). */
const BARE_DOMAIN = /^(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#:]|$)/i;

/**
 * Strips social-media tracking parameters (utm_*, fbclid, si…) that come with copied links,
 * and adds https:// to addresses pasted without it.
 */
export function cleanUrl(value: unknown): string {
	let raw = text(value);
	if (!raw) return '';
	if (BARE_DOMAIN.test(raw)) raw = `https://${raw}`;
	try {
		const u = new URL(raw);
		for (const key of [...u.searchParams.keys()]) {
			if (TRACKING_PARAMS.test(key)) u.searchParams.delete(key);
		}
		return u.toString();
	} catch {
		return '';
	}
}
/** A button link from the CMS: an on-site path ("/shop") or a cleaned http(s) URL; anything else is dropped. */
function linkUrl(value: unknown): string {
	const raw = text(value);
	if (/^\/(?!\/)/.test(raw)) return raw;
	const url = cleanUrl(raw);
	return /^https?:\/\//.test(url) ? url : '';
}

/** Artist file names picked in a "Label artists" field (one or several). */
const slugList = (v: unknown) =>
	(Array.isArray(v) ? v : typeof v === 'string' ? [v] : []).map(text).filter(Boolean);

const byDateDesc = (a: { date: string }, b: { date: string }) => b.date.localeCompare(a.date);

/** Accepts youtu.be, youtube.com/watch?v=, /shorts/, /embed/ and /live/ links, or a bare 11-character ID. */
export function youtubeId(url: string): string | null {
	const s = url.trim();
	if (/^[\w-]{11}$/.test(s)) return s;
	try {
		const u = new URL(s);
		if (u.hostname === 'youtu.be') return u.pathname.slice(1, 12) || null;
		const v = u.searchParams.get('v');
		if (v) return v.slice(0, 11);
		const m = u.pathname.match(/\/(?:shorts|embed|live)\/([\w-]{11})/);
		return m ? m[1] : null;
	} catch {
		return null;
	}
}

export const releases: Release[] = itemList<Release>(
	'releases',
	import.meta.glob('/src/content/releases/*.json', { eager: true, import: 'default' }),
	(slug, data) => {
		const rawLinks = (data.links ?? {}) as Raw;
		const links: Release['links'] = {};
		for (const { key } of platforms) {
			const url = cleanUrl(rawLinks[key]);
			if (url) links[key] = url;
		}
		return {
			slug,
			title: text(data.title),
			artists: text(data.artists),
			cover: text(data.cover),
			date: text(data.date),
			link: cleanUrl(data.link),
			links,
			artistSlugs: slugList(data.labelArtists)
		};
	},
	(r) => r.title && r.cover,
	byDateDesc
);

export const videos: Video[] = itemList<Video>(
	'videos',
	import.meta.glob('/src/content/videos/*.json', { eager: true, import: 'default' }),
	(slug, data) => {
		const youtube = text(data.youtube);
		return {
			slug,
			title: text(data.title),
			artists: text(data.artists),
			youtube,
			youtubeId: youtubeId(youtube),
			date: text(data.date),
			artistSlugs: slugList(data.labelArtists)
		};
	},
	(v) => v.title && v.youtubeId,
	byDateDesc
);

/** One news JSON file (or a CMS draft, for the live preview) as an article. */
export function toNewsItem(slug: string, data: Raw): NewsItem {
	return {
		slug,
		title: text(data.title),
		summary: text(data.summary),
		date: text(data.date),
		image: text(data.image) || '/images/logo.webp',
		imageFraming: toFraming(data.imageFraming),
		html: marked.parse(text(data.body), { async: false }),
		cta:
			text(data.ctaLabel) && linkUrl(data.ctaLink)
				? { label: text(data.ctaLabel), href: linkUrl(data.ctaLink) }
				: null
	};
}

export const news: NewsItem[] = itemList(
	'news',
	import.meta.glob('/src/content/news/*.json', { eager: true, import: 'default' }),
	toNewsItem,
	(n) => n.title && n.date,
	byDateDesc
);

const socialPlatforms = [
	{ key: 'instagram', label: 'Instagram' },
	{ key: 'facebook', label: 'Facebook' },
	{ key: 'youtube', label: 'YouTube' },
	{ key: 'tiktok', label: 'TikTok' },
	{ key: 'x', label: 'X' }
] as const satisfies readonly { key: IconName; label: string }[];

export type Artist = {
	slug: string;
	name: string;
	order: number;
	/** Tall photo for the Artists page profile. */
	portrait: string;
	portraitFraming: Framing;
	/** How the portrait sits in the wide card on the Artists page. */
	cardFraming: Framing;
	/** Wide photo for the home page slider (falls back to the portrait). */
	banner: string;
	bannerFraming: Framing;
	socials: { name: string; icon: IconName; href: string }[];
	/** Biography rendered from Markdown. Authored by trusted CMS editors only. */
	html: string;
};

/** Sorted by `order`; every artist appears on the Artists page and in the home slider. */
export const artists: Artist[] = itemList(
	'artists',
	import.meta.glob('/src/content/artists/*.json', { eager: true, import: 'default' }),
	(slug, data) => {
		const raw = (data.socials ?? {}) as Raw;
		const portrait = text(data.portrait);
		return {
			slug,
			name: text(data.name),
			order: Number(data.order) || 999,
			portrait,
			portraitFraming: toFraming(data.portraitFraming),
			// Wide cards show the top of a tall portrait (the face) unless framed otherwise.
			cardFraming: toFraming(data.cardFraming, { y: 25 }),
			banner: text(data.banner) || portrait,
			// An artist without a home page photo shows the portrait there, framed like the wide
			// card on the Artists page (which keeps the face in view).
			bannerFraming: text(data.banner) ? toFraming(data.bannerFraming) : toFraming(data.cardFraming, { y: 25 }),
			socials: socialPlatforms
				.map((p) => ({ name: p.label, icon: p.key as IconName, href: cleanUrl(raw[p.key]) }))
				.filter((s) => s.href),
			html: marked.parse(text(data.bio), { async: false })
		};
	},
	(a) => a.name && a.portrait,
	(a, b) => a.order - b.order || a.name.localeCompare(b.name)
);

export type TeamMember = { slug: string; name: string; role: string; photo: string; photoFraming: Framing; order: number };

/** Sorted by `order`; the first person is shown large on the About page. */
export const team: TeamMember[] = itemList(
	'team',
	import.meta.glob('/src/content/team/*.json', { eager: true, import: 'default' }),
	(slug, data) => ({
		slug,
		name: text(data.name),
		role: text(data.role),
		photo: text(data.photo) || '/images/logo.webp',
		photoFraming: toFraming(data.photoFraming),
		order: Number(data.order) || 999
	}),
	(m) => m.name,
	(a, b) => a.order - b.order || a.name.localeCompare(b.name)
);

export type MerchItem = {
	slug: string;
	name: string;
	price: string;
	image: string;
	imageFraming: Framing;
	description: string;
	/** Where "Buy now" goes (online store, WhatsApp, payment link or an on-site page); no button when empty. */
	buyLink: string;
	status: MerchStatus;
	order: number;
};

export type MerchStatus = 'available' | 'coming-soon' | 'sold-out';
const merchStatuses: readonly MerchStatus[] = ['available', 'coming-soon', 'sold-out'];

/** Sorted by `order`. While this is empty the Shop page shows the "coming soon" sign-up instead. */
export const merch: MerchItem[] = itemList(
	'merch',
	import.meta.glob('/src/content/merch/*.json', { eager: true, import: 'default' }),
	(slug, data) => ({
		slug,
		name: text(data.name),
		price: text(data.price),
		image: text(data.image),
		imageFraming: toFraming(data.imageFraming),
		description: text(data.description),
		buyLink: linkUrl(data.buyLink),
		status: merchStatuses.includes(text(data.status) as MerchStatus)
			? (text(data.status) as MerchStatus)
			: data.soldOut === true
				? 'sold-out'
				: 'available',
		order: Number(data.order) || 999
	}),
	(m) => m.name && m.image,
	(a, b) => a.order - b.order || a.name.localeCompare(b.name)
);

export function formatDate(iso: string) {
	const d = new Date(iso.slice(0, 10) + 'T00:00:00');
	if (Number.isNaN(d.getTime())) return '';
	return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

export type MusicPage = {
	title: string;
	subtitle: string;
	description: string;
	musicHeading: string;
	videosHeading: string;
	/** Header link back to the home page. */
	backLabel: string;
};

// ---------------------------------------------------------------------------
// Site settings and page copy. Everything visitors read is edited in the CMS
// ("Site settings" and "Pages"); these loaders only shape the JSON for the pages.
// ---------------------------------------------------------------------------

const settingFiles = import.meta.glob('/src/content/settings/*.json', { eager: true, import: 'default' });
const pageFiles = import.meta.glob('/src/content/pages/*.json', { eager: true, import: 'default' });

const isGroup = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * A page/settings file with its CMS sections ("Top of the page", "Advanced"…) lifted to the top
 * level, so fields are read by their own name whichever section they sit in. The `menu` object
 * stays nested because its keys (home, about…) are read as a set. Top-level keys win on a clash.
 */
function flatten(data: Raw): Raw {
	const flat: Raw = {};
	for (const [key, value] of Object.entries(data)) {
		if (key !== 'menu' && isGroup(value)) {
			for (const [k, v] of Object.entries(value)) if (!(k in data)) flat[k] = v;
		}
	}
	return { ...flat, ...data };
}

/**
 * One page/settings file, shaped by `build`. `key` is its CMS name ("pages/home"); a draft
 * previewed under that key is shaped the same way and copied into the returned object.
 */
function fileContent<T extends object>(
	key: string,
	files: Record<string, unknown>,
	path: string,
	build: (data: Raw) => T,
	afterPreview?: () => void
): T {
	const value = build(flatten((files[path] ?? {}) as Raw));
	previewers.set(key, (_slug, data) => {
		Object.assign(value, build(flatten(data)));
		afterPreview?.();
	});
	return value;
}

/** Every string field of a page/settings file, trimmed ("" when missing). */
function strings<K extends string>(data: Raw, keys: readonly K[]): Record<K, string> {
	return Object.fromEntries(keys.map((k) => [k, text(data[k])])) as Record<K, string>;
}

const list = (v: unknown) => (Array.isArray(v) ? v : []);

/** Multi-line CMS text (e.g. a two-line hero title) as separate lines. */
export const lines = (value: string) => value.split(/\r?\n/).filter((l) => l.trim());

export type SocialLink = { name: string; icon: IconName; href: string };

const page = <K extends string>(name: string, keys: readonly K[]) =>
	fileContent(`pages/${name}`, pageFiles, `/src/content/pages/${name}.json`, (data) => strings(data, keys));

/** Text for the combined Music + Videos page (/music), edited under "Pages" in the CMS. */
export const musicPage: MusicPage = fileContent(
	'pages/music',
	pageFiles,
	'/src/content/pages/music.json',
	(data) => ({
		title: text(data.title) || 'Music',
		subtitle: text(data.subtitle),
		description: text(data.description) || 'Releases and videos from the Slesh Music Worldwide catalogue.',
		musicHeading: text(data.musicHeading) || 'Music',
		videosHeading: text(data.videosHeading) || 'Videos',
		backLabel: text(data.backLabel)
	})
);

/** Main menu: fixed pages, labels from Site settings → General → Menu. */
export const nav: { label: string; href: string }[] = [];

export const site = fileContent(
	'settings/site',
	settingFiles,
	'/src/content/settings/site.json',
	(data) => ({
		...strings(data, ['name', 'logo', 'address', 'copyright', 'allPlatformsLabel', 'noVideosText'] as const),
		/** Search & sharing: the description search engines show for the home page, and the picture shown when a page is shared. */
		...strings(data, ['seoDescription', 'shareImage'] as const),
		/** Links to each platform's own stats (Site settings → General → Visitor statistics), in the Dashboard menu. */
		statsLinks: list(data.statsLinks)
			.map((l) => ({ label: text((l as Raw).label), href: cleanUrl((l as Raw).url) }))
			.filter((l) => l.label && l.href),
		/** Tag on the Shop link; edited with the menu labels (older files keep it at the top level). */
		shopBadge: text(((data.menu ?? {}) as Raw).shopBadge ?? data.shopBadge),
		menu: strings((data.menu ?? {}) as Raw, ['home', 'about', 'artists', 'news', 'contact', 'shop', 'title'] as const),
		phones: list(data.phones).map(text).filter(Boolean),
		socials: list(data.socials)
			.map((s) => {
				const key = text((s as Raw).platform);
				const platform = socialPlatforms.find((p) => p.key === key);
				const href = cleanUrl((s as Raw).url);
				return platform && href ? ({ name: platform.label as string, icon: platform.key as IconName, href } as SocialLink) : null;
			})
			.filter((s): s is SocialLink => s !== null)
	}),
	() => buildNav()
);

function buildNav() {
	nav.splice(
		0,
		nav.length,
		{ label: site.menu.home, href: '/' },
		{ label: site.menu.about, href: '/about' },
		{ label: site.menu.artists, href: '/artists' },
		{ label: site.menu.news, href: '/news' },
		{ label: site.menu.contact, href: '/contact' }
	);
}
buildNav();

/** Options in the Subject dropdown: the CMS subjects, then the free-text "other" option. */
export const subjectOptions: string[] = [];

export const contactForm = fileContent(
	'settings/contact-form',
	settingFiles,
	'/src/content/settings/contact-form.json',
	(data) => ({
		...strings(data, [
			'otherLabel',
			'emailFormTitle',
			'callCardTitle',
			'successTitle',
			'successMessage',
			'namePlaceholder',
			'emailPlaceholder',
			'subjectPlaceholder',
			'customSubjectPlaceholder',
			'messagePlaceholder',
			'sendLabel'
		] as const),
		subjects: list(data.subjects)
			.map((s) => ({ name: text((s as Raw).name), emailTitle: text((s as Raw).emailTitle) }))
			.filter((s) => s.name)
	}),
	() => buildSubjects()
);

function buildSubjects() {
	const next = [...contactForm.subjects.map((s) => s.name), contactForm.otherLabel].filter(Boolean);
	subjectOptions.splice(0, subjectOptions.length, ...next);
}
buildSubjects();

const emailKeys = [
	'autoReplySubject',
	'autoReplyHeading',
	'autoReplySubheading',
	'autoReplyText',
	'autoReplyButtonLabel',
	'autoReplyButtonLink',
	'signupSubject',
	'signupHeading',
	'signupText',
	'signupButtonLabel',
	'signupButtonLink'
] as const;
export type EmailCopy = Record<(typeof emailKeys)[number], string>;

/** Auto-reply and Shop sign-up e-mail text from a settings/emails file (or a CMS draft of it, for the preview). */
export const toEmailCopy = (data: Raw): EmailCopy => strings(flatten(data), emailKeys);

export const emailCopy: EmailCopy = fileContent(
	'settings/emails',
	settingFiles,
	'/src/content/settings/emails.json',
	(data) => strings(data, emailKeys)
);

export const homePage = page('home', [
	'metaTitle',
	'heroTitle',
	'heroText',
	'heroButtonLabel',
	'heroButtonLink',
	'artistsHeading',
	'musicHeading',
	'videosHeading',
	'aboutHeading',
	'aboutText',
	'aboutButtonLabel',
	'newsHeading',
	'viewAllLabel',
	'merchImage',
	'merchLink',
	'merchAlt',
	'contactHeading'
] as const);

export const aboutPage = page('about', [
	'title',
	'subtitle',
	'intro',
	'missionHeading',
	'mission',
	'visionHeading',
	'vision',
	'servicesHeading',
	'teamHeading',
	'servicePageTitle',
	'serviceBackLabel'
] as const);

export const releasesPage = page('releases', ['title', 'subtitle', 'description', 'backLabel'] as const);
export const videosPage = page('videos', ['title', 'subtitle', 'description', 'backLabel'] as const);
export const artistsPage = page('artists', [
	'title',
	'subtitle',
	'listHeading',
	'songsHeading',
	'videosHeading',
	'seeAlsoHeading',
	'backLabel'
] as const);

/** "{name}'s Songs" → "Big Slesh's Songs". */
export const forArtist = (template: string, artist: Artist) => template.replaceAll('{name}', artist.name);

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * An artist's releases or videos: those that pick the artist under "Label artists", plus any
 * without that field whose credit names the artist (e.g. "Big Slesh ft. Kiiwii"), so older
 * entries work without editing.
 */
export function byArtist<T extends { artists: string; artistSlugs: string[] }>(items: T[], artist: Artist): T[] {
	const named = new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(artist.name)}($|[^\\p{L}\\p{N}])`, 'iu');
	return items.filter((item) =>
		item.artistSlugs.length ? item.artistSlugs.includes(artist.slug) : named.test(item.artists)
	);
}
export const newsPage = page('news', ['title', 'subtitle', 'backLabel'] as const);
export const contactPage = page('contact', [
	'title',
	'subtitle',
	'emailOptionTitle',
	'emailOptionText',
	'callOptionTitle',
	'visitOptionTitle'
] as const);

const shopKeys = [
	'backgroundImage',
	'title',
	'tagline',
	'badge',
	'description',
	'notifyText',
	'notifyHeading',
	'emailPlaceholder',
	'buttonLabel',
	'successTitle',
	'successMessage',
	'storeTitle',
	'storeSubtitle',
	'buyLabel',
	'soldOutLabel',
	'comingSoonLabel',
	'whatsappNumber',
	'orderMessage'
] as const;

export const shopPage = fileContent('pages/shop', pageFiles, '/src/content/pages/shop.json', (data) => ({
	...strings(data, shopKeys),
	// The banner photo has always been shown a little above centre.
	backgroundFraming: toFraming(data.backgroundFraming, { y: 38 }),
	/** Show the big "coming soon" banner below the products (for teasing the next collection). */
	bannerWithProducts: data.bannerWithProducts === true
}));

/**
 * Where a product's Buy button goes: its own Buy link when set, otherwise a WhatsApp chat with the
 * Shop page's number and the order message filled in ({product} and {price} are replaced).
 * Empty when neither is set, so the button is hidden.
 */
export function buyHref(item: MerchItem): string {
	if (item.buyLink) return item.buyLink;
	const number = shopPage.whatsappNumber.replace(/\D/g, '');
	if (!number) return '';
	const message = (shopPage.orderMessage || "Hi, I'd like to order: {product} ({price})")
		.replaceAll('{product}', item.name)
		.replaceAll('{price}', item.price)
		.replace(/\s*\(\)/, '')
		.trim();
	return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

/** Error page text; edited under Site settings in the CMS, stored with the pages. */
export const errorPage = fileContent(
	'settings/errors',
	pageFiles,
	'/src/content/pages/errors.json',
	(data) =>
		strings(data, [
			'notFoundSubtitle',
			'notFoundText',
			'errorSubtitle',
			'errorText',
			'homeButtonLabel',
			'musicButtonLabel',
			'linksHeading'
		] as const)
);

export type Service = {
	slug: string;
	title: string;
	icon: IconName;
	description: string;
	buttonLabel: string;
	/** Preselected subject in the e-mail form; one of the contact-form subjects. */
	subject: string;
	image: string;
	imageFraming: Framing;
	order: number;
};

const serviceIcons = ['svc-brand', 'svc-shows', 'svc-licensing'] as const;

/** Sorted by `order`; shown on the About page and as /services/<slug>. */
export const services: Service[] = itemList(
	'services',
	import.meta.glob('/src/content/services/*.json', { eager: true, import: 'default' }),
	(slug, data) => {
		const icon = text(data.icon);
		return {
			slug,
			title: text(data.title),
			icon: (serviceIcons as readonly string[]).includes(icon) ? (icon as IconName) : 'svc-brand',
			description: text(data.description),
			buttonLabel: text(data.buttonLabel),
			subject: text(data.subject),
			image: text(data.image),
			// Older entries stored only a vertical "photo focus".
			imageFraming: toFraming(data.imageFraming, { y: between(data.imageFocus, 0, 100, 50) }),
			order: Number(data.order) || 999
		};
	},
	(s) => s.title,
	(a, b) => a.order - b.order || a.title.localeCompare(b.title)
);
