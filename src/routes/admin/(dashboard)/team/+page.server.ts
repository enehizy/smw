import { fail } from '@sveltejs/kit';
import { adminPath } from '#lib/admin-host.ts';
import { getMember } from '#lib/server/admin-session.ts';
import { cancelInvite, createInvite, memberById, members, openInvites, removeEmail, removeMember, revokePasskeys } from '#lib/server/admin-team.ts';
import { emailSignInAvailable } from '#lib/server/email-login.ts';
import type { Actions, PageServerLoad } from './$types';

export const prerender = false;

const ago = (hours: number) => new Date(Date.now() - hours * 3600_000).toISOString();

// Sign-in is checked by the dashboard layout. ?demo (local only) shows a made-up team.
export const load: PageServerLoad = async ({ parent }) => {
	const { demo } = await parent();
	if (demo) {
		return {
			members: [
				{ id: 'demo', name: 'Demo', role: 'owner' as const, email: 'demo@example.com' as string | null, devices: 2, lastUsedAt: ago(0.2), passkeys: [] },
				{
					id: 'kemi',
					name: 'Kemi',
					role: 'editor' as const,
					email: 'kemi@example.com',
					devices: 1,
					lastUsedAt: ago(26),
					passkeys: [{ id: 'k1', createdAt: ago(24 * 30), lastUsedAt: ago(26) }]
				},
				{
					id: 'tunde',
					name: 'Tunde',
					role: 'editor' as const,
					email: null,
					devices: 3,
					lastUsedAt: ago(24 * 9),
					passkeys: [
						{ id: 't1', createdAt: ago(24 * 60), lastUsedAt: ago(24 * 9) },
						{ id: 't2', createdAt: ago(24 * 40), lastUsedAt: ago(24 * 20) },
						{ id: 't3', createdAt: ago(24 * 12) }
					]
				}
			],
			emailAvailable: true,
			invites: [
				{ token: 'demo', name: 'Ada', role: 'editor' as const, rekey: false, expiresAt: new Date(Date.now() + 17 * 3600_000).toISOString() }
			]
		};
	}
	return {
		members: (await members()).map((m) => ({
			id: m.id,
			name: m.name,
			role: m.role,
			email: m.email ?? null,
			devices: m.passkeys.length,
			lastUsedAt:
				[...m.passkeys.map((p) => p.lastUsedAt ?? p.createdAt), m.emailLastUsedAt ?? ''].sort().at(-1) || m.createdAt,
			// Only IDs and dates: enough for owners to tell an editor's passkeys apart and revoke one.
			passkeys: m.passkeys.map((p) => ({ id: p.id, createdAt: p.createdAt, lastUsedAt: p.lastUsedAt }))
		})),
		emailAvailable: emailSignInAvailable(),
		invites: (await openInvites()).map((i) => ({
			token: i.token,
			name: i.name,
			role: i.role ?? ('editor' as const),
			rekey: !!i.memberId,
			expiresAt: i.expiresAt
		}))
	};
};

/** Only owners invite people, remove editors and revoke editors' passkeys. */
async function owner(cookies: Parameters<typeof getMember>[0]) {
	const me = await getMember(cookies);
	return me?.role === 'owner' ? me : null;
}

export const actions: Actions = {
	invite: async ({ request, cookies, url }) => {
		const me = await owner(cookies);
		if (!me) return fail(403, { error: 'Only owners can invite people.' });
		const data = await request.formData();
		const name = String(data.get('name') ?? '').trim().slice(0, 60);
		const role = data.get('role') === 'owner' ? 'owner' : 'editor';
		if (!name) return fail(400, { error: 'Enter the name of the person you’re inviting.' });
		const invite = await createInvite(name, me.id, role);
		return { invited: { name, role, rekey: false, link: `${url.origin}${adminPath(`/admin/join/${invite.token}`, url.hostname)}` } };
	},
	/** A one-time link for an editor to sign in again (email or passkey), e.g. after theirs were revoked. */
	rekey: async ({ request, cookies, url }) => {
		const me = await owner(cookies);
		if (!me) return fail(403, { error: 'Only owners can send sign-in links.' });
		const member = await memberById(String((await request.formData()).get('id') ?? ''));
		if (!member || member.role !== 'editor') return fail(400, { error: 'That person isn’t an editor on the team.' });
		const invite = await createInvite(member.name, me.id, 'editor', member.id);
		return { invited: { name: member.name, role: 'editor', rekey: true, link: `${url.origin}${adminPath(`/admin/join/${invite.token}`, url.hostname)}` } };
	},
	revoke: async ({ request, cookies }) => {
		if (!(await owner(cookies))) return fail(403, { error: 'Only owners can revoke passkeys.' });
		const data = await request.formData();
		const passkey = String(data.get('passkey') ?? '');
		const revoked = await revokePasskeys(String(data.get('id') ?? ''), passkey || undefined);
		if (!revoked) return fail(400, { error: 'Only editors’ passkeys can be revoked.' });
		return {
			done: `${revoked === 1 ? 'Passkey' : `${revoked} passkeys`} revoked. Any device signed in with ${revoked === 1 ? 'it' : 'them'} is signed out.`
		};
	},
	/** Turns off email sign-in: your own (if you have a passkey), or an editor's (owners). */
	removeEmail: async ({ request, cookies }) => {
		const me = await getMember(cookies);
		if (!me) return fail(401, { error: 'Not signed in.' });
		const id = String((await request.formData()).get('id') ?? '');
		if (!(await removeEmail(id, me))) {
			return fail(400, {
				error: id === me.id ? 'Add a passkey first, so you can still sign in.' : 'Only owners can turn off an editor’s email sign-in.'
			});
		}
		return { done: 'Email sign-in turned off. Any device signed in by email is signed out.' };
	},
	cancel: async ({ request, cookies }) => {
		if (!(await owner(cookies))) return fail(403, { error: 'Only owners can cancel invites.' });
		await cancelInvite(String((await request.formData()).get('token') ?? ''));
		return { done: 'Invite cancelled.' };
	},
	remove: async ({ request, cookies }) => {
		if (!(await owner(cookies))) return fail(403, { error: 'Only owners can remove people.' });
		const removed = await removeMember(String((await request.formData()).get('id') ?? ''));
		return removed ? { done: 'Removed. Their passkeys no longer work.' } : fail(400, { error: 'That person can’t be removed.' });
	}
};
