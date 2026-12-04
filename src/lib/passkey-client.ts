// Browser side of passkey sign-in and setup for /admin (pairs with src/routes/admin/passkey/*).
import {
	browserSupportsWebAuthn,
	platformAuthenticatorIsAvailable,
	startAuthentication,
	startRegistration
} from '@simplewebauthn/browser';

export const passkeysSupported = () => browserSupportsWebAuthn();

/** This device itself can hold a passkey (Touch ID, Windows Hello, a phone's face or fingerprint). */
export async function deviceHoldsPasskeys() {
	try {
		return browserSupportsWebAuthn() && (await platformAuthenticatorIsAvailable());
	} catch {
		return false;
	}
}

async function post(path: string, body?: unknown) {
	const res = await fetch(path, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: body === undefined ? undefined : JSON.stringify(body)
	});
	const data = await res.json().catch(() => null);
	if (!res.ok) throw new Error(data?.message ?? 'Something went wrong. Please try again.');
	return data;
}

/** Plain words for the errors browsers raise when a passkey prompt is cancelled or refused. */
function friendly(err: unknown): Error {
	const name = (err as { name?: string })?.name;
	if (name === 'NotAllowedError' || name === 'AbortError') return new Error('The passkey prompt was closed. Try again when you’re ready.');
	if (name === 'InvalidStateError') return new Error('This device already has a passkey for this account.');
	return err instanceof Error ? err : new Error('Something went wrong. Please try again.');
}

/** Creates a passkey on this device: first setup, an invite, or another device for yourself. */
export async function createPasskey(
	request: { mode: 'setup'; name: string; code: string } | { mode: 'invite'; token: string } | { mode: 'device' }
) {
	const optionsJSON = await post('/admin/passkey/register-options', request);
	let response;
	try {
		response = await startRegistration({ optionsJSON });
	} catch (err) {
		throw friendly(err);
	}
	await post('/admin/passkey/register', response);
}

/** Signs in with a passkey saved on this device (or a nearby phone). */
export async function signInWithPasskey(): Promise<string> {
	const optionsJSON = await post('/admin/passkey/login-options');
	let response;
	try {
		response = await startAuthentication({ optionsJSON });
	} catch (err) {
		throw friendly(err);
	}
	const result = await post('/admin/passkey/login', response);
	return result.name as string;
}
