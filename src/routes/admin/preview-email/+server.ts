import { error, json } from '@sveltejs/kit';
import { requireMember } from '#lib/server/admin-session.ts';
import { autoReplyEmail, sampleEnquiry, signupEmail } from '#lib/server/email-templates.ts';
import { toEmailCopy } from '#lib/content.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

/** Renders the e-mails from an unsaved CMS draft, for the live preview. */
export const POST: RequestHandler = async ({ request, cookies, url }) => {
	await requireMember(cookies);
	const draft = await request.json().catch(() => ({}));
	const copy = toEmailCopy(typeof draft === 'object' && draft ? draft : {});
	const emails = [
		{ label: 'Contact form reply', ...autoReplyEmail(sampleEnquiry, url.origin, 'url', copy) },
		{ label: 'Shop launch sign-up', ...signupEmail(url.origin, 'url', copy) }
	];
	return json(emails.map(({ label, subject, html }) => ({ label, subject, html })));
};
