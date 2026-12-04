import { redirect } from '@sveltejs/kit';
import { adminPath } from '#lib/admin-host.ts';
import { adminConfigured } from '#lib/server/admin-session.ts';
import { hasMembers } from '#lib/server/admin-team.ts';
import { emailSignInAvailable } from '#lib/server/email-login.ts';
import type { PageServerLoad } from './$types';

export const prerender = false;

// First setup only: once anyone is on the team this page sends people to sign in instead.
export const load: PageServerLoad = async ({ url }) => {
	if (await hasMembers()) redirect(303, adminPath('/admin/login', url.hostname));
	return { configured: adminConfigured(), email: emailSignInAvailable() };
};
