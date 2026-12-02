import { datesBetween, months, readDays, statsConfigured, today } from '#lib/server/stats.ts';
import { demoDays } from '#lib/server/stats-demo.ts';
import type { PageServerLoad } from './$types';

export const prerender = false;

function shift(date: string, days: number) {
	const d = new Date(`${date}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() + days);
	return d.toISOString().slice(0, 10);
}

// Sign-in is checked by the dashboard layout; ?demo (local only) shows made-up numbers.
export const load: PageServerLoad = async ({ parent, url }) => {
	const { demo } = await parent();
	if (!demo && !statsConfigured()) return { ready: false as const };

	const end = today();

	// A month is loaded with the month before it; otherwise the last 180 days. The page narrows
	// them to 7 / 30 / 90 days itself (instant switching) and compares each with the period before.
	const month = url.searchParams.get('month');
	const isMonth = !!month && /^\d{4}-\d{2}$/.test(month);
	let start = shift(end, -179);
	let last = end;
	if (isMonth) {
		const [y, m] = month.split('-').map(Number);
		start = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
		const monthEnd = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
		last = monthEnd < end ? monthEnd : end;
	}
	if (demo) {
		const all = demoDays(datesBetween(shift(end, -364), end));
		const days = all.filter((d) => d.date >= start && d.date <= last);
		const saved = [...new Set(all.map((d) => d.date.slice(0, 7)))].reverse();
		return { ready: true as const, months: saved, month: isMonth ? month : null, days, demo };
	}
	const [saved, days] = await Promise.all([months(), readDays(start, last)]);
	return { ready: true as const, months: saved, month: isMonth ? month : null, days, demo };
};
