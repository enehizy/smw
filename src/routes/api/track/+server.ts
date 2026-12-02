import { text } from '@sveltejs/kit';
import { deviceOf, isBot, recordEvent, recordView, sourceOf, statsConfigured } from '#lib/server/stats.ts';
import type { RequestHandler } from './$types';

// Receives page views and clicks from the site (src/lib/analytics.ts) for the admin Insights page.
// Always answers 204, so a problem here never shows to visitors.

export const prerender = false;

/** Visitor's country code from the host: Netlify, then Cloudflare and Vercel. */
function countryOf(headers: Headers) {
	const nf = headers.get('x-nf-geo');
	if (nf) {
		try {
			const geo = JSON.parse(Buffer.from(nf, 'base64').toString('utf8'));
			if (geo?.country?.code) return String(geo.country.code).toUpperCase();
		} catch {
			// fall through to the other headers
		}
	}
	return (headers.get('x-country') ?? headers.get('cf-ipcountry') ?? headers.get('x-vercel-ip-country') ?? '').toUpperCase();
}

export const POST: RequestHandler = async ({ request, url, getClientAddress }) => {
	const done = new Response(null, { status: 204 });
	const ua = request.headers.get('user-agent') ?? '';
	if (!statsConfigured() || import.meta.env.DEV || isBot(ua)) return done;

	let body: Record<string, unknown>;
	try {
		// Sent with navigator.sendBeacon as plain text (no CORS preflight), so parse it ourselves.
		body = JSON.parse(await request.text());
	} catch {
		return done;
	}

	try {
		if (body.type === 'view') {
			const path = String(body.path ?? '');
			if (!path.startsWith('/') || /^\/(admin|api)(\/|$)/.test(path)) return done;
			let ip = '';
			try {
				ip = getClientAddress();
			} catch {
				ip = request.headers.get('x-nf-client-connection-ip') ?? '';
			}
			await recordView({
				path: path.split(/[?#]/)[0].replace(/(.)\/$/, '$1'),
				source: sourceOf(String(body.referrer ?? ''), String(body.utm ?? ''), url.hostname),
				country: countryOf(request.headers),
				device: deviceOf(ua),
				ip,
				ua
			});
		} else if (body.type === 'event' && typeof body.name === 'string') {
			const data = body.data && typeof body.data === 'object' ? (body.data as Record<string, unknown>) : {};
			await recordEvent(body.name, data);
		}
	} catch (err) {
		console.error('Stats:', (err as Error).message);
	}
	return done;
};

// Anything else (e.g. a browser opening the address) gets a plain answer.
export const GET: RequestHandler = () => text('', { status: 405 });
