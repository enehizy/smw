import { redirect } from '@sveltejs/kit';
import { adminConfigured, getMember } from '#lib/server/admin-session.ts';
import { hasMembers } from '#lib/server/admin-team.ts';
import { githubAppConfigured } from '#lib/server/github-app.ts';
import type { PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = async ({ cookies }) => {
	if (await getMember(cookies)) redirect(303, '/admin');
	return { configured: adminConfigured() && githubAppConfigured(), hasTeam: await hasMembers() };
};
