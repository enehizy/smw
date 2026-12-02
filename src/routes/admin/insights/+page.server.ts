import { redirect } from '@sveltejs/kit';
import { UMAMI_SHARE_URL } from '$app/env/private';
import { getMember } from '#lib/server/admin-session.ts';
import { months, statsConfigured, summary, today } from '#lib/server/stats.ts';
import type { PageServerLoad } from './$types';

export const prerender = false;

const RANGES = [7, 30, 90] as const;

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
	const saved = await months();

	const month = url.searchParams.get('month');
	if (month && /^\d{4}-\d{2}$/.test(month)) {
		const [y, m] = month.split('-').map(Number);
		const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
		const stats = await summary(`${month}-01`, last < end ? last : end);
		return { ready: true as const, months: saved, selected: month, stats, umami };
	}

	const days = RANGES.find((d) => String(d) === url.searchParams.get('days')) ?? 30;
	const stats = await summary(shift(end, -(days - 1)), end);
	return { ready: true as const, months: saved, selected: String(days), stats, umami };
};
