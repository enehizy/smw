import { createHash, randomBytes } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { CONTACT_FROM_EMAIL, CONTACT_TO_EMAIL, RESEND_API_KEY } from '$app/env/private';
import { getRequestEvent } from '$app/server';
import { adminPath } from '#lib/admin-host.ts';
import { Resend } from 'resend';
import { EMAIL_SIGN_IN, startSession } from './admin-session.ts';
import { addFirstOwner, memberById, setEmail, touchEmail, useInvite } from './admin-team.ts';
import { logoAttachment, signInEmail } from './email-templates.ts';
import { redis, useLiveRedis } from './redis.ts';

// Email sign-in, the default way into /admin: we email a one-time link, and opening it proves
// the address is yours. The same check also confirms the address when someone sets up the team,
// joins with an invite or adds an email.
//
// Each check is kept for 15 minutes under a hash of its link token (Upstash Redis on the live
// site, memory in local development) and works once.

const MINUTES = 15;

/** What a confirmed address does. */
export type EmailPurpose =
	| { kind: 'login'; memberId: string }
	| { kind: 'setup'; memberId: string; name: string }
	| { kind: 'invite'; memberId: string; token: string }
	| { kind: 'add'; memberId: string };

type Check = { purpose: EmailPurpose; email: string };

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Email can be sent: Resend with a sender on a verified domain (Resend's test sender only
 * delivers to the account owner). In local development the link is printed instead.
 */
export const emailSignInAvailable = () => (!!RESEND_API_KEY && !!CONTACT_FROM_EMAIL) || import.meta.env.DEV;

const key = (token: string) => `admin-email:${createHash('sha256').update(token).digest('base64url')}`;
const local = new Map<string, { check: Check; expires: number }>();

async function save(token: string, check: Check) {
	if (useLiveRedis()) await redis(['SET', key(token), JSON.stringify(check), 'EX', MINUTES * 60]);
	else local.set(key(token), { check, expires: Date.now() + MINUTES * 60_000 });
}

async function read(token: string): Promise<Check | null> {
	if (useLiveRedis()) {
		const raw = await redis<string | null>(['GET', key(token)]);
		return raw ? (JSON.parse(raw) as Check) : null;
	}
	const entry = local.get(key(token));
	return entry && entry.expires > Date.now() ? entry.check : null;
}

/** Removes the check and returns it, or null if it was already used: so it works only once. */
async function take(token: string): Promise<Check | null> {
	if (useLiveRedis()) {
		const raw = await redis<string | null>(['GETDEL', key(token)]);
		return raw ? (JSON.parse(raw) as Check) : null;
	}
	const entry = local.get(key(token));
	local.delete(key(token));
	return entry && entry.expires > Date.now() ? entry.check : null;
}

/** Starts a check: emails the one-time link to `email`. */
export async function startEmailCheck(origin: string, purpose: EmailPurpose, email: string, name: string) {
	const token = randomBytes(32).toString('base64url');
	await save(token, { purpose, email });
	const link = `${origin}${adminPath(`/admin/email/${token}`, new URL(origin).hostname)}`;
	// Locally the link is always printed too. Without a sender, local development tries Resend's
	// test sender, which only delivers to the address that owns the Resend account.
	if (import.meta.env.DEV) console.info(`[email sign-in] for ${email}: ${link}`);
	const from = CONTACT_FROM_EMAIL || (import.meta.env.DEV ? 'SMW Website <onboarding@resend.dev>' : '');
	if (RESEND_API_KEY && from) {
		const { error } = await new Resend(RESEND_API_KEY).emails.send({
			from,
			to: email,
			// The sender has no inbox: replies go to the label's address.
			...(CONTACT_TO_EMAIL ? { replyTo: CONTACT_TO_EMAIL } : {}),
			...signInEmail({ name, link, minutes: MINUTES, purpose: purpose.kind }, origin),
			attachments: [logoAttachment]
		});
		if (error) {
			console.error('Email sign-in: Resend error', error);
			if (import.meta.env.DEV) return; // the printed link still works
			throw new Error('The email couldn’t be sent. Please try again in a moment.');
		}
	}
}

/** The check behind a link, without using it (for the confirm page). */
export const peekLink = (token: string) => read(token);

/** Uses the link. Returns the check, or null if it has expired or was used. */
export const redeemLink = (token: string) => take(token);

/** Does what the confirmed address was for and signs this browser in. Returns where to go next. */
export async function finishEmailCheck(cookies: Cookies, check: Check): Promise<{ to: string } | { error: string }> {
	const { purpose, email } = check;
	if (purpose.kind === 'login') {
		const member = await memberById(purpose.memberId);
		if (member?.email !== email) return { error: 'This email can no longer sign in. Ask an owner for help.' };
		await touchEmail(member.id);
	} else if (purpose.kind === 'setup') {
		if (!(await addFirstOwner(purpose.memberId, purpose.name, { email }))) return { error: 'Setup is already done. Please sign in.' };
	} else if (purpose.kind === 'invite') {
		if (!(await useInvite(purpose.token, purpose.memberId, { email }))) {
			return { error: "This invite link can't be used. It has been used already or has expired." };
		}
	} else if (!(await setEmail(purpose.memberId, email))) {
		return { error: 'Someone else on the team already signs in with this email.' };
	}
	startSession(cookies, purpose.memberId, EMAIL_SIGN_IN);
	const to = purpose.kind === 'setup' || purpose.kind === 'add' ? '/admin/team' : '/admin';
	return { to: adminPath(to, getRequestEvent().url.hostname) };
}
