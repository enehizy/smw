import { redirect } from '@sveltejs/kit';
import { adminPath } from '#lib/admin-host.ts';
import { getMember } from '#lib/server/admin-session.ts';
import type { LayoutServerLoad } from './$types';

export const prerender = false;

// The admin dashboard (Insights, Team): signed-in team members only. On your own computer,
// ?demo opens it without signing in, with made-up numbers (see insights/+page.server.ts).
export const load: LayoutServerLoad = async ({ cookies, url }) => {
	const demo = import.meta.env.DEV && url.searchParams.has('demo');
	const member = demo ? null : await getMember(cookies);
	if (!demo && !member) redirect(303, adminPath('/admin/login', url.hostname));
	return {
		me: { id: member?.id ?? 'demo', name: member?.name ?? 'Demo', owner: demo || member?.role === 'owner' },
		demo
	};
};
