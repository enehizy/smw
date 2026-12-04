import type { Activity, FieldChange } from '#lib/server/admin-activity.ts';

// Shaping the activity log for the timeline: repeat saves merged into one line, plain-language
// places, Lagos dates, and a tint per person.

export type Line = Activity & {
	id: number;
	/** How many saves this line stands for (repeat saves of one item are merged). */
	saves: number;
	/** The commits of those saves. */
	commits: string[];
};

const MERGE_WINDOW = 30 * 60_000;

/**
 * Merges saves in a row by the same person on the same item within half an hour of each other,
 * newest first, into one line: the earliest "before" and the latest "after" of each field.
 * Deletions always stay on their own line.
 */
export function mergeRepeats(entries: Activity[]): Line[] {
	const out: Line[] = [];
	// Newest first, so each day is one group (saves can land slightly out of order).
	const sorted = entries.map((e, id) => ({ e, id })).sort((x, y) => Date.parse(y.e.at) - Date.parse(x.e.at));
	sorted.forEach(({ e, id }) => {
		const prev = out.at(-1);
		const sameThing = prev && prev.memberId === e.memberId && prev.item === e.item && prev.area === e.area;
		const close = prev && Date.parse(prev.at) - Date.parse(e.at) < MERGE_WINDOW;
		if (sameThing && close && prev.action !== 'deleted' && e.action !== 'deleted') {
			// `e` is older than `prev`: its "before" values win, `prev`'s "after" values stay.
			const fields = new Map<string, FieldChange>();
			for (const c of e.changes) fields.set(c.field, { ...c });
			for (const c of prev.changes) {
				const older = fields.get(c.field);
				fields.set(c.field, older ? { ...c, before: older.before, kind: older.kind === 'added' ? 'added' : c.kind } : c);
			}
			prev.changes = [...fields.values()].filter((c) => c.kind === 'reordered' || c.listAdded || c.before !== c.after || (!c.before && !c.after));
			prev.pictures = [...prev.pictures, ...e.pictures];
			if (e.action === 'added') prev.action = 'added';
			prev.snapshot ??= e.snapshot;
			prev.saves += 1;
			if (e.commit) prev.commits.push(e.commit);
			return;
		}
		out.push({ ...e, id, saves: 1, commits: e.commit ? [e.commit] : [], changes: [...e.changes] });
	});
	return out;
}

// Dates in Lagos time, so the server and the browser show the same.
const TZ = 'Africa/Lagos';
export const dayKey = (at: string | number) => new Date(at).toLocaleDateString('en-CA', { timeZone: TZ });
export function dayLabel(key: string) {
	if (key === dayKey(Date.now())) return 'Today';
	if (key === dayKey(Date.now() - 86400_000)) return 'Yesterday';
	return new Date(`${key}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
export const time = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
export const full = (iso: string) => new Date(iso).toLocaleString('en-GB', { timeZone: TZ, dateStyle: 'full', timeStyle: 'short' });
export function ago(iso: string) {
	const mins = (Date.now() - Date.parse(iso)) / 60_000;
	if (mins < 1) return 'just now';
	if (mins < 60) return `${Math.round(mins)} min ago`;
	if (mins < 60 * 24) return `${Math.round(mins / 60)}h ago`;
	const days = Math.round(mins / 60 / 24);
	return days === 1 ? 'yesterday' : `${days} days ago`;
}
/** The last `n` days as YYYY-MM-DD, oldest first, today last. */
export const lastDays = (n: number) => Array.from({ length: n }, (_, i) => dayKey(Date.now() - (n - 1 - i) * 86400_000));

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The biggest counts first. */
export function ranked(keys: string[]) {
	const counts = new Map<string, number>();
	for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
	return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

// Where an item shows on the website, in words.
const PAGES: Record<string, string> = {
	'/': 'Home page',
	'/about': 'About page',
	'/music': 'Music page',
	'/music/releases': 'Music page (all releases)',
	'/videos': 'Videos page',
	'/artists': 'Artists page',
	'/news': 'News & Updates page',
	'/contact': 'Contact page',
	'/shop': 'Shop page'
};
export function whereShown(e: Pick<Activity, 'area' | 'item' | 'site'>) {
	if (e.area === 'Site settings') {
		if (e.item === 'General') return 'Every page: header, footer and site details';
		if (e.item === 'Auto-reply e-mail') return 'The e-mail visitors get after using the contact form';
		if (e.item.startsWith('Error pages')) return 'The “page not found” screen';
	}
	if (!e.site) return '';
	if (PAGES[e.site]) return e.area === 'Team' ? `${PAGES[e.site]} (team section)` : PAGES[e.site];
	if (e.site.startsWith('/artists/')) return `${e.item}’s artist page, and the Artists page`;
	if (e.site.startsWith('/news/')) return 'Its own article page, and the News & Updates page';
	if (e.site.startsWith('/services/')) return 'Its own service page, and the About page';
	return e.site;
}

/** A soft colour per person, the same every time: background and readable text. */
export function tint(memberId: string) {
	let h = 0;
	for (const c of memberId) h = (h * 31 + c.charCodeAt(0)) % 360;
	return `background: hsl(${h} 70% 92%); color: hsl(${h} 60% 25%)`;
}
