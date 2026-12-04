import { redirect } from '@sveltejs/kit';
import { adminPath } from '#lib/admin-host.ts';
import { adminConfigured, getMember } from '#lib/server/admin-session.ts';
import { hasMembers } from '#lib/server/admin-team.ts';
import { githubAppConfigured } from '#lib/server/github-app.ts';
import { emailSignInAvailable } from '#lib/server/email-login.ts';
import type { PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = async ({ cookies, url }) => {
	if (await getMember(cookies)) redirect(303, adminPath('/admin', url.hostname));
	return { configured: adminConfigured() && githubAppConfigured(), hasTeam: await hasMembers(), email: emailSignInAvailable() };
};
