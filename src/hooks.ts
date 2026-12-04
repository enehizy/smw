import type { Reroute } from '@sveltejs/kit/hooks';
import { onAdminHost } from '#lib/admin-host.ts';

// On admin.<website> the admin's pages are at the top: /insights is the /admin/insights route,
// / is /admin. Addresses that already start with /admin are left as they are.
export const reroute: Reroute = ({ url }) => {
	if (!onAdminHost(url.hostname) || url.pathname === '/admin' || url.pathname.startsWith('/admin/')) return;
	return url.pathname === '/' ? '/admin' : `/admin${url.pathname}`;
};
