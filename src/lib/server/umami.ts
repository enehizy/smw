import { UMAMI_API_KEY, UMAMI_API_URL } from '$app/env/private';
import { site } from '#lib/content.ts';
import { redis, redisConfigured } from './redis.ts';

// Visitor statistics from Umami (https://umami.is) for the admin Insights page.
// The tracking script on the site sends page views and events (listen clicks, video plays…) to
// Umami; this file reads them back over Umami's API. Umami Cloud's free plan deletes data after
// 6 months, so each finished month is summarised and kept in Redis (see `archiveMonths`).

const API = (UMAMI_API_URL || 'https://api.umami.is/v1').replace(/\/$/, '');

export const umamiConfigured = () => !!UMAMI_API_KEY && !!site.umamiWebsiteId;

type Row = { label: string; count: number };

export type Summary = {
	/** e.g. "2026-11" for an archived month, or "last-30-days". */
	period: string;
	start: string;
	end: string;
	visitors: number;
	visits: number;
	pageviews: number;
	/** Average visit length in seconds. */
	avgVisitSeconds: number;
	days: { date: string; visitors: number; pageviews: number }[];
	pages: Row[];
	referrers: Row[];
	countries: Row[];
	devices: Row[];
	events: Row[];
	/** Listen clicks by release, by platform, video plays by video, enquiries by subject… */
	releases: Row[];
	platforms: Row[];
	videos: Row[];
	merch: Row[];
	enquiries: Row[];
	socials: Row[];
	savedAt: string;
};

async function get<T>(path: string, params: Record<string, string | number>): Promise<T> {
	const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
	const res = await fetch(`${API}/websites/${site.umamiWebsiteId}${path}?${qs}`, {
		headers: { 'x-umami-api-key': UMAMI_API_KEY ?? '', Accept: 'application/json' }
	});
	if (!res.ok) throw new Error(`Umami ${path} failed: ${res.status}`);
	return (await res.json()) as T;
}

/** Umami has returned stats both as plain numbers and as { value, prev }. */
const num = (v: unknown) => Number((v && typeof v === 'object' ? (v as { value: unknown }).value : v) ?? 0) || 0;

const rows = (data: unknown): Row[] =>
	(Array.isArray(data) ? data : [])
		.map((r) => ({ label: String(r.x ?? r.value ?? '') || '(none)', count: Number(r.y ?? r.total ?? 0) || 0 }))
		.filter((r) => r.count > 0)
		.sort((a, b) => b.count - a.count);

const top = (list: Row[], n = 10) => list.slice(0, n);

/** Swallows a failing part so one missing report doesn't blank the whole page. */
const safe = async <T>(p: Promise<T>, fallback: T) => {
	try {
		return await p;
	} catch (err) {
		console.error((err as Error).message);
		return fallback;
	}
};

async function metric(type: string, range: Record<string, number>, fallbackType?: string) {
	try {
		return rows(await get('/metrics', { ...range, type, limit: 50 }));
	} catch (err) {
		// Newer Umami calls page paths "path", older versions "url".
		if (fallbackType) return rows(await safe(get('/metrics', { ...range, type: fallbackType, limit: 50 }), []));
		console.error((err as Error).message);
		return [];
	}
}

/** Totals of one event property, e.g. which releases got "Listen" clicks. */
const property = (range: Record<string, number>, event: string, propertyName: string) =>
	safe(get('/event-data/values', { ...range, event, propertyName }).then(rows), [] as Row[]);

export const TIMEZONE = 'Africa/Lagos';

/** Everything the Insights page shows, for one date range. */
export async function summary(period: string, start: Date, end: Date): Promise<Summary> {
	const range = { startAt: start.getTime(), endAt: end.getTime() };
	const [stats, series, pages, referrers, countries, devices, events] = await Promise.all([
		safe(get<Record<string, unknown>>('/stats', range), {}),
		safe(
			get<{ pageviews?: { x: string; y: number }[]; sessions?: { x: string; y: number }[] }>('/pageviews', {
				...range,
				unit: 'day',
				timezone: TIMEZONE
			}),
			{}
		),
		metric('path', range, 'url'),
		metric('referrer', range),
		metric('country', range),
		metric('device', range),
		metric('event', range)
	]);
	const [releases, platforms, videos, merch, enquiries, socials] = await Promise.all([
		property(range, 'Listen', 'release'),
		property(range, 'Listen', 'platform'),
		property(range, 'Video play', 'video'),
		property(range, 'Merch click', 'item'),
		property(range, 'Enquiry', 'subject'),
		property(range, 'Social click', 'platform')
	]);

	const day = (x: string) => x.slice(0, 10);
	const byDay = new Map<string, { visitors: number; pageviews: number }>();
	for (const d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
		byDay.set(d.toISOString().slice(0, 10), { visitors: 0, pageviews: 0 });
	}
	for (const p of series.pageviews ?? []) {
		const e = byDay.get(day(p.x));
		if (e) e.pageviews = p.y;
	}
	for (const s of series.sessions ?? []) {
		const e = byDay.get(day(s.x));
		if (e) e.visitors = s.y;
	}

	const visits = num(stats.visits);
	return {
		period,
		start: start.toISOString(),
		end: end.toISOString(),
		visitors: num(stats.visitors),
		visits,
		pageviews: num(stats.pageviews),
		avgVisitSeconds: visits ? Math.round(num(stats.totaltime) / visits) : 0,
		days: [...byDay].map(([date, v]) => ({ date, ...v })),
		pages: top(pages),
		referrers: top(referrers),
		countries: top(countries),
		devices: top(devices, 5),
		events: top(events),
		releases: top(releases),
		platforms: top(platforms),
		videos: top(videos),
		merch: top(merch),
		enquiries: top(enquiries),
		socials: top(socials),
		savedAt: new Date().toISOString()
	};
}

// ---------------------------------------------------------------------------
// Monthly archive. Each finished month is fetched once and kept in Redis for good, so the
// history outlives Umami's 6-month limit. It runs whenever someone opens Insights (no scheduler
// needed, so it works on any host), one month per visit. Open Insights now and then to keep it complete.
// ---------------------------------------------------------------------------

const KEY = 'smw:analytics:month:';

const monthKey = (d: Date) => d.toISOString().slice(0, 7);

/** UTC start/end of a calendar month. */
function monthRange(key: string) {
	const [y, m] = key.split('-').map(Number);
	return { start: new Date(Date.UTC(y, m - 1, 1)), end: new Date(Date.UTC(y, m, 1) - 1) };
}

const EMPTY = 'smw:analytics:empty:';

/** Months already saved, newest first. */
export async function archivedMonths(): Promise<string[]> {
	if (!redisConfigured()) return [];
	const keys = await safe(redis<string[]>(['KEYS', `${KEY}*`]), []);
	return keys.map((k) => k.slice(KEY.length)).sort().reverse();
}

export async function archivedMonth(key: string): Promise<Summary | null> {
	if (!redisConfigured() || !/^\d{4}-\d{2}$/.test(key)) return null;
	const raw = await safe(redis<string | null>(['GET', KEY + key]), null);
	return raw ? (JSON.parse(raw) as Summary) : null;
}

/**
 * Saves one finished month that isn't saved yet, oldest first (the one closest to Umami's 6-month
 * limit). One per page load keeps within the API key's limit of 50 requests every 15 seconds
 * (a month takes 14). Months with no visits (before launch) are only marked as checked.
 */
export async function archiveMonths(): Promise<string | null> {
	if (!redisConfigured() || !umamiConfigured()) return null;
	const done = new Set([
		...(await archivedMonths()),
		...(await safe(redis<string[]>(['KEYS', `${EMPTY}*`]), [])).map((k) => k.slice(EMPTY.length))
	]);
	const now = new Date();
	for (let i = 6; i >= 1; i--) {
		const key = monthKey(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)));
		if (done.has(key)) continue;
		const { start, end } = monthRange(key);
		// Check Umami answers first, so an outage or a wrong key never marks a month as empty.
		const ok = await get('/stats', { startAt: start.getTime(), endAt: end.getTime() }).then(() => true, () => false);
		if (!ok) return null;
		const s = await safe(summary(key, start, end), null);
		if (!s) return null;
		if (!s.pageviews && !s.events.length) await safe(redis(['SET', EMPTY + key, '1']), null);
		else await safe(redis(['SET', KEY + key, JSON.stringify(s)]), null);
		return key;
	}
	return null;
}
