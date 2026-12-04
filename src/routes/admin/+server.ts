import { redirect } from '@sveltejs/kit';
import { adminPath } from '#lib/admin-host.ts';
import { getMember } from '#lib/server/admin-session.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

// /admin opens the dashboard (statistics, team, and a link to the content manager at /admin/cms).
export const GET: RequestHandler = async ({ cookies, url }) => {
	redirect(303, adminPath((await getMember(cookies)) ? '/admin/insights' : '/admin/login', url.hostname));
};
