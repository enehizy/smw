import { redirect } from '@sveltejs/kit';
import { getMember } from '#lib/server/admin-session.ts';
import { redisConfigured } from '#lib/server/redis.ts';
import { archiveMonths, archivedMonth, archivedMonths, summary, umamiConfigured } from '#lib/server/umami.ts';
import { site } from '#lib/content.ts';
import { UMAMI_API_KEY } from '$app/env/private';
import type { PageServerLoad } from './$types';

export const prerender = false;

const RANGES = [7, 30, 90] as const;

export const load: PageServerLoad = async ({ cookies, url }) => {
	if (!(await getMember(cookies))) redirect(303, '/admin/login');

	const setup = { websiteId: !!site.umamiWebsiteId, apiKey: !!UMAMI_API_KEY, archive: redisConfigured() };
	if (!umamiConfigured()) return { setup, ready: false as const };

	// Save any finished months Umami still has, before its 6-month limit removes them.
	await archiveMonths();
	const months = await archivedMonths();

	const month = url.searchParams.get('month');
	if (month) {
		const saved = await archivedMonth(month);
		if (saved) return { setup, ready: true as const, months, selected: month, stats: saved };
	}

	const days = RANGES.find((d) => String(d) === url.searchParams.get('days')) ?? 30;
	const end = new Date();
	const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate() - (days - 1)));
	const stats = await summary(`last-${days}-days`, start, end);
	return { setup, ready: true as const, months, selected: String(days), stats };
};
