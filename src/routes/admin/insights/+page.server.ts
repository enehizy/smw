import { redirect } from '@sveltejs/kit';
import { UMAMI_SHARE_URL } from '$app/env/private';
import { getMember } from '#lib/server/admin-session.ts';
import { months, readDays, statsConfigured, today } from '#lib/server/stats.ts';
import type { PageServerLoad } from './$types';

export const prerender = false;

/** Umami's shared dashboard, linked for comparison while Umami still runs alongside. */
function shareUrl(value: string | undefined) {
	try {
		const u = new URL(value ?? '');
		return u.protocol === 'https:' && u.pathname.includes('/share/') ? u.href : null;
	} catch {
		return null;
	}
}

function shift(date: string, days: number) {
	const d = new Date(`${date}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() + days);
	return d.toISOString().slice(0, 10);
}

export const load: PageServerLoad = async ({ cookies, url }) => {
	if (!(await getMember(cookies))) redirect(303, '/admin/login');
	if (!statsConfigured()) return { ready: false as const };

	const end = today();
	const umami = shareUrl(UMAMI_SHARE_URL);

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
	const [saved, days] = await Promise.all([months(), readDays(start, last)]);
	return { ready: true as const, months: saved, month: isMonth ? month : null, days, umami };
};
