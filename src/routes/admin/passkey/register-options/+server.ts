import { error, json } from '@sveltejs/kit';
import { adminConfigured, checkSetupCode, getMember, setSigned } from '#lib/server/admin-session.ts';
import { hasMembers, newId, openInvite } from '#lib/server/admin-team.ts';
import { registrationOptions } from '#lib/server/passkeys.ts';
import { tooManyAttempts, recordFailure } from '#lib/server/attempts.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

/** What the passkey being created is for; carried (signed) to the register step. */
export type Pending =
	| { mode: 'setup'; memberId: string; name: string; challenge: string }
	| { mode: 'invite'; memberId: string; name: string; token: string; challenge: string }
	| { mode: 'device'; memberId: string; challenge: string };

type WithoutChallenge<T> = T extends unknown ? Omit<T, 'challenge'> : never;

// Step 1 of creating a passkey: check who is allowed to, then hand the browser the options.
export const POST: RequestHandler = async ({ request, cookies, url, getClientAddress }) => {
	if (!adminConfigured()) error(503, 'Sign-in isn’t switched on yet. Please ask your developer.');
	const body = await request.json().catch(() => ({}));
	const mode = String(body.mode ?? '');
	let pending: WithoutChallenge<Pending>;
	let user: { id: string; name: string };
	let existing: Parameters<typeof registrationOptions>[2] = [];

	if (mode === 'setup') {
		const ip = getClientAddress();
		if (await tooManyAttempts(ip)) error(429, 'Too many attempts. Please wait 15 minutes and try again.');
		if (await hasMembers()) error(403, 'Your team is already set up. Sign in, or ask the site owner for an invite.');
		if (!checkSetupCode(String(body.code ?? ''))) {
			await recordFailure(ip);
			error(400, "That setup code isn't right. Check it with your developer and try again.");
		}
		const name = String(body.name ?? '').trim().slice(0, 60) || 'Owner';
		user = { id: newId(), name };
		pending = { mode: 'setup', memberId: user.id, name };
	} else if (mode === 'invite') {
		const token = String(body.token ?? '');
		const invite = await openInvite(token);
		if (!invite) error(410, "This invite link can't be used. It has been used already or has expired.");
		// A new-passkey link keeps the member's own ID, so the passkey belongs to them.
		user = { id: invite.memberId ?? newId(), name: invite.name };
		pending = { mode: 'invite', memberId: user.id, name: invite.name, token };
	} else if (mode === 'device') {
		const member = await getMember(cookies);
		if (!member) error(401, 'Not signed in.');
		user = { id: member.id, name: member.name };
		existing = member.passkeys;
		pending = { mode: 'device', memberId: member.id };
	} else {
		error(400, 'Invalid request.');
	}

	const options = await registrationOptions(url, user, existing);
	setSigned(cookies, 'smw_passkey_reg', { ...pending, challenge: options.challenge }, 5);
	return json(options);
};
