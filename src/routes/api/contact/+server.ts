import { error, json } from '@sveltejs/kit';
import { CONTACT_FROM_EMAIL, CONTACT_TO_EMAIL, RESEND_API_KEY } from '$app/env/private';
import { Resend } from 'resend';
import { contactForm, subjectOptions } from '#lib/content.ts';
import { autoReplyEmail, enquiryEmail, logoAttachment } from '#lib/server/email-templates.ts';
import type { RequestHandler } from './$types';

// Opt out of prerendering: this route must run on the server for every request.
export const prerender = false;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const POST: RequestHandler = async ({ request, url }) => {
	if (!RESEND_API_KEY || !CONTACT_TO_EMAIL) {
		console.error('Contact form: RESEND_API_KEY or CONTACT_TO_EMAIL is not set.');
		error(500, 'E-mail is not configured yet.');
	}

	let body: Record<string, unknown>;
	try {
		body = await request.json();
	} catch {
		error(400, 'Invalid request.');
	}

	const str = (key: string, max: number) => String(body[key] ?? '').trim().slice(0, max);
	const name = str('name', 200);
	const email = str('email', 320);
	const chosen = str('subject', 100);
	const custom = str('customSubject', 120).replace(/\s+/g, ' '); // one line: it goes in the e-mail subject
	const isOther = chosen === contactForm.otherLabel;
	const message = str('message', 5000);

	// Honeypot: real visitors never see or fill this field. Pretend success so bots don't retry.
	if (str('website', 200)) return json({ ok: true });

	if (
		!name ||
		!EMAIL_RE.test(email) ||
		!subjectOptions.includes(chosen) ||
		(isOther && !custom) ||
		message.length < 5
	) {
		error(400, 'Please check the form and try again.');
	}


	const enquiry = { name, email, subject: chosen, custom: isOther ? custom : '', message };
	const resend = new Resend(RESEND_API_KEY);
	// Until the label's domain is verified in Resend, only the onboarding sender works.
	const from = CONTACT_FROM_EMAIL || 'SMW Website <onboarding@resend.dev>';

	const { error: sendError } = await resend.emails.send({
		from,
		to: CONTACT_TO_EMAIL,
		replyTo: email,
		...enquiryEmail(enquiry, url.origin),
		attachments: [logoAttachment]
	});

	if (sendError) {
		console.error('Contact form: Resend error', sendError);
		error(502, 'Your message could not be sent. Please try again later.');
	}

	// Confirmation to the visitor. Resend's onboarding sender can only deliver to the account owner,
	// so this only goes out once CONTACT_FROM_EMAIL uses a verified domain. The enquiry has already
	// arrived, so a failure here is logged rather than shown to the visitor.
	if (CONTACT_FROM_EMAIL) {
		const { error: replyError } = await resend.emails.send({
			from,
			to: email,
			replyTo: CONTACT_TO_EMAIL,
			...autoReplyEmail(enquiry, url.origin),
			attachments: [logoAttachment]
		});
		if (replyError) console.error('Contact form: auto-reply failed', replyError);
	}

	return json({ ok: true });
};
