import type { Handle } from '@sveltejs/kit/hooks';
import { ADMIN_HOST } from '$app/env/private';
import { adminPath, onAdminHost } from '#lib/admin-host.ts';

// Where the admin answers.
// - With ADMIN_HOST set (e.g. admin.example.com), the admin lives only there. /admin on any other
//   address is closed: opening a page moves to the subdomain (so old links and bookmarks still
//   land), and everything else under /admin (sign-in, saving, the CMS proxy) gets a 404.
// - On the subdomain, an old /admin/… page address moves to the short one (/admin/team → /team);
//   the content manager's own requests (/admin/github, /admin/config.yml…) are answered as they are.
// - On your own computer /admin always works.
const moveTo = (location: string) => new Response(null, { status: 308, headers: { location } });

// The admin is never shown in search results, on the subdomain or under /admin.
const noindex = async (response: Response | Promise<Response>) => {
	const res = await response;
	try {
		res.headers.set('x-robots-tag', 'noindex, nofollow');
	} catch {
		// Some responses (redirects, fetched bodies) have read-only headers; those are never indexed anyway.
	}
	return res;
};

export const handle: Handle = ({ event, resolve }) => {
	const { url, request } = event;
	const isAdmin = url.pathname === '/admin' || url.pathname.startsWith('/admin/');
	if (!isAdmin) return onAdminHost(url.hostname) ? noindex(resolve(event)) : resolve(event);
	return noindex(route(event, resolve, url, request));
};

function route(event: Parameters<Handle>[0]['event'], resolve: Parameters<Handle>[0]['resolve'], url: URL, request: Request) {
	const dest = request.headers.get('sec-fetch-dest');

	if (onAdminHost(url.hostname)) {
		const pageLoad = request.method === 'GET' && dest === 'document';
		return pageLoad ? moveTo(adminPath(url.pathname, url.hostname) + url.search) : resolve(event);
	}
	if (ADMIN_HOST && !import.meta.env.DEV) {
		// A page opened from a link, bookmark or email (not a background request).
		if (request.method === 'GET' && dest !== 'empty') return moveTo(`https://${ADMIN_HOST}${adminPath(url.pathname, ADMIN_HOST)}${url.search}`);
		return new Response('Not found', { status: 404 });
	}
	return resolve(event);
}
