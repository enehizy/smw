import { error, json } from '@sveltejs/kit';
import { adminConfigured, setSigned } from '#lib/server/admin-session.ts';
import { authenticationOptions } from '#lib/server/passkeys.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

// Step 1 of signing in: a fresh challenge for the device to sign with its passkey.
export const POST: RequestHandler = async ({ cookies, url }) => {
	if (!adminConfigured()) error(503, 'Sign-in isn’t switched on yet. Please ask your developer.');
	const options = await authenticationOptions(url);
	setSigned(cookies, 'smw_passkey_auth', options.challenge, 5);
	return json(options);
};
