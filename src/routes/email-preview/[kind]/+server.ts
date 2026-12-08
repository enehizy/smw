import { error } from '@sveltejs/kit';
import { autoReplyEmail, enquiryEmail, sampleEnquiry, signupEmail } from '#lib/server/email-templates.ts';
import type { RequestHandler } from './$types';

// Local-only preview of the site's e-mails: /email-preview/enquiry, /email-preview/reply and /email-preview/signup.
export const prerender = false;


export const GET: RequestHandler = ({ params, url }) => {
	if (!import.meta.env.DEV) error(404, 'Not found');
	const build = { enquiry: enquiryEmail, reply: autoReplyEmail, signup: (_: unknown, origin: string, logo: 'url') => signupEmail(origin, logo) }[params.kind];
	if (!build) error(404, 'Use /email-preview/enquiry, /email-preview/reply or /email-preview/signup');
	return new Response(build(sampleEnquiry, url.origin, 'url').html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
};
