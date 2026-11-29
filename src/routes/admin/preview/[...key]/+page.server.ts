import { error } from '@sveltejs/kit';
import { hasSession } from '#lib/server/admin-session.ts';
import { previewKeys, type PreviewKey } from './views.ts';
import type { PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = ({ params, cookies }) => {
	if (!hasSession(cookies)) error(401, 'Not signed in.');
	if (!(previewKeys as readonly string[]).includes(params.key)) error(404, 'No preview for this section.');
	return { key: params.key as PreviewKey };
};
