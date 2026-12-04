import { openInvite } from '#lib/server/admin-team.ts';
import { emailSignInAvailable } from '#lib/server/email-login.ts';
import type { PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = async ({ params }) => {
	const invite = await openInvite(params.token);
	return {
		name: invite?.name ?? null,
		role: invite?.role ?? 'editor',
		rekey: !!invite?.memberId,
		email: emailSignInAvailable()
	};
};
