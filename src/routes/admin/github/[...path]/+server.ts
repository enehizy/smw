import { error, json, redirect } from '@sveltejs/kit';
import { requireMember } from '#lib/server/admin-session.ts';
import { installationToken, REPO_NAME, REPO_OWNER } from '#lib/server/github-app.ts';
import { describeSave, recordActivity } from '#lib/server/admin-activity.ts';
import type { Member } from '#lib/server/admin-team.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

// GitHub proxy for the content manager. The CMS (configured with api_root = /admin/github) sends
// REST calls to /admin/github/api/v3/* and GraphQL to /admin/github/api/graphql. This forwards them
// to GitHub with a short-lived GitHub App key, so no GitHub key ever reaches the browser.
// Saves (GraphQL createCommitOnBranch) are noted in the activity log with who made them, and the
// commit message gets an "Edited-by:" line so the repository's history names them too.

const API = 'https://api.github.com';
const REPO_PATH = `/repos/${REPO_OWNER}/${REPO_NAME}`;

// Sveltia asks GitHub who is signed in; an App key has no user, so answer for the shared editor login.
const EDITOR = {
	id: 1,
	login: 'smw-editor',
	name: 'SMW Editor',
	email: null,
	avatar_url: '',
	html_url: '',
	type: 'User'
};

const FORWARD_REQUEST_HEADERS = ['accept', 'content-type', 'if-none-match', 'if-modified-since'];
const FORWARD_RESPONSE_HEADERS = [
	'content-type',
	'etag',
	'last-modified',
	'link',
	'retry-after',
	'x-ratelimit-limit',
	'x-ratelimit-remaining',
	'x-ratelimit-reset'
];

type CommitInput = {
	expectedHeadOid?: string;
	fileChanges?: { additions?: { path: string; contents: string }[]; deletions?: { path: string }[] };
	message?: { headline?: string; body?: string };
};

/** A CMS save: the GraphQL request body with the editor named in the commit, and what to log. */
function readCommit(raw: ArrayBuffer, member: Member) {
	let body: { query?: string; variables?: { input?: CommitInput } };
	try {
		body = JSON.parse(new TextDecoder().decode(raw));
	} catch {
		return null;
	}
	const input = body.variables?.input;
	if (!body.query?.includes('createCommitOnBranch') || !input?.message) return null;
	const trailer = `Edited-by: ${member.name.replace(/[\r\n]/g, ' ')}`;
	input.message.body = input.message.body ? `${input.message.body}\n\n${trailer}` : trailer;
	return {
		body: JSON.stringify(body),
		parent: input.expectedHeadOid,
		added: input.fileChanges?.additions ?? [],
		deleted: (input.fileChanges?.deletions ?? []).map((d) => d.path)
	};
}

/** A file's text as it was at `ref` (before the save), or null if it didn't exist then. */
async function fileAt(path: string, ref: string | undefined, token: string) {
	if (!ref) return null;
	const res = await fetch(`${API}${REPO_PATH}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${ref}`, {
		headers: {
			Authorization: `token ${token}`,
			Accept: 'application/vnd.github.raw',
			'User-Agent': 'smw-content-manager',
			'X-GitHub-Api-Version': '2022-11-28'
		}
	});
	return res.ok ? res.text() : null;
}

const handler: RequestHandler = async ({ cookies, params, request, url }) => {
	const path = `/${params.path}`;

	// Links like "view on GitHub" are built from api_root; send those to github.com.
	if (!path.startsWith('/api/')) redirect(302, `https://github.com${path}${url.search}`, { external: true });

	const member = await requireMember(cookies);

	let target: string;
	if (path === '/api/graphql') {
		target = `${API}/graphql`;
	} else if (path.startsWith('/api/v3/')) {
		const rest = path.slice('/api/v3'.length);
		if (rest === '/user') return json(EDITOR);
		if (rest !== '/rate_limit' && rest !== REPO_PATH && !rest.startsWith(`${REPO_PATH}/`)) {
			error(403, 'Only this site’s repository can be accessed.');
		}
		target = `${API}${rest}${url.search}`;
	} else {
		error(404, 'Not found.');
	}

	const token = await installationToken();
	const headers = new Headers({
		Authorization: `token ${token}`,
		'User-Agent': 'smw-content-manager',
		'X-GitHub-Api-Version': '2022-11-28'
	});
	for (const name of FORWARD_REQUEST_HEADERS) {
		const value = request.headers.get(name);
		if (value) headers.set(name, value);
	}

	const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
	const raw = hasBody ? await request.arrayBuffer() : undefined;
	const commit = raw && path === '/api/graphql' ? readCommit(raw, member) : null;
	const res = await fetch(target, {
		method: request.method,
		headers,
		body: commit?.body ?? raw
	});

	const out = new Headers({ 'Cache-Control': 'no-store' });
	for (const name of FORWARD_RESPONSE_HEADERS) {
		const value = res.headers.get(name);
		// Keep pagination links pointing at this proxy.
		if (value) out.set(name, name === 'link' ? value.replaceAll(API, `${url.origin}/admin/github/api/v3`) : value);
	}

	// An App key can't report the signed-in user's permissions; editors are allowed to save.
	if (request.method === 'GET' && path === `/api/v3${REPO_PATH}` && res.ok) {
		const repo = await res.json();
		repo.permissions = { admin: false, maintain: false, push: true, triage: false, pull: true };
		return json(repo, { headers: out });
	}

	if (commit && res.ok) {
		const text = await res.text();
		try {
			const saved = JSON.parse(text)?.data?.createCommitOnBranch?.commit;
			if (saved) {
				const lines = await describeSave({
					at: saved.committedDate ?? new Date().toISOString(),
					memberId: member.id,
					name: member.name,
					commit: saved.oid,
					added: commit.added,
					deleted: commit.deleted,
					before: (p) => fileAt(p, commit.parent, token)
				});
				await recordActivity(lines);
			}
		} catch (e) {
			// The save itself worked; a missing log line mustn't turn it into an error.
			console.error('Activity log: could not record a save', e);
		}
		return new Response(text, { status: res.status, headers: out });
	}

	return new Response(res.body, { status: res.status, headers: out });
};

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
