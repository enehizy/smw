import { error, json } from '@sveltejs/kit';
import { startSession, takeSigned } from '#lib/server/admin-session.ts';
import { findPasskey, touchPasskey } from '#lib/server/admin-team.ts';
import { verifyAuthentication } from '#lib/server/passkeys.ts';
import { recordFailure, tooManyAttempts } from '#lib/server/attempts.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

// Step 2 of signing in: check the signature against the saved public key.
export const POST: RequestHandler = async ({ request, cookies, url, getClientAddress }) => {
	const ip = getClientAddress();
	if (await tooManyAttempts(ip)) error(429, 'Too many attempts. Please wait 15 minutes and try again.');
	const challenge = takeSigned<string>(cookies, 'smw_passkey_auth');
	if (!challenge) error(400, 'This took too long. Please try again.');
	const response = await request.json().catch(() => null);
	if (!response?.id) error(400, 'Invalid request.');

	const found = await findPasskey(String(response.id));
	if (!found) {
		await recordFailure(ip);
		error(403, "This passkey isn't on the team. Ask an admin for an invite.");
	}

	let counter: number | null = null;
	try {
		counter = await verifyAuthentication(url, response, challenge, found.passkey);
	} catch {
		counter = null;
	}
	if (counter === null) {
		await recordFailure(ip);
		error(403, "The passkey couldn't be verified. Please try again.");
	}

	await touchPasskey(found.passkey.id, counter);
	startSession(cookies, found.member.id, found.passkey.id);
	return json({ ok: true, name: found.member.name });
};
