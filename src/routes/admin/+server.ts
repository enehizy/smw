import { redirect } from '@sveltejs/kit';
import { getMember } from '#lib/server/admin-session.ts';
import { site } from '#lib/content.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

const SVELTIA = 'https://unpkg.com/@sveltia/cms@0.273.1/dist/sveltia-cms.js';

// Sveltia CMS signs in by itself from this stored account. The key is a placeholder: every GitHub
// request goes through /admin/github, which checks the session cookie and adds the real key there.
// When the editor signs out inside the CMS, Sveltia clears the account; end the session too.
const bootstrap = `
	try {
		localStorage.setItem('sveltia-cms.user', JSON.stringify({ backendName: 'github', token: 'server-proxy' }));
		const setItem = Storage.prototype.setItem;
		Storage.prototype.setItem = function (key, value) {
			setItem.call(this, key, value);
			if (key === 'sveltia-cms.user' && value === '{}') location.href = '/admin/logout';
		};
	} catch {}
`;

const escape = (value: string) =>
	value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Our own loading screen, shown at once and faded out when Sveltia's editor has drawn its UI
// (it renders straight into the page, so its buttons show up in the document). The time limit
// makes sure the splash can never hide an error or sign-in screen for long.
const splashStyle = `
	#smw-splash {
		--bg: #f7f7f7; --ink: #121212; --muted: #5c5c5c; --track: #e2e2e2;
		position: fixed; inset: 0; z-index: 2147483647;
		display: grid; place-content: center; justify-items: center; gap: 20px;
		background: var(--bg); color: var(--ink);
		font: 500 15px/1.4 'Inter', system-ui, sans-serif; text-align: center;
		transition: opacity 0.35s ease, visibility 0.35s;
	}
	@media (prefers-color-scheme: dark) {
		#smw-splash { --bg: #121212; --ink: #f3f3f3; --muted: #a3a3a3; --track: #2c2c2c; }
	}
	#smw-splash.done { opacity: 0; visibility: hidden; }
	#smw-splash img { width: 88px; height: 88px; object-fit: contain; }
	#smw-splash strong { font: 600 20px/1.3 'Montserrat', system-ui, sans-serif; }
	#smw-splash p { margin: 0; color: var(--muted); }
	#smw-splash .spin {
		width: 32px; height: 32px; border-radius: 50%;
		border: 3px solid var(--track); border-top-color: #b71c2c;
		animation: smw-spin 0.8s linear infinite;
	}
	@keyframes smw-spin { to { transform: rotate(360deg); } }
	@media (prefers-reduced-motion: reduce) { #smw-splash .spin { animation-duration: 2.4s; } }
`;

// A small way back to the team page (invites, passkeys, sign out): the CMS has no menu slot for
// our own links, so it floats in the bottom-left corner, out of the way of the editor's buttons.
const teamLinkStyle = `
	#smw-team {
		--bg: #ffffff; --ink: #121212; --line: #e2e2e2;
		position: fixed; left: 16px; bottom: 16px; z-index: 1000;
		display: inline-flex; align-items: center; gap: 6px;
		padding: 7px 12px 7px 10px; border: 1px solid var(--line); border-radius: 999px;
		background: var(--bg); color: var(--ink); text-decoration: none;
		font: 600 12px/16px 'Montserrat', system-ui, sans-serif; letter-spacing: 0.02em;
		box-shadow: 0 4px 16px rgb(0 0 0 / 0.08);
		transition: border-color 0.15s ease, color 0.15s ease;
	}
	@media (prefers-color-scheme: dark) {
		#smw-team { --bg: #1e1e1e; --ink: #f3f3f3; --line: #333333; }
	}
	:root[data-theme='light'] #smw-team { --bg: #ffffff; --ink: #121212; --line: #e2e2e2; }
	:root[data-theme='dark'] #smw-team { --bg: #1e1e1e; --ink: #f3f3f3; --line: #333333; }
	#smw-team:hover, #smw-team:focus-visible { border-color: #b71c2c; color: #b71c2c; }
	#smw-team svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2;
		stroke-linecap: round; stroke-linejoin: round; }
	@media print { #smw-team { display: none; } }
`;

const teamLink = `
	<a id="smw-team" href="/admin/team" title="Team access, passkeys and sign out">
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0m1-9a3 3 0 1 0 0-6m2 15a6 6 0 0 0-3.5-5.4" /></svg>
		Team
	</a>
`;

const splashScript = `
	(() => {
		const splash = document.getElementById('smw-splash');
		const hide = () => {
			observer.disconnect();
			clearTimeout(limit);
			splash.classList.add('done');
			setTimeout(() => splash.remove(), 400);
		};
		const ready = () =>
			[...document.querySelectorAll('button')].filter((b) => !splash.contains(b)).length >= 6;
		const observer = new MutationObserver(() => ready() && hide());
		observer.observe(document.body, { childList: true, subtree: true });
		const limit = setTimeout(hide, 15000);
	})();
`;

// Live preview: for every entry type Sveltia shows our component in its preview panel. It frames
// /admin/preview/<key>, where the site's real pages draw the unsaved entry, and posts the draft
// there on every change. `createClass` and `h` (React) are provided by Sveltia. Image paths are
// swapped for URLs Sveltia can serve, so newly uploaded pictures show before they are saved.
// Sveltia looks templates up by file name for page/settings files and by collection name
// otherwise; some names are both (news, releases…), so the key comes from the entry itself.
const previewScript = `
	const { CMS, createClass, h } = window;
	const fileCollections = ['pages', 'settings'];
	const names = ['news', 'releases', 'videos', 'merch', 'artists', 'team', 'services',
		'home', 'about', 'music', 'contact', 'shop', 'site', 'contact-form', 'emails', 'errors'];
	const image = /\\.(avif|gif|jpe?g|png|svg|webp)$/i;

	const keyOf = (entry) => {
		const collection = entry.get('collection');
		if (!fileCollections.includes(collection)) return collection;
		const file = String(entry.get('path') || '').split('/').pop().replace(/\\.json$/, '');
		return collection + '/' + file;
	};

	const withAssets = (value, getAsset) => {
		if (Array.isArray(value)) return value.map((v) => withAssets(v, getAsset));
		if (value && typeof value === 'object') {
			return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withAssets(v, getAsset)]));
		}
		if (typeof value === 'string' && image.test(value)) {
			const asset = getAsset(value);
			if (asset) return String(asset.url || asset);
		}
		return value;
	};

	// The CMS's own light/dark setting, so the preview matches what the editor is looking at.
	const cmsTheme = () =>
		document.documentElement.dataset.theme ||
		(matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

	const Preview = createClass({
		componentDidMount() {
			this.onMessage = (e) => {
				if (e.source === this.frame?.contentWindow && e.data?.type === 'smw-preview-ready') this.send();
			};
			this.props.window.addEventListener('message', this.onMessage);
			this.themeWatch = new MutationObserver(() => this.send());
			this.themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
		},
		componentDidUpdate() {
			this.send();
		},
		componentWillUnmount() {
			this.props.window.removeEventListener('message', this.onMessage);
			this.themeWatch?.disconnect();
		},
		send() {
			const win = this.frame?.contentWindow;
			if (!win) return;
			const { entry, getAsset } = this.props;
			const raw = entry.get('data');
			const data = withAssets(raw?.toJS ? raw.toJS() : { ...(raw ?? {}) }, getAsset);
			win.postMessage({ type: 'smw-preview', slug: entry.get('slug') || '', data, theme: cmsTheme() }, location.origin);
		},
		render() {
			return h('iframe', {
				ref: (el) => { this.frame = el; },
				src: '/admin/preview/' + keyOf(this.props.entry),
				title: 'Live preview',
				style: { display: 'block', width: '100%', height: '100vh', border: 0 }
			});
		}
	});

	if (CMS && createClass && h) for (const name of names) CMS.registerPreviewTemplate(name, Preview);
`;

const page = `<!doctype html>
<html lang="en">
	<head>
		<meta charset="utf-8" />
		<meta name="viewport" content="width=device-width, initial-scale=1" />
		<meta name="robots" content="noindex" />
		<title>SMW Content Manager</title>
		<link rel="icon" href="${escape(site.logo)}" />
		<link rel="preconnect" href="https://fonts.googleapis.com" />
		<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
		<link href="https://fonts.googleapis.com/css2?family=Inter:wght@500&family=Montserrat:wght@600&display=swap" rel="stylesheet" />
		<link href="/admin/config.yml" type="application/yaml" rel="cms-config-url" />
		<style>${splashStyle}${teamLinkStyle}</style>
		<script>${bootstrap}</script>
		<script src="${SVELTIA}" type="module"></script>
		<script type="module">${previewScript}</script>
		<script type="module" src="/admin/framing-field.js"></script>
	</head>
	<body>
		<div id="smw-splash" role="status" aria-live="polite">
			<img src="${escape(site.logo)}" alt="" />
			<strong>${escape(site.name)}</strong>
			<div class="spin" aria-hidden="true"></div>
			<p>Loading content manager…</p>
		</div>
		<script>${splashScript}</script>
		${teamLink}
	</body>
</html>`;

export const GET: RequestHandler = async ({ cookies }) => {
	if (!(await getMember(cookies))) redirect(303, '/admin/login');

	return new Response(page, {
		headers: {
			'Content-Type': 'text/html; charset=utf-8',
			'Cache-Control': 'no-store',
			'X-Robots-Tag': 'noindex'
		}
	});
};
