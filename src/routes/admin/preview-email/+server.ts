import { error, json } from '@sveltejs/kit';
import { hasSession } from '#lib/server/admin-session.ts';
import { autoReplyEmail, sampleEnquiry } from '#lib/server/email-templates.ts';
import { toEmailCopy } from '#lib/content.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

/** Renders the auto-reply e-mail from an unsaved CMS draft, for the live preview. */
export const POST: RequestHandler = async ({ request, cookies, url }) => {
	if (!hasSession(cookies)) error(401, 'Not signed in.');
	const draft = await request.json().catch(() => ({}));
	const copy = toEmailCopy(typeof draft === 'object' && draft ? draft : {});
	const email = autoReplyEmail(sampleEnquiry, url.origin, 'url', copy);
	return json({ subject: email.subject, html: email.html });
};
