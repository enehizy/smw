import { createHmac } from 'node:crypto';
import { ADMIN_SETUP_CODE } from '$app/env/private';
import { redisConfigured, redisPipeline } from './redis.ts';
import { EVENTS, type Day } from '#lib/insights.ts';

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
//   x:<event>:<a>|<b>       both details together, e.g. x:Listen:Anaconda|Spotify (which platform
//                           each release's listeners chose)
// and a HyperLogLog, smw:stats:<day>:uv, estimating unique visitors. Visitors are recognised
// within one day only, by a hash of their IP address and browser mixed with a secret that
// changes daily; the address itself is never stored.

export const TIMEZONE = 'Africa/Lagos';
const PREFIX = 'smw:stats:';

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
	const values = props.map((prop) => clean(data[prop]).replace(/\|/g, '/'));
	props.forEach((prop, i) => {
		if (values[i]) commands.push(['HINCRBY', key, `p:${name}:${prop}:${values[i]}`, 1]);
	});
	if (values.length === 2 && values[0] && values[1]) commands.push(['HINCRBY', key, `x:${name}:${values.join('|')}`, 1]);
	await redisPipeline(commands);
}

// ---------------------------------------------------------------------------
// Reading, for the admin Insights page.
// ---------------------------------------------------------------------------

/** Every date from start to end (YYYY-MM-DD, inclusive). */
export function datesBetween(start: string, end: string) {
	const out: string[] = [];
	for (let d = new Date(`${start}T12:00:00Z`); d.toISOString().slice(0, 10) <= end; d.setUTCDate(d.getUTCDate() + 1)) {
		out.push(d.toISOString().slice(0, 10));
	}
	return out;
}

/** Each day's counters from start to end, in one request. */
export async function readDays(start: string, end: string): Promise<Day[]> {
	const dates = datesBetween(start, end);
	const results = await redisPipeline<string[] | number>(
		dates.flatMap((d) => [
			['HGETALL', PREFIX + d],
			['PFCOUNT', `${PREFIX + d}:uv`]
		])
	);
	return dates.map((date, i) => {
		// Upstash returns a hash as a flat list: field, value, field, value…
		const flat = (results[i * 2] as string[] | null) ?? [];
		const fields: Record<string, number> = {};
		for (let j = 0; j < flat.length; j += 2) fields[flat[j]] = Number(flat[j + 1]) || 0;
		return { date, visitors: Number(results[i * 2 + 1]) || 0, fields };
	});
}

/** Months that have any statistics, newest first (YYYY-MM). */
export async function months(): Promise<string[]> {
	const [keys] = await redisPipeline<string[]>([['KEYS', `${PREFIX}????-??-??`]]);
	return [...new Set((keys ?? []).map((k) => k.slice(PREFIX.length, PREFIX.length + 7)))].sort().reverse();
}
