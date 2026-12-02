import { createHmac } from 'node:crypto';
import { ADMIN_SETUP_CODE } from '$app/env/private';
import { redisConfigured, redisPipeline } from './redis.ts';

// The site's own visitor statistics, kept in Upstash Redis for good (no third party, no cookies).
//
// Per day (Lagos time) there is one hash of counters, smw:stats:<YYYY-MM-DD>, with fields
//   pv                      page views
//   page:<path>             page views per page
//   ref:<site>              visits that arrived from another site (or a ?utm_source=)
//   country:<code>          page views per country (from the host's geo header)
//   device:<kind>           page views per Mobile / Tablet / Desktop
//   e:<event>               clicks or forms, e.g. e:Listen
//   p:<event>:<prop>:<val>  their details, e.g. p:Listen:release:Anaconda
// and a HyperLogLog, smw:stats:<day>:uv, estimating unique visitors. Visitors are recognised
// within one day only, by a hash of their IP address and browser mixed with a secret that
// changes daily; the address itself is never stored.

export const TIMEZONE = 'Africa/Lagos';
const PREFIX = 'smw:stats:';

/** Events and the details recorded for each. Anything else is ignored. */
export const EVENTS: Record<string, string[]> = {
	Listen: ['release', 'platform'],
	'Video play': ['video'],
	'Merch click': ['item'],
	'Social click': ['platform'],
	'Call click': [],
	Enquiry: ['subject'],
	'Launch sign-up': []
};

export const statsConfigured = redisConfigured;

/** Today's date in Lagos as YYYY-MM-DD. */
export const today = (d = new Date()) =>
	new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

const clean = (v: unknown, max = 100) =>
	String(v ?? '')
		.replace(/[\u0000-\u001f]/g, '')
		.trim()
		.slice(0, max);

// Link previews (WhatsApp, Facebook…) don't run scripts, so they never get here; this catches
// the crawlers that do.
const BOT = /bot\b|crawl|spider|slurp|headless|lighthouse|pingdom|python|curl|wget/i;
export const isBot = (ua: string) => !ua || BOT.test(ua);

export function deviceOf(ua: string) {
	if (/iPad|Tablet|Android(?!.*Mobile)/i.test(ua)) return 'Tablet';
	if (/Mobi|iPhone|Android/i.test(ua)) return 'Mobile';
	return 'Desktop';
}

/** Well-known link wrappers shown under the site people know. */
const SITE_NAMES: [RegExp, string][] = [
	[/(^|\.)instagram\.com$/, 'Instagram'],
	[/(^|\.)facebook\.com$|^fb\.me$/, 'Facebook'],
	[/^t\.co$|(^|\.)x\.com$|(^|\.)twitter\.com$/, 'X (Twitter)'],
	[/(^|\.)tiktok\.com$/, 'TikTok'],
	[/(^|\.)youtube\.com$|^youtu\.be$/, 'YouTube'],
	[/(^|\.)whatsapp\.com$|^wa\.me$/, 'WhatsApp'],
	[/(^|\.)linkedin\.com$|^lnkd\.in$/, 'LinkedIn'],
	[/(^|\.)google\.[a-z.]+$/, 'Google'],
	[/(^|\.)bing\.com$/, 'Bing'],
	[/(^|\.)snapchat\.com$/, 'Snapchat'],
	[/(^|\.)spotify\.com$/, 'Spotify'],
	[/^vyd\.co$/, 'vyd.co']
];

/** Where a visit came from: ?utm_source=… if present, else the other site's name. */
export function sourceOf(referrer: string, utmSource: string, ownHost: string) {
	if (utmSource) return clean(utmSource, 40).toLowerCase();
	try {
		const host = new URL(referrer).hostname.replace(/^(www|m|l|lm|mobile)\./, '');
		if (!host || host === ownHost.replace(/^www\./, '')) return '';
		return SITE_NAMES.find(([re]) => re.test(host))?.[1] ?? host;
	} catch {
		return '';
	}
}

function visitorId(ip: string, ua: string, day: string) {
	return createHmac('sha256', `smw-stats\0${ADMIN_SETUP_CODE ?? ''}\0${day}`).update(`${ip}\0${ua}`).digest('base64url').slice(0, 22);
}

export type View = { path: string; source: string; country: string; device: string; ip: string; ua: string };

export async function recordView(v: View) {
	const day = today();
	const key = PREFIX + day;
	const commands: (string | number)[][] = [
		['HINCRBY', key, 'pv', 1],
		['HINCRBY', key, `page:${clean(v.path, 120)}`, 1],
		['HINCRBY', key, `device:${v.device}`, 1],
		['PFADD', `${key}:uv`, visitorId(v.ip, v.ua, day)]
	];
	if (v.source) commands.push(['HINCRBY', key, `ref:${v.source}`, 1]);
	if (/^[A-Z]{2}$/.test(v.country)) commands.push(['HINCRBY', key, `country:${v.country}`, 1]);
	await redisPipeline(commands);
}

export async function recordEvent(name: string, data: Record<string, unknown>) {
	const props = EVENTS[name];
	if (!props) return;
	const key = PREFIX + today();
	const commands: (string | number)[][] = [['HINCRBY', key, `e:${name}`, 1]];
	for (const prop of props) {
		const value = clean(data[prop]);
		if (value) commands.push(['HINCRBY', key, `p:${name}:${prop}:${value}`, 1]);
	}
	await redisPipeline(commands);
}

// ---------------------------------------------------------------------------
// Reading, for the admin Insights page.
// ---------------------------------------------------------------------------

export type Row = { label: string; count: number };

export type Summary = {
	start: string;
	end: string;
	visitors: number;
	pageviews: number;
	days: { date: string; visitors: number; pageviews: number }[];
	pages: Row[];
	referrers: Row[];
	countries: Row[];
	devices: Row[];
	events: Row[];
	/** Event details, keyed "Listen:release", "Enquiry:subject"… */
	details: Record<string, Row[]>;
};

/** Every date from start to end (YYYY-MM-DD, inclusive). */
export function datesBetween(start: string, end: string) {
	const out: string[] = [];
	for (let d = new Date(`${start}T12:00:00Z`); d.toISOString().slice(0, 10) <= end; d.setUTCDate(d.getUTCDate() + 1)) {
		out.push(d.toISOString().slice(0, 10));
	}
	return out;
}

const sorted = (m: Map<string, number>, n = 10): Row[] =>
	[...m]
		.map(([label, count]) => ({ label, count }))
		.sort((a, b) => b.count - a.count)
		.slice(0, n);

export async function summary(start: string, end: string): Promise<Summary> {
	const dates = datesBetween(start, end);
	const results = await redisPipeline<string[] | number>(
		dates.flatMap((d) => [
			['HGETALL', PREFIX + d],
			['PFCOUNT', `${PREFIX + d}:uv`]
		])
	);

	const groups = new Map<string, Map<string, number>>();
	const add = (group: string, label: string, n: number) => {
		const g = groups.get(group) ?? new Map<string, number>();
		g.set(label, (g.get(label) ?? 0) + n);
		groups.set(group, g);
	};

	const days = dates.map((date, i) => {
		// Upstash returns a hash as a flat list: field, value, field, value…
		const flat = (results[i * 2] as string[] | null) ?? [];
		let pageviews = 0;
		for (let j = 0; j < flat.length; j += 2) {
			const field = flat[j];
			const n = Number(flat[j + 1]) || 0;
			if (field === 'pv') pageviews = n;
			else if (field.startsWith('p:')) {
				const [, event, prop, ...value] = field.split(':');
				add(`${event}:${prop}`, value.join(':'), n);
			} else {
				const at = field.indexOf(':');
				add(field.slice(0, at), field.slice(at + 1), n);
			}
		}
		return { date, visitors: Number(results[i * 2 + 1]) || 0, pageviews };
	});

	const details: Record<string, Row[]> = {};
	for (const [event, props] of Object.entries(EVENTS)) {
		for (const prop of props) details[`${event}:${prop}`] = sorted(groups.get(`${event}:${prop}`) ?? new Map());
	}

	return {
		start,
		end,
		visitors: days.reduce((s, d) => s + d.visitors, 0),
		pageviews: days.reduce((s, d) => s + d.pageviews, 0),
		days,
		pages: sorted(groups.get('page') ?? new Map()),
		referrers: sorted(groups.get('ref') ?? new Map()),
		countries: sorted(groups.get('country') ?? new Map()),
		devices: sorted(groups.get('device') ?? new Map(), 3),
		events: sorted(groups.get('e') ?? new Map(), 20),
		details
	};
}

/** Months that have any statistics, newest first (YYYY-MM). */
export async function months(): Promise<string[]> {
	const [keys] = await redisPipeline<string[]>([['KEYS', `${PREFIX}????-??-??`]]);
	return [...new Set((keys ?? []).map((k) => k.slice(PREFIX.length, PREFIX.length + 7)))].sort().reverse();
}
