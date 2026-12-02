import { defineEnvVars } from '@sveltejs/kit/env';

// Server-only settings for the contact form (see .env.example).
// All optional so the site still starts without them; the contact endpoint reports what's missing.
const optional = (value: string | undefined) => value?.trim() || undefined;

export const variables = defineEnvVars({
	RESEND_API_KEY: {
		schema: optional,
		description: 'Resend API key used to send contact-form e-mails.'
	},
	CONTACT_TO_EMAIL: {
		schema: optional,
		description: 'Address that receives contact-form messages.'
	},
	CONTACT_FROM_EMAIL: {
		schema: optional,
		description: 'Sender for contact-form e-mails. Defaults to Resend’s onboarding sender.'
	},
	RESEND_SEGMENT_ID: {
		schema: optional,
		description: 'Resend segment that collects Shop "Get notified" sign-ups (Resend → Audience → Segments).'
	},

	// Content manager at /admin (see .env.example). Optional so the site starts without them;
	// /admin explains what's missing.
	ADMIN_SETUP_CODE: {
		schema: optional,
		description: 'One-time code for setting up the first admin at /admin/setup (passkey sign-in).'
	},
	GITHUB_APP_ID: {
		schema: optional,
		description: 'App ID of the GitHub App that saves content-manager edits to the repo.'
	},
	UPSTASH_REDIS_REST_URL: {
		schema: optional,
		description: 'Upstash Redis REST URL. Stores the admin team and passkeys (required on Netlify).'
	},
	UPSTASH_REDIS_REST_TOKEN: {
		schema: optional,
		description: 'Upstash Redis REST token (the read-write one, not read-only).'
	},
	UMAMI_API_KEY: {
		schema: optional,
		description: 'Umami API key (Umami → Settings → API keys). Lets the admin Insights page read visitor stats.'
	},
	UMAMI_SHARE_URL: {
		schema: optional,
		description: 'Umami share link (website → Edit → Share URL). Shown on the admin Insights page on the free plan.'
	},
	UMAMI_API_URL: {
		schema: optional,
		description: 'Umami API address. Leave empty for Umami Cloud (https://api.umami.is/v1).'
	},
	GITHUB_APP_PRIVATE_KEY: {
		schema: optional,
		description:
			'Private key (.pem) of that GitHub App. Paste it as-is, with \\n for line breaks, or base64-encoded.'
	}
});
