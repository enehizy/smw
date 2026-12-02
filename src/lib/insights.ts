// Statistics shapes shared by the server (src/lib/server/stats.ts) and the admin Insights page,
// which adds up the days it has loaded itself, so switching 7 / 30 / 90 days needs no reload.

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

export type Row = { label: string; count: number };

/** One day's counters as stored (field → count; see stats.ts for the field names). */
export type Day = { date: string; visitors: number; fields: Record<string, number> };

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

const sorted = (m: Map<string, number> | undefined, n = 10): Row[] =>
	[...(m ?? [])]
		.map(([label, count]) => ({ label, count }))
		.sort((a, b) => b.count - a.count)
		.slice(0, n);

export function summarize(days: Day[]): Summary {
	const groups = new Map<string, Map<string, number>>();
	const add = (group: string, label: string, n: number) => {
		const g = groups.get(group) ?? new Map<string, number>();
		g.set(label, (g.get(label) ?? 0) + n);
		groups.set(group, g);
	};

	for (const day of days) {
		for (const [field, n] of Object.entries(day.fields)) {
			if (field === 'pv') continue;
			if (field.startsWith('p:')) {
				const [, event, prop, ...value] = field.split(':');
				add(`${event}:${prop}`, value.join(':'), n);
			} else {
				const at = field.indexOf(':');
				add(field.slice(0, at), field.slice(at + 1), n);
			}
		}
	}

	const details: Record<string, Row[]> = {};
	for (const [event, props] of Object.entries(EVENTS)) {
		for (const prop of props) details[`${event}:${prop}`] = sorted(groups.get(`${event}:${prop}`));
	}

	const perDay = days.map((d) => ({ date: d.date, visitors: d.visitors, pageviews: d.fields.pv ?? 0 }));
	return {
		start: days[0]?.date ?? '',
		end: days.at(-1)?.date ?? '',
		visitors: perDay.reduce((s, d) => s + d.visitors, 0),
		pageviews: perDay.reduce((s, d) => s + d.pageviews, 0),
		days: perDay,
		pages: sorted(groups.get('page')),
		referrers: sorted(groups.get('ref')),
		countries: sorted(groups.get('country')),
		devices: sorted(groups.get('device'), 3),
		events: sorted(groups.get('e'), 20),
		details
	};
}
