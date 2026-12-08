import { error, json } from '@sveltejs/kit';
import { CONTACT_FROM_EMAIL, CONTACT_TO_EMAIL, RESEND_API_KEY, RESEND_SEGMENT_ID } from '$app/env/private';
import { Resend } from 'resend';
import { escapeHtml, logoAttachment, signupEmail } from '#lib/server/email-templates.ts';
import type { RequestHandler } from './$types';

// Shop "Get notified" sign-ups. Each address is saved as a contact in Resend and added to the
// RESEND_SEGMENT_ID segment; at launch, a Broadcast to that segment notifies everyone (Resend
// adds the unsubscribe link). The site owner also gets a short e-mail per new sign-up.
export const prerender = false;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const POST: RequestHandler = async ({ request, url }) => {
	let body: Record<string, unknown>;
	try {
		body = await request.json();
	} catch {
		error(400, 'Invalid request.');
	}

	// Honeypot: real visitors never see or fill this field. Pretend success so bots don't retry.
	if (String(body.website ?? '').trim()) return json({ ok: true });

	const email = String(body.email ?? '').trim().toLowerCase().slice(0, 320);
	if (!EMAIL_RE.test(email)) error(400, 'Please enter a valid e-mail address.');

	if (!RESEND_API_KEY || !RESEND_SEGMENT_ID) {
		console.error('Shop sign-up: RESEND_API_KEY or RESEND_SEGMENT_ID is not set.');
		error(500, 'Sign-up is not available yet. Please try again later.');
	}

	const resend = new Resend(RESEND_API_KEY);

	// "You're on the list" to the person who signed up. Only from the label's verified domain: Resend's
	// onboarding sender can't reach other people. The sign-up is saved either way, so a failure is only logged.
	const confirm = async () => {
		if (!CONTACT_FROM_EMAIL) return;
		const { error: confirmError } = await resend.emails.send({
			from: CONTACT_FROM_EMAIL,
			to: email,
			...(CONTACT_TO_EMAIL ? { replyTo: CONTACT_TO_EMAIL } : {}),
			...signupEmail(url.origin),
			attachments: [logoAttachment]
		});
		if (confirmError) console.error('Shop sign-up: confirmation e-mail failed', confirmError);
	};
	const created = await resend.contacts.create({ email, segments: [{ id: RESEND_SEGMENT_ID }] });

	if (created.error) {
		// Most likely the address is already a contact (e.g. signed up before): make sure it is in
		// the segment. Someone who unsubscribed stays unsubscribed.
		const added = await resend.contacts.segments.add({ email, segmentId: RESEND_SEGMENT_ID });
		if (added.error) {
			console.error('Shop sign-up: Resend error', created.error, added.error);
			error(502, 'We couldn’t save your sign-up. Please try again later.');
		}
		await confirm();
		return json({ ok: true });
	}

	await confirm();

	// New sign-up: let the site owner know. The address is already saved, so a failure here is
	// only logged.
	if (CONTACT_TO_EMAIL) {
		const { error: sendError } = await resend.emails.send({
			from: CONTACT_FROM_EMAIL || 'SMW Website <onboarding@resend.dev>',
			to: CONTACT_TO_EMAIL,
			subject: `New launch sign-up: ${email}`,
			text: `${email} signed up on the Shop page to hear about the launch.\nThey are in your Resend segment, ready for the launch e-mail.`,
			html: `<p><strong>${escapeHtml(email)}</strong> signed up on the Shop page to hear about the launch.</p><p>They are in your Resend segment, ready for the launch e-mail.</p>`
		});
		if (sendError) console.error('Shop sign-up: notification e-mail failed', sendError);
	}

	return json({ ok: true });
};
