import { redirect } from '@sveltejs/kit';
import { adminPath } from '#lib/admin-host.ts';
import type { RequestHandler } from './$types';

// The content manager used to live at /admin/index.html (now /admin/cms); keep old bookmarks working.
export const GET: RequestHandler = ({ url }) => redirect(308, adminPath('/admin/cms', url.hostname));
