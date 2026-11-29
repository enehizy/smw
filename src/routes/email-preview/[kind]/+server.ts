import { error } from '@sveltejs/kit';
import { autoReplyEmail, enquiryEmail, sampleEnquiry } from '#lib/server/email-templates.ts';
import type { RequestHandler } from './$types';

// Local-only preview of the contact-form e-mails: /email-preview/enquiry and /email-preview/reply.
export const prerender = false;


export const GET: RequestHandler = ({ params, url }) => {
	if (!import.meta.env.DEV) error(404, 'Not found');
	const build = { enquiry: enquiryEmail, reply: autoReplyEmail }[params.kind];
	if (!build) error(404, 'Use /email-preview/enquiry or /email-preview/reply');
	return new Response(build(sampleEnquiry, url.origin, 'url').html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
};
