import { redirect } from '@sveltejs/kit';
import { adminPath } from '#lib/admin-host.ts';
import { endSession } from '#lib/server/admin-session.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

const signOut: RequestHandler = ({ cookies, url }) => {
	endSession(cookies);
	redirect(303, adminPath('/admin/login?signed_out', url.hostname));
};

export const GET = signOut;
export const POST = signOut;
