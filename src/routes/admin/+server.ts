import { redirect } from '@sveltejs/kit';
import { getMember } from '#lib/server/admin-session.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

// /admin opens the dashboard (statistics, team, and a link to the content manager at /admin/cms).
export const GET: RequestHandler = async ({ cookies }) => {
	redirect(303, (await getMember(cookies)) ? '/admin/insights' : '/admin/login');
};
