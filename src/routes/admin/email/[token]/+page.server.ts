import { fail, redirect } from '@sveltejs/kit';
import { finishEmailCheck, peekLink, redeemLink } from '#lib/server/email-login.ts';
import type { Actions, PageServerLoad } from './$types';

export const prerender = false;

// The link in the sign-in email. Opening it only shows a button: some mail apps open links
// by themselves to scan them, and that mustn't use up the link. Pressing the button does.
export const load: PageServerLoad = async ({ params }) => {
	const check = await peekLink(params.token);
	return { valid: !!check, kind: check?.purpose.kind ?? null };
};

export const actions: Actions = {
	default: async ({ params, cookies }) => {
		const check = await redeemLink(params.token);
		if (!check) return fail(410, { error: 'This link has expired or was already used. Please send a new email.' });
		const result = await finishEmailCheck(cookies, check);
		if ('error' in result) return fail(409, { error: result.error });
		redirect(303, result.to);
	}
};
