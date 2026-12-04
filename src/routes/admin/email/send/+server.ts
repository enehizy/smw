import { error, json } from '@sveltejs/kit';
import { adminConfigured, checkSetupCode, getMember } from '#lib/server/admin-session.ts';
import { hasMembers, memberByEmail, newId, normalEmail, openInvite } from '#lib/server/admin-team.ts';
import { EMAIL_RE, emailSignInAvailable, startEmailCheck, type EmailPurpose } from '#lib/server/email-login.ts';
import { recordFailure, tooManyAttempts } from '#lib/server/attempts.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

// Email sign-in (or confirming an address): email a one-time link. Opening it is step 2.
export const POST: RequestHandler = async ({ request, cookies, url, getClientAddress }) => {
	if (!adminConfigured()) error(503, 'Sign-in isn’t switched on yet. Please ask your developer.');
	if (!emailSignInAvailable()) error(503, 'Email sign-in isn’t switched on yet. Please use a passkey.');
	const body = await request.json().catch(() => ({}));
	const mode = String(body.mode ?? '');
	const email = normalEmail(String(body.email ?? '')).slice(0, 320);
	if (!EMAIL_RE.test(email)) error(400, 'Enter a valid email address.');

	// A brake on sending: per device and per address.
	const ip = getClientAddress();
	const brakes = [`send:${ip}`, `send:${email}`];
	for (const b of brakes) if (await tooManyAttempts(b)) error(429, 'Too many emails. Please wait 15 minutes and try again.');
	for (const b of brakes) await recordFailure(b);

	let purpose: EmailPurpose;
	let name: string;
	if (mode === 'login') {
		const member = await memberByEmail(email);
		// Same reply whether or not the address is on the team, so this can't be used to find out.
		if (!member) return json({ ok: true });
		purpose = { kind: 'login', memberId: member.id };
		name = member.name;
	} else if (mode === 'setup') {
		if (await tooManyAttempts(ip)) error(429, 'Too many attempts. Please wait 15 minutes and try again.');
		if (await hasMembers()) error(403, 'Your team is already set up. Sign in, or ask the site owner for an invite.');
		if (!checkSetupCode(String(body.code ?? ''))) {
			await recordFailure(ip);
			error(400, "That setup code isn't right. Check it with your developer and try again.");
		}
		name = String(body.name ?? '').trim().slice(0, 60) || 'Owner';
		purpose = { kind: 'setup', memberId: newId(), name };
	} else if (mode === 'invite') {
		const token = String(body.token ?? '');
		const invite = await openInvite(token);
		if (!invite) error(410, "This invite link can't be used. It has been used already or has expired.");
		const memberId = invite.memberId ?? newId();
		const owner = await memberByEmail(email);
		if (owner && owner.id !== memberId) error(409, 'Someone else on the team already signs in with this email.');
		purpose = { kind: 'invite', memberId, token };
		name = invite.name;
	} else if (mode === 'add') {
		const member = await getMember(cookies);
		if (!member) error(401, 'Not signed in.');
		const owner = await memberByEmail(email);
		if (owner && owner.id !== member.id) error(409, 'Someone else on the team already signs in with this email.');
		purpose = { kind: 'add', memberId: member.id };
		name = member.name;
	} else {
		error(400, 'Invalid request.');
	}

	try {
		await startEmailCheck(url.origin, purpose, email, name);
	} catch (e) {
		error(502, (e as Error).message);
	}
	return json({ ok: true });
};
