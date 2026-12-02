import { fail } from '@sveltejs/kit';
import { getMember } from '#lib/server/admin-session.ts';
import { cancelInvite, createInvite, members, openInvites, removeMember } from '#lib/server/admin-team.ts';
import type { Actions, PageServerLoad } from './$types';

export const prerender = false;

const ago = (hours: number) => new Date(Date.now() - hours * 3600_000).toISOString();

// Sign-in is checked by the dashboard layout. ?demo (local only) shows a made-up team.
export const load: PageServerLoad = async ({ parent }) => {
	const { demo } = await parent();
	if (demo) {
		return {
			members: [
				{ id: 'demo', name: 'Demo', role: 'owner' as const, devices: 2, lastUsedAt: ago(0.2) },
				{ id: 'kemi', name: 'Kemi', role: 'editor' as const, devices: 1, lastUsedAt: ago(26) },
				{ id: 'tunde', name: 'Tunde', role: 'editor' as const, devices: 3, lastUsedAt: ago(24 * 9) }
			],
			invites: [{ token: 'demo', name: 'Ada', expiresAt: new Date(Date.now() + 17 * 3600_000).toISOString() }]
		};
	}
	return {
		members: (await members()).map((m) => ({
			id: m.id,
			name: m.name,
			role: m.role,
			devices: m.passkeys.length,
			lastUsedAt: m.passkeys.map((p) => p.lastUsedAt ?? p.createdAt).sort().at(-1) ?? m.createdAt
		})),
		invites: (await openInvites()).map((i) => ({ token: i.token, name: i.name, expiresAt: i.expiresAt }))
	};
};

/** Only the owner invites and removes people. */
async function owner(cookies: Parameters<typeof getMember>[0]) {
	const me = await getMember(cookies);
	return me?.role === 'owner' ? me : null;
}

export const actions: Actions = {
	invite: async ({ request, cookies, url }) => {
		const me = await owner(cookies);
		if (!me) return fail(403, { error: 'Only the owner can invite people.' });
		const name = String((await request.formData()).get('name') ?? '').trim().slice(0, 60);
		if (!name) return fail(400, { error: 'Enter the name of the person you’re inviting.' });
		const invite = await createInvite(name, me.id);
		return { invited: { name, link: `${url.origin}/admin/join/${invite.token}` } };
	},
	cancel: async ({ request, cookies }) => {
		if (!(await owner(cookies))) return fail(403, { error: 'Only the owner can cancel invites.' });
		await cancelInvite(String((await request.formData()).get('token') ?? ''));
		return { done: 'Invite cancelled.' };
	},
	remove: async ({ request, cookies }) => {
		if (!(await owner(cookies))) return fail(403, { error: 'Only the owner can remove people.' });
		const removed = await removeMember(String((await request.formData()).get('id') ?? ''));
		return removed ? { done: 'Removed. Their passkeys no longer work.' } : fail(400, { error: 'That person can’t be removed.' });
	}
};
