import { error } from '@sveltejs/kit';
import { requireMember } from '#lib/server/admin-session.ts';
import { previewKeys, type PreviewKey } from './views.ts';
import type { PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = async ({ params, cookies }) => {
	await requireMember(cookies);
	if (!(previewKeys as readonly string[]).includes(params.key)) error(404, 'No preview for this section.');
	return { key: params.key as PreviewKey };
};
