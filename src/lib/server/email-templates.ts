// Branded HTML e-mails for the contact form. E-mail clients ignore <style> blocks and modern CSS
// unevenly, so everything here is table layout with inline styles and web-safe font fallbacks.
import { contactForm, emailCopy, site, type EmailCopy } from '#lib/content.ts';
import logoDataUrl from '../../../static/images/email/logo.png?inline';

const RED = '#b71c2c';
const RED_DARK = '#941525';
const INK = '#121212';
const MUTED = '#5f5f5f';
const BLUSH = '#fff5f5';
const PAGE_BG = '#f4f1f1';
const LINE = '#f0dcdf';
const HEADING_FONT = "Montserrat, 'Segoe UI', Arial, sans-serif";
const BODY_FONT = "Inter, 'Segoe UI', Arial, sans-serif";

/** `subject` is what the visitor picked; `custom` is their own subject line when they picked the "other" option. */
export type Enquiry = { name: string; email: string; subject: string; custom?: string; message: string };

/** Example visitor message for e-mail previews. */
export const sampleEnquiry: Enquiry = {
	name: 'Ada Okafor',
	email: 'ada@example.com',
	subject: 'Show and Performance',
	message:
		'Hello SMW team,\n\nWe would love to book Big Slesh for our end-of-year concert in Lagos on 20 December.\nPlease let us know availability and rates.\n\nThanks!'
};

/**
 * The logo travels inside the e-mail as an inline attachment (referenced as cid:smw-logo), so it shows
 * even when the site isn't reachable from the reader's mail app and doesn't depend on the live URL.
 */
const LOGO_CID = 'smw-logo';
export const logoAttachment = {
	filename: 'smw-logo.png',
	content: logoDataUrl.replace(/^data:image\/png;base64,/, ''),
	contentType: 'image/png',
	contentId: LOGO_CID
};

/** `cid` for real e-mails (needs `logoAttachment`); `url` for browser previews, where cid: can't load. */
export type LogoMode = 'cid' | 'url';
const logoSrc = (origin: string, mode: LogoMode) =>
	mode === 'cid' ? `cid:${LOGO_CID}` : `${origin}/images/email/logo.png`;

export function escapeHtml(value: string) {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

/** Escaped, with line breaks kept (some clients drop `white-space: pre-wrap`). */
const multiline = (value: string) => escapeHtml(value).replace(/\r?\n/g, '<br />');

function layout({
	origin,
	logo,
	preheader,
	body
}: {
	origin: string;
	logo: LogoMode;
	preheader: string;
	body: string;
}) {
	return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="color-scheme" content="light" />
<meta name="supported-color-schemes" content="light" />
<title>${escapeHtml(site.name)}</title>
</head>
<body style="margin:0;padding:0;background:${PAGE_BG};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${PAGE_BG};">
<tr><td align="center" style="padding:32px 16px;">
	<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;">
		<tr><td style="height:6px;background:${RED};font-size:0;line-height:0;">&nbsp;</td></tr>
		<tr><td align="center" style="padding:28px 32px 8px;">
			<a href="${origin}" style="text-decoration:none;">
				<img src="${logoSrc(origin, logo)}" width="88" height="88" alt="${escapeHtml(site.name)}" style="display:block;border:0;width:88px;height:88px;" />
			</a>
		</td></tr>
		${body}
		<tr><td style="padding:24px 32px 32px;border-top:1px solid ${LINE};font-family:${BODY_FONT};font-size:13px;line-height:20px;color:${MUTED};text-align:center;">
			<div style="font-family:${HEADING_FONT};font-weight:600;font-size:14px;color:${INK};">${escapeHtml(site.name)}</div>
			<div style="margin-top:6px;">${site.phones.map((p) => `<a href="tel:${p.replace(/\s/g, '')}" style="color:${MUTED};text-decoration:none;">${escapeHtml(p)}</a>`).join('&nbsp;&nbsp;|&nbsp;&nbsp;')}</div>
		</td></tr>
	</table>
</td></tr>
</table>
</body>
</html>`;
}

const heading = (text: string, sub: string) => `
		<tr><td align="center" style="padding:8px 32px 24px;">
			<h1 style="margin:0;font-family:${HEADING_FONT};font-weight:600;font-size:24px;line-height:32px;color:${INK};">${text}</h1>
			${sub ? `<p style="margin:8px 0 0;font-family:${BODY_FONT};font-size:15px;line-height:22px;color:${MUTED};">${sub}</p>` : ''}
		</td></tr>`;

const messageBox = (label: string, message: string) => `
		<tr><td style="padding:0 32px 28px;">
			<div style="font-family:${HEADING_FONT};font-weight:600;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:${RED_DARK};margin-bottom:8px;">${label}</div>
			<div style="background:${BLUSH};border-left:4px solid ${RED};border-radius:6px;padding:16px 20px;font-family:${BODY_FONT};font-size:15px;line-height:24px;color:${INK};">${multiline(message)}</div>
		</td></tr>`;

/**
 * Heading and subject line for an enquiry: the subject's "e-mail title" from the CMS
 * (Site settings → Contact form), or what the visitor typed when they chose the "other" option.
 */
export function enquiryTitle(subject: string, custom = '') {
	if (subject === contactForm.otherLabel && custom) return custom;
	return contactForm.subjects.find((s) => s.name === subject)?.emailTitle || subject;
}

/** Sent to SMW when someone submits the form. */
export function enquiryEmail(e: Enquiry, origin: string, logo: LogoMode = 'cid') {
	const row = (label: string, value: string) => `
				<tr>
					<td width="96" valign="middle" style="width:96px;padding:12px 16px 12px 0;border-bottom:1px solid ${LINE};font-family:${HEADING_FONT};font-weight:600;font-size:15px;line-height:22px;color:${MUTED};vertical-align:middle;white-space:nowrap;">${label}</td>
					<td valign="middle" style="padding:12px 0;border-bottom:1px solid ${LINE};font-family:${BODY_FONT};font-size:15px;line-height:22px;color:${INK};vertical-align:middle;word-break:break-word;">${value}</td>
				</tr>`;

	const title = enquiryTitle(e.subject, e.custom);
	const subjectLine = e.custom ? `${e.subject}: ${e.custom}` : e.subject;
	const html = layout({
		origin,
		logo,
		preheader: `${title} — from ${e.name}`,
		body: `${heading(escapeHtml(title), `From ${escapeHtml(e.name)} via the website contact form.`)}
		<tr><td style="padding:0 32px 24px;">
			<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
				${row('Name', escapeHtml(e.name))}
				${row('E-mail', `<a href="mailto:${escapeHtml(e.email)}" style="color:${RED};text-decoration:none;">${escapeHtml(e.email)}</a>`)}
				${row('Subject', escapeHtml(subjectLine))}
			</table>
		</td></tr>
		${messageBox('Message', e.message)}
		<tr><td align="center" style="padding:0 32px 32px;">
			<a href="mailto:${escapeHtml(e.email)}?subject=${encodeURIComponent(`Re: ${title}`)}" style="display:inline-block;background:${RED};color:#ffffff;font-family:${HEADING_FONT};font-weight:600;font-size:16px;text-decoration:none;padding:12px 32px;border-radius:8px;">Reply to ${escapeHtml(e.name.split(' ')[0])}</a>
		</td></tr>`
	});

	const text = `${title}\n\nName: ${e.name}\nE-mail: ${e.email}\nSubject: ${subjectLine}\n\n${e.message}`;
	return { subject: `${title} — ${e.name}`, html, text };
}

/** CMS link: on-site paths become absolute, so they work from a mail app. */
const absolute = (href: string, origin: string) => (href.startsWith('/') ? origin + href : href);

/** Red button to a CMS link; nothing when either the text or the link is empty. */
const actionButton = (label: string, href: string, origin: string) =>
	label && href
		? `
		<tr><td align="center" style="padding:0 32px 32px;">
			<a href="${escapeHtml(absolute(href, origin))}" style="display:inline-block;background:${RED};color:#ffffff;font-family:${HEADING_FONT};font-weight:600;font-size:16px;text-decoration:none;padding:12px 32px;border-radius:8px;">${escapeHtml(label)}</a>
		</td></tr>`
		: '';

/**
 * Sent to the visitor to confirm their message arrived. Wording comes from Site settings →
 * Auto-reply e-mail; the CMS live preview passes its unsaved draft as `c`.
 */
export function autoReplyEmail(e: Enquiry, origin: string, logo: LogoMode = 'cid', c: EmailCopy = emailCopy) {
	const first = e.name.split(' ')[0];
	const fill = (value: string) => value.replace(/\{name\}/g, first);
	const subjectLine = e.custom || e.subject;
	const button = actionButton(c.autoReplyButtonLabel, c.autoReplyButtonLink, origin);

	const html = layout({
		origin,
		logo,
		preheader: fill(c.autoReplySubheading),
		body: `${heading(escapeHtml(fill(c.autoReplyHeading)), escapeHtml(fill(c.autoReplySubheading)))}
		<tr><td style="padding:0 32px 24px;font-family:${BODY_FONT};font-size:15px;line-height:24px;color:${INK};">
			<p style="margin:0;">${multiline(fill(c.autoReplyText))}</p>
		</td></tr>
		${messageBox(`Your message · ${escapeHtml(subjectLine)}`, e.message)}${button}`
	});

	const text = `${fill(c.autoReplyHeading)}\n\n${fill(c.autoReplyText)}\n\nYour message (${subjectLine}):\n${e.message}\n\n${site.name}\n${site.phones.join(' | ')}`;
	return { subject: `${fill(c.autoReplySubject)} — ${site.name}`, html, text };
}

/**
 * Sent to someone who signs up on the Shop page to hear about the merch launch. Wording comes from
 * Site settings → E-mails → Shop launch sign-up e-mail; the CMS live preview passes its draft as `c`.
 */
export function signupEmail(origin: string, logo: LogoMode = 'cid', c: EmailCopy = emailCopy) {
	const html = layout({
		origin,
		logo,
		preheader: c.signupText.split(/\r?\n/)[0],
		body: `${heading(escapeHtml(c.signupHeading), '')}
		<tr><td style="padding:0 32px 28px;font-family:${BODY_FONT};font-size:15px;line-height:24px;color:${INK};text-align:center;">
			<p style="margin:0;">${multiline(c.signupText)}</p>
		</td></tr>${actionButton(c.signupButtonLabel, c.signupButtonLink, origin)}`
	});
	const link = c.signupButtonLabel && c.signupButtonLink ? `\n\n${c.signupButtonLabel}: ${absolute(c.signupButtonLink, origin)}` : '';
	const text = `${c.signupHeading}\n\n${c.signupText}${link}\n\n${site.name}`;
	return { subject: `${c.signupSubject} — ${site.name}`, html, text };
}

export type SignInDetails = {
	name: string;
	link: string;
	minutes: number;
	/** login: signing in; setup / invite / add: confirming the address first. */
	purpose: 'login' | 'setup' | 'invite' | 'add';
};

/** The /admin sign-in email: a button with the one-time link. */
export function signInEmail(d: SignInDetails, origin: string, logo: LogoMode = 'cid') {
	const first = d.name.split(' ')[0] || 'there';
	const action = d.purpose === 'login' ? 'Sign in' : 'Confirm your email';
	const why =
		d.purpose === 'login'
			? 'Use this to sign in to the website’s admin.'
			: d.purpose === 'add'
				? 'Confirm this address to sign in to the website’s admin with it.'
				: 'Confirm your email to finish setting up your access to the website’s admin.';
	const html = layout({
		origin,
		logo,
		preheader: why,
		body: `${heading(`Hi ${escapeHtml(first)}`, escapeHtml(why))}
		<tr><td align="center" style="padding:0 32px 24px;">
			<a href="${escapeHtml(d.link)}" style="display:inline-block;background:${RED};color:#ffffff;font-family:${HEADING_FONT};font-weight:600;font-size:16px;text-decoration:none;padding:12px 32px;border-radius:8px;">${action}</a>
		</td></tr>
		<tr><td align="center" style="padding:0 32px 28px;font-family:${BODY_FONT};font-size:13px;line-height:20px;color:${MUTED};">Open it on the computer or phone you want to sign in on. It works once, for ${d.minutes} minutes. If you didn’t ask for this, you can ignore this email.</td></tr>`
	});
	const text = `Hi ${first},\n\n${why}\n\n${action}: ${d.link}\n\nOpen it on the computer or phone you want to sign in on. It works once, for ${d.minutes} minutes. If you didn’t ask for this, you can ignore this email.\n\n${site.name}`;
	const subject = d.purpose === 'login' ? `Sign in to the ${site.name} admin` : `Confirm your email for the ${site.name} admin`;
	return { subject, html, text };
}
