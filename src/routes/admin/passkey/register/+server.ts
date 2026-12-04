import { error, json } from '@sveltejs/kit';
import { startSession, takeSigned } from '#lib/server/admin-session.ts';
import { addMember, addPasskey, hasMembers, useInvite } from '#lib/server/admin-team.ts';
import { verifyRegistration } from '#lib/server/passkeys.ts';
import type { Pending } from '../register-options/+server.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

// Step 2 of creating a passkey: check the device's answer, then save the public key.
export const POST: RequestHandler = async ({ request, cookies, url }) => {
	const pending = takeSigned<Pending>(cookies, 'smw_passkey_reg');
	if (!pending) error(400, 'This took too long. Please start again.');
	const response = await request.json().catch(() => null);
	if (!response) error(400, 'Invalid request.');

	let passkey;
	try {
		passkey = await verifyRegistration(url, response, pending.challenge);
	} catch {
		passkey = null;
	}
	if (!passkey) error(400, "The passkey couldn't be verified. Please try again.");

	let memberId: string = pending.memberId;
	if (pending.mode === 'setup') {
		if (await hasMembers()) error(403, 'Setup is already done.');
		const now = new Date().toISOString();
		await addMember({ id: pending.memberId, name: pending.name, role: 'owner', createdAt: now, passkeys: [passkey] });
	} else if (pending.mode === 'invite') {
		// Used once: a second attempt with the same link fails here. The invite says the role,
		// or that the passkey is for someone already on the team.
		const joined = await useInvite(pending.token, pending.memberId, passkey);
		if (!joined) error(410, "This invite link can't be used. It has been used already or has expired.");
		memberId = joined;
	} else {
		await addPasskey(pending.memberId, passkey);
	}

	startSession(cookies, memberId, passkey.id);
	return json({ ok: true });
};
