import { createHmac, timingSafeEqual } from 'node:crypto';
import { error, type Cookies } from '@sveltejs/kit';
import { ADMIN_SETUP_CODE, GITHUB_APP_PRIVATE_KEY } from '$app/env/private';
import { getRequestEvent } from '$app/server';
import { onAdminHost } from '#lib/admin-host.ts';
import { memberById, type Member } from './admin-team.ts';

// Editors sign in to /admin with an emailed link or code (see /admin/email/*) or a passkey (see
// /admin/passkey/*) and get a signed, httpOnly session cookie naming who they are and how they
// signed in (EMAIL_SIGN_IN, or the passkey's ID). Every check looks both up in the team list, so
// removing someone, turning off their email sign-in or revoking that passkey signs them out at once. Cookies are signed with a key derived from
// ADMIN_SETUP_CODE and the GitHub App key; changing either signs everyone out.

const SESSION = 'smw_admin';
const SESSION_MAX_AGE = 60 * 60 * 12; // 12 hours

function signingKey() {
	return `smw-admin\0${ADMIN_SETUP_CODE ?? ''}\0${GITHUB_APP_PRIVATE_KEY ?? ''}`;
}

const sign = (value: string) => createHmac('sha256', signingKey()).update(value).digest('base64url');

function safeEqual(a: string, b: string) {
	// Compare fixed-length digests so neither the content nor the length leaks through timing.
	const ha = createHmac('sha256', 'cmp').update(a).digest();
	const hb = createHmac('sha256', 'cmp').update(b).digest();
	return timingSafeEqual(ha, hb);
}

/** Admin sign-in is set up on this server (the setup code exists). */
export const adminConfigured = () => !!ADMIN_SETUP_CODE;

export function checkSetupCode(input: string) {
	return !!ADMIN_SETUP_CODE && safeEqual(input.trim(), ADMIN_SETUP_CODE);
}

/** Admin cookies are sent to the admin's pages only: /admin/…, or every page on admin.<website>. */
const cookiePath = () => (onAdminHost(getRequestEvent().url.hostname) ? '/' : '/admin');
const cookieOptions = (maxAge: number) =>
	({ path: cookiePath(), httpOnly: true, secure: true, sameSite: 'strict', maxAge }) as const;

/** Session credential for email sign-in. "~" never appears in a passkey ID (base64url). */
export const EMAIL_SIGN_IN = '~email';

/** `credential` is the passkey's ID, or EMAIL_SIGN_IN. */
export function startSession(cookies: Cookies, memberId: string, credential: string) {
	const value = `${memberId}.${credential}.${Math.floor(Date.now() / 1000) + SESSION_MAX_AGE}`;
	cookies.set(SESSION, `${value}.${sign(value)}`, cookieOptions(SESSION_MAX_AGE));
}

export function endSession(cookies: Cookies) {
	cookies.delete(SESSION, { path: cookiePath() });
}

/** The signed-in team member, or null. */
export async function getMember(cookies: Cookies): Promise<Member | null> {
	if (!adminConfigured()) return null;
	const [memberId, passkeyId, expires, signature] = (cookies.get(SESSION) ?? '').split('.');
	if (!memberId || !passkeyId || !expires || !signature) return null;
	if (Number(expires) * 1000 < Date.now()) return null;
	if (!safeEqual(signature, sign(`${memberId}.${passkeyId}.${expires}`))) return null;
	const member = await memberById(memberId);
	if (!member) return null;
	const valid = passkeyId === EMAIL_SIGN_IN ? !!member.email : member.passkeys.some((p) => p.id === passkeyId);
	return valid ? member : null;
}

/** For endpoints: the signed-in member, or a 401 error. */
export async function requireMember(cookies: Cookies): Promise<Member> {
	const member = await getMember(cookies);
	if (!member) error(401, 'Not signed in.');
	return member;
}

// Short-lived signed values in a cookie, e.g. the passkey challenge between the two steps of a
// sign-in. Read once: taking the value deletes the cookie.
export function setSigned(cookies: Cookies, name: string, payload: unknown, minutes: number) {
	const body = Buffer.from(JSON.stringify({ p: payload, e: Date.now() + minutes * 60_000 })).toString('base64url');
	cookies.set(name, `${body}.${sign(`${name}.${body}`)}`, cookieOptions(minutes * 60));
}

export function takeSigned<T>(cookies: Cookies, name: string): T | null {
	const raw = cookies.get(name) ?? '';
	cookies.delete(name, { path: cookiePath() });
	const [body, signature] = raw.split('.');
	if (!body || !signature || !safeEqual(signature, sign(`${name}.${body}`))) return null;
	try {
		const { p, e } = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
		return Date.now() < e ? (p as T) : null;
	} catch {
		return null;
	}
}
