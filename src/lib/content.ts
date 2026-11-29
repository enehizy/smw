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
};

export type Video = {
	slug: string;
	title: string;
	artists: string;
	youtube: string;
	youtubeId: string | null;
	date: string;
};

export type NewsItem = {
	slug: string;
	title: string;
	summary: string;
	date: string;
	image: string;
	/** Article body rendered from Markdown. Authored by trusted CMS editors only. */
	html: string;
	/** Optional button under the article (e.g. "Pre-Order"); shown only when both are set. */
	cta: { label: string; href: string } | null;
};

type Raw = Record<string, unknown>;

function load(files: Record<string, unknown>) {
	return Object.entries(files).map(([path, data]) => ({
		slug: path.split('/').pop()!.replace(/\.json$/, ''),
		data: (data ?? {}) as Raw
	}));
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

const TRACKING_PARAMS = /^(utm_\w+|fbclid|gclid|igshid|si)$/;

/** Strips social-media tracking parameters (utm_*, fbclid, si…) that come with copied links. */
export function cleanUrl(value: unknown): string {
	const raw = text(value);
	if (!raw) return '';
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

export const releases: Release[] = load(
	import.meta.glob('/src/content/releases/*.json', { eager: true, import: 'default' })
)
	.map(({ slug, data }) => {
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
			links
		};
	})
	.filter((r) => r.title && r.cover)
	.sort(byDateDesc);

export const videos: Video[] = load(
	import.meta.glob('/src/content/videos/*.json', { eager: true, import: 'default' })
)
	.map(({ slug, data }) => {
		const youtube = text(data.youtube);
		return {
			slug,
			title: text(data.title),
			artists: text(data.artists),
			youtube,
			youtubeId: youtubeId(youtube),
			date: text(data.date)
		};
	})
	.filter((v) => v.title && v.youtubeId)
	.sort(byDateDesc);

export const news: NewsItem[] = load(
	import.meta.glob('/src/content/news/*.json', { eager: true, import: 'default' })
)
	.map(({ slug, data }) => ({
		slug,
		title: text(data.title),
		summary: text(data.summary),
		date: text(data.date),
		image: text(data.image) || '/images/logo.webp',
		html: marked.parse(text(data.body), { async: false }),
		cta:
			text(data.ctaLabel) && linkUrl(data.ctaLink)
				? { label: text(data.ctaLabel), href: linkUrl(data.ctaLink) }
				: null
	}))
	.filter((n) => n.title && n.date)
	.sort(byDateDesc);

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
	/** Wide photo for the home page slider (falls back to the portrait). */
	banner: string;
	socials: { name: string; icon: IconName; href: string }[];
	/** Biography rendered from Markdown. Authored by trusted CMS editors only. */
	html: string;
};

/** Sorted by `order`; every artist appears on the Artists page and in the home slider. */
export const artists: Artist[] = load(
	import.meta.glob('/src/content/artists/*.json', { eager: true, import: 'default' })
)
	.map(({ slug, data }) => {
		const raw = (data.socials ?? {}) as Raw;
		const portrait = text(data.portrait);
		return {
			slug,
			name: text(data.name),
			order: Number(data.order) || 999,
			portrait,
			banner: text(data.banner) || portrait,
			socials: socialPlatforms
				.map((p) => ({ name: p.label, icon: p.key as IconName, href: cleanUrl(raw[p.key]) }))
				.filter((s) => s.href),
			html: marked.parse(text(data.bio), { async: false })
		};
	})
	.filter((a) => a.name && a.portrait)
	.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

export type TeamMember = { slug: string; name: string; role: string; photo: string; order: number };

/** Sorted by `order`; the first person is shown large on the About page. */
export const team: TeamMember[] = load(
	import.meta.glob('/src/content/team/*.json', { eager: true, import: 'default' })
)
	.map(({ slug, data }) => ({
		slug,
		name: text(data.name),
		role: text(data.role),
		photo: text(data.photo) || '/images/logo.webp',
		order: Number(data.order) || 999
	}))
	.filter((m) => m.name)
	.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

export type MerchItem = {
	slug: string;
	name: string;
	price: string;
	image: string;
	description: string;
	/** Where "Buy now" goes (online store, WhatsApp, payment link or an on-site page); no button when empty. */
	buyLink: string;
	status: MerchStatus;
	order: number;
};

export type MerchStatus = 'available' | 'coming-soon' | 'sold-out';
const merchStatuses: readonly MerchStatus[] = ['available', 'coming-soon', 'sold-out'];

/** Sorted by `order`. While this is empty the Shop page shows the "coming soon" sign-up instead. */
export const merch: MerchItem[] = load(
	import.meta.glob('/src/content/merch/*.json', { eager: true, import: 'default' })
)
	.map(({ slug, data }) => ({
		slug,
		name: text(data.name),
		price: text(data.price),
		image: text(data.image),
		description: text(data.description),
		buyLink: linkUrl(data.buyLink),
		status: merchStatuses.includes(text(data.status) as MerchStatus)
			? (text(data.status) as MerchStatus)
			: data.soldOut === true
				? 'sold-out'
				: 'available',
		order: Number(data.order) || 999
	}))
	.filter((m) => m.name && m.image)
	.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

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
};

/** Text for the combined Music + Videos page (/music), edited under "Pages" in the CMS. */
export const musicPage: MusicPage = (() => {
	const data = ((
		import.meta.glob('/src/content/pages/music.json', { eager: true, import: 'default' }) as Record<string, unknown>
	)['/src/content/pages/music.json'] ?? {}) as Raw;
	return {
		title: text(data.title) || 'Music',
		subtitle: text(data.subtitle),
		description: text(data.description) || 'Releases and videos from the Slesh Music Worldwide catalogue.',
		musicHeading: text(data.musicHeading) || 'Music',
		videosHeading: text(data.videosHeading) || 'Videos'
	};
})();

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
const raw = (files: Record<string, unknown>, dir: string, name: string): Raw => {
	const data = (files[`/src/content/${dir}/${name}.json`] ?? {}) as Raw;
	const flat: Raw = {};
	for (const [key, value] of Object.entries(data)) {
		if (key !== 'menu' && isGroup(value)) {
			for (const [k, v] of Object.entries(value)) if (!(k in data)) flat[k] = v;
		}
	}
	return { ...flat, ...data };
};

/** Every string field of a page/settings file, trimmed ("" when missing). */
function strings<K extends string>(data: Raw, keys: readonly K[]): Record<K, string> {
	return Object.fromEntries(keys.map((k) => [k, text(data[k])])) as Record<K, string>;
}

const list = (v: unknown) => (Array.isArray(v) ? v : []);

/** Multi-line CMS text (e.g. a two-line hero title) as separate lines. */
export const lines = (value: string) => value.split(/\r?\n/).filter((l) => l.trim());

export type SocialLink = { name: string; icon: IconName; href: string };

const siteRaw = raw(settingFiles, 'settings', 'site');
export const site = {
	...strings(siteRaw, ['name', 'logo', 'address', 'copyright', 'allPlatformsLabel', 'noVideosText'] as const),
	/** Tag on the Shop link; edited with the menu labels (older files keep it at the top level). */
	shopBadge: text(((siteRaw.menu ?? {}) as Raw).shopBadge ?? siteRaw.shopBadge),
	menu: strings((siteRaw.menu ?? {}) as Raw, ['home', 'about', 'artists', 'news', 'contact', 'shop', 'title'] as const),
	phones: list(siteRaw.phones).map(text).filter(Boolean),
	socials: list(siteRaw.socials)
		.map((s) => {
			const key = text((s as Raw).platform);
			const platform = socialPlatforms.find((p) => p.key === key);
			const href = cleanUrl((s as Raw).url);
			return platform && href ? ({ name: platform.label as string, icon: platform.key as IconName, href } as SocialLink) : null;
		})
		.filter((s): s is SocialLink => s !== null)
};

/** Main menu: fixed pages, labels from Site settings → General → Menu. */
export const nav = [
	{ label: site.menu.home, href: '/' },
	{ label: site.menu.about, href: '/about' },
	{ label: site.menu.artists, href: '/artists' },
	{ label: site.menu.news, href: '/news' },
	{ label: site.menu.contact, href: '/contact' }
];

const formRaw = raw(settingFiles, 'settings', 'contact-form');
export const contactForm = {
	...strings(formRaw, [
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
	subjects: list(formRaw.subjects)
		.map((s) => ({ name: text((s as Raw).name), emailTitle: text((s as Raw).emailTitle) }))
		.filter((s) => s.name)
};
/** Options in the Subject dropdown: the CMS subjects, then the free-text "other" option. */
export const subjectOptions = [...contactForm.subjects.map((s) => s.name), contactForm.otherLabel].filter(Boolean);

export const emailCopy = strings(raw(settingFiles, 'settings', 'emails'), [
	'autoReplySubject',
	'autoReplyHeading',
	'autoReplySubheading',
	'autoReplyText',
	'autoReplyButtonLabel',
	'autoReplyButtonLink'
] as const);

const page = <K extends string>(name: string, keys: readonly K[]) => strings(raw(pageFiles, 'pages', name), keys);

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
	'servicePageTitle'
] as const);

export const releasesPage = page('releases', ['title', 'subtitle', 'description'] as const);
export const videosPage = page('videos', ['title', 'subtitle', 'description'] as const);
export const artistsPage = page('artists', ['title', 'subtitle', 'musicHeading', 'videosHeading'] as const);
export const newsPage = page('news', ['title', 'subtitle', 'backLabel'] as const);
export const contactPage = page('contact', [
	'title',
	'subtitle',
	'emailOptionTitle',
	'emailOptionText',
	'callOptionTitle',
	'visitOptionTitle'
] as const);
export const shopPage = page('shop', [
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
] as const);

/** Show the big "coming soon" banner below the products (for teasing the next collection). */
export const shopBannerWithProducts = raw(pageFiles, 'pages', 'shop').bannerWithProducts === true;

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
export const errorPage = page('errors', [
	'notFoundSubtitle',
	'notFoundText',
	'errorSubtitle',
	'errorText',
	'homeButtonLabel',
	'musicButtonLabel',
	'linksHeading'
] as const);

export type Service = {
	slug: string;
	title: string;
	icon: IconName;
	description: string;
	buttonLabel: string;
	/** Preselected subject in the e-mail form; one of the contact-form subjects. */
	subject: string;
	image: string;
	/** Vertical focus of the cropped photo, 0 (top) – 100 (bottom). */
	imageFocus: number;
	order: number;
};

const serviceIcons = ['svc-brand', 'svc-shows', 'svc-licensing'] as const;

/** Sorted by `order`; shown on the About page and as /services/<slug>. */
export const services: Service[] = load(
	import.meta.glob('/src/content/services/*.json', { eager: true, import: 'default' })
)
	.map(({ slug, data }) => {
		const icon = text(data.icon);
		const focus = Number(data.imageFocus);
		return {
			slug,
			title: text(data.title),
			icon: (serviceIcons as readonly string[]).includes(icon) ? (icon as IconName) : 'svc-brand',
			description: text(data.description),
			buttonLabel: text(data.buttonLabel),
			subject: text(data.subject),
			image: text(data.image),
			imageFocus: Number.isFinite(focus) ? Math.min(100, Math.max(0, focus)) : 50,
			order: Number(data.order) || 999
		};
	})
	.filter((s) => s.title)
	.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
