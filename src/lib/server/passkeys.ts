import {
	generateAuthenticationOptions,
	generateRegistrationOptions,
	verifyAuthenticationResponse,
	verifyRegistrationResponse,
	type AuthenticationResponseJSON,
	type RegistrationResponseJSON
} from '@simplewebauthn/server';
import { isoBase64URL } from '@simplewebauthn/server/helpers';
import type { Passkey } from './admin-team.ts';
import { passkeyDomain } from '#lib/admin-host.ts';

// Passkey (WebAuthn) ceremonies via @simplewebauthn/server. The site's own domain is the
// "relying party", so a passkey only ever works on this site (not on look-alike domains). On
// admin.<website> it is still the main domain, so one passkey works on both addresses.

const RP_NAME = 'SMW Content Manager';

/** The passkey "relying party" for this request: the site's domain and this page's origin. */
export const relyingParty = (url: URL) => ({ rpID: passkeyDomain(url.hostname), origin: url.origin });

export function registrationOptions(url: URL, user: { id: string; name: string }, existing: Passkey[] = []) {
	return generateRegistrationOptions({
		rpName: RP_NAME,
		rpID: relyingParty(url).rpID,
		userID: isoBase64URL.toBuffer(user.id),
		userName: user.name,
		userDisplayName: user.name,
		attestationType: 'none',
		excludeCredentials: existing.map((p) => ({ id: p.id })),
		// A passkey saved on this device itself (discoverable), confirmed with face, fingerprint or PIN.
		authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' }
	});
}

export async function verifyRegistration(url: URL, response: RegistrationResponseJSON, challenge: string) {
	const { rpID, origin } = relyingParty(url);
	const result = await verifyRegistrationResponse({
		response,
		expectedChallenge: challenge,
		expectedOrigin: origin,
		expectedRPID: rpID,
		requireUserVerification: true
	});
	if (!result.verified || !result.registrationInfo) return null;
	const { credential } = result.registrationInfo;
	const passkey: Passkey = {
		id: credential.id,
		publicKey: isoBase64URL.fromBuffer(credential.publicKey),
		counter: credential.counter,
		transports: credential.transports,
		createdAt: new Date().toISOString()
	};
	return passkey;
}

export function authenticationOptions(url: URL) {
	// No list of allowed passkeys: the device offers whichever passkey it has for this site.
	return generateAuthenticationOptions({ rpID: relyingParty(url).rpID, userVerification: 'required' });
}

export async function verifyAuthentication(
	url: URL,
	response: AuthenticationResponseJSON,
	challenge: string,
	passkey: Passkey
) {
	const { rpID, origin } = relyingParty(url);
	const result = await verifyAuthenticationResponse({
		response,
		expectedChallenge: challenge,
		expectedOrigin: origin,
		expectedRPID: rpID,
		requireUserVerification: true,
		credential: {
			id: passkey.id,
			publicKey: isoBase64URL.toBuffer(passkey.publicKey),
			counter: passkey.counter,
			transports: passkey.transports as never
		}
	});
	return result.verified ? result.authenticationInfo.newCounter : null;
}
