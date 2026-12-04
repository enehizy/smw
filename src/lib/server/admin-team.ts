import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { redis, useLiveRedis } from './redis.ts';

// The admin team: who may sign in to /admin, their sign-in emails and their passkeys. Only *public* keys are stored
// (a passkey's private key never leaves the person's device), so this list holds no secrets.
//
// Storage: Upstash Redis (one JSON value under KEY) when UPSTASH_REDIS_REST_URL/TOKEN are set,
// which is required on Netlify, whose functions have no lasting disk. Without them (local
// development) it is a JSON file outside the repo (.data/, git-ignored).
// Local development always uses the file, even with the Upstash settings in .env: passkeys only
// work on the address they were made on, so the live team's passkeys can't sign in on localhost.

export type Passkey = {
	/** Credential ID (base64url). */
	id: string;
	/** COSE public key (base64url). */
	publicKey: string;
	counter: number;
	transports?: string[];
	createdAt: string;
	lastUsedAt?: string;
};

export type Role = 'owner' | 'editor';

export type Member = {
	id: string;
	name: string;
	role: Role;
	createdAt: string;
	passkeys: Passkey[];
	/** Verified address for email sign-in, the default way in (a one-time link or code). */
	email?: string;
	emailLastUsedAt?: string;
};

export type Invite = {
	/** Random token in the invite link. */
	token: string;
	name: string;
	/** The role they join with. Older invites have none: editor. */
	role?: Role;
	/** Set when the link gives an existing member a new passkey instead of adding someone. */
	memberId?: string;
	createdBy: string;
	expiresAt: string;
	usedAt?: string;
};

type Team = { members: Member[]; invites: Invite[] };

const FILE = '.data/admin-team.json';
const KEY = 'admin-team';
const INVITE_HOURS = 24;

const useRedis = useLiveRedis;

/**
 * Missing data is an empty team. Unreadable data is an error, never an empty team: an empty
 * team would reopen /admin/setup.
 */
function parse(raw: string | null): Team {
	if (!raw) return { members: [], invites: [] };
	const team = JSON.parse(raw) as Partial<Team>;
	return { members: team.members ?? [], invites: team.invites ?? [] };
}

async function readRaw(): Promise<string | null> {
	if (useRedis()) return redis<string | null>(['GET', KEY]);
	try {
		return await readFile(FILE, 'utf8');
	} catch (e) {
		if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
		throw e;
	}
}

async function load(): Promise<Team> {
	return parse(await readRaw());
}

// Save only if nobody else saved since we read (compare-and-set in one Redis step), else retry.
// Several serverless instances can run at once, so this is what keeps two changes (or two uses
// of one invite) from overwriting each other.
const COMPARE_AND_SET =
	"local cur = redis.call('GET', KEYS[1]) or '' " +
	"if cur == ARGV[1] then redis.call('SET', KEYS[1], ARGV[2]) return 1 end return 0";

async function updateRedis<T>(change: (team: Team) => T): Promise<T> {
	for (let attempt = 0; attempt < 8; attempt++) {
		const raw = await readRaw();
		const team = parse(raw);
		const result = change(team);
		const saved = await redis<number>(['EVAL', COMPARE_AND_SET, 1, KEY, raw ?? '', JSON.stringify(team)]);
		if (saved === 1) return result;
	}
	throw new Error('The admin team is busy. Please try again.');
}

// Local file: writes go through a queue so two requests can't overwrite each other's changes.
let queue: Promise<unknown> = Promise.resolve();
function updateFile<T>(change: (team: Team) => T): Promise<T> {
	const run = queue.then(async () => {
		const team = await load();
		const result = change(team);
		await mkdir(dirname(FILE), { recursive: true });
		await writeFile(`${FILE}.tmp`, JSON.stringify(team, null, 2));
		await rename(`${FILE}.tmp`, FILE);
		return result;
	});
	queue = run.catch(() => undefined);
	return run;
}

function update<T>(change: (team: Team) => T): Promise<T> {
	return useRedis() ? updateRedis(change) : updateFile(change);
}

export const newId = () => randomBytes(16).toString('base64url');

export async function members() {
	return (await load()).members;
}

export async function memberById(id: string) {
	return (await load()).members.find((m) => m.id === id) ?? null;
}

export async function hasMembers() {
	return (await load()).members.length > 0;
}

/** The member and passkey a credential ID belongs to. */
export async function findPasskey(credentialId: string) {
	for (const member of (await load()).members) {
		const passkey = member.passkeys.find((p) => p.id === credentialId);
		if (passkey) return { member, passkey };
	}
	return null;
}

export function addPasskey(memberId: string, passkey: Passkey) {
	return update((team) => {
		team.members.find((m) => m.id === memberId)?.passkeys.push(passkey);
	});
}

export function touchPasskey(credentialId: string, counter: number) {
	return update((team) => {
		for (const m of team.members) {
			const p = m.passkeys.find((x) => x.id === credentialId);
			if (p) {
				p.counter = counter;
				p.lastUsedAt = new Date().toISOString();
			}
		}
	});
}

/**
 * Revokes passkeys of an editor (one by ID, or all when passkeyId is omitted). Owners' passkeys
 * can't be revoked by someone else. Returns how many were revoked.
 */
export function revokePasskeys(memberId: string, passkeyId?: string) {
	return update((team) => {
		const member = team.members.find((m) => m.id === memberId);
		if (!member || member.role !== 'editor') return 0;
		const before = member.passkeys.length;
		member.passkeys = passkeyId ? member.passkeys.filter((p) => p.id !== passkeyId) : [];
		return before - member.passkeys.length;
	});
}

export function removeMember(id: string) {
	return update((team) => {
		const before = team.members.length;
		// The owner can't be removed (that would lock everyone out).
		team.members = team.members.filter((m) => m.id !== id || m.role === 'owner');
		return team.members.length < before;
	});
}

export function createInvite(name: string, createdBy: string, role: Role = 'editor', memberId?: string) {
	return update((team) => {
		const invite: Invite = {
			token: randomBytes(24).toString('base64url'),
			name,
			role,
			...(memberId ? { memberId } : {}),
			createdBy,
			expiresAt: new Date(Date.now() + INVITE_HOURS * 3600_000).toISOString()
		};
		team.invites = team.invites.filter((i) => !i.usedAt && Date.parse(i.expiresAt) > Date.now());
		team.invites.push(invite);
		return invite;
	});
}

/** Invites that are still open (not used, not expired). */
export async function openInvites() {
	return (await load()).invites.filter((i) => !i.usedAt && Date.parse(i.expiresAt) > Date.now());
}

export async function openInvite(token: string) {
	return (await openInvites()).find((i) => i.token === token) ?? null;
}

export function cancelInvite(token: string) {
	return update((team) => {
		team.invites = team.invites.filter((i) => i.token !== token);
	});
}

/** A way to sign in: a verified email address, or a passkey. */
export type Credential = { passkey: Passkey } | { email: string };

/** The address as stored and compared: trimmed, lower case. */
export const normalEmail = (email: string) => email.trim().toLowerCase();

export async function memberByEmail(email: string) {
	const wanted = normalEmail(email);
	return (await load()).members.find((m) => m.email === wanted) ?? null;
}

/** Someone other than memberId already signs in with this address. */
const emailTaken = (team: Team, email: string, memberId?: string) =>
	team.members.some((m) => m.email === email && m.id !== memberId);

function addCredential(team: Team, member: Member, credential: Credential) {
	if ('passkey' in credential) {
		member.passkeys.push(credential.passkey);
		return true;
	}
	const email = normalEmail(credential.email);
	if (emailTaken(team, email, member.id)) return false;
	member.email = email;
	member.emailLastUsedAt = new Date().toISOString();
	return true;
}

/** Adds the first owner, unless someone set up the team first. Returns false if they did. */
export function addFirstOwner(id: string, name: string, credential: Credential) {
	return update((team) => {
		if (team.members.length) return false;
		const member: Member = { id, name, role: 'owner', createdAt: new Date().toISOString(), passkeys: [] };
		team.members.push(member);
		return addCredential(team, member, credential);
	});
}

/** Sets (or changes) a member's sign-in email. Returns false if another member already uses it. */
export function setEmail(memberId: string, email: string) {
	return update((team) => {
		const member = team.members.find((m) => m.id === memberId);
		return member ? addCredential(team, member, { email }) : false;
	});
}

export function touchEmail(memberId: string) {
	return update((team) => {
		const member = team.members.find((m) => m.id === memberId);
		if (member) member.emailLastUsedAt = new Date().toISOString();
	});
}

/**
 * Turns off email sign-in, which signs out every device signed in by email. Allowed for
 * yourself when you still have a passkey (so you can't lock yourself out), and for owners
 * on an editor. Returns whether it was turned off.
 */
export function removeEmail(memberId: string, by: Member) {
	return update((team) => {
		const member = team.members.find((m) => m.id === memberId);
		if (!member?.email) return false;
		const self = member.id === by.id;
		if (self ? !member.passkeys.length : by.role !== 'owner' || member.role !== 'editor') return false;
		delete member.email;
		delete member.emailLastUsedAt;
		return true;
	});
}

/**
 * Uses an invite, once: adds the new member with the invite's role, or for a sign-in link
 * gives the existing member a new way in. Returns the member's ID, or null if the invite was
 * already used, has expired, its member has since been removed, or the email is someone else's.
 * One save, so it can't half-happen.
 */
export function useInvite(token: string, newMemberId: string, credential: Credential) {
	return update((team) => {
		const invite = team.invites.find((i) => i.token === token);
		if (!invite || invite.usedAt || Date.parse(invite.expiresAt) <= Date.now()) return null;
		let member = invite.memberId ? team.members.find((m) => m.id === invite.memberId) : undefined;
		if (invite.memberId && !member) return null;
		const isNew = !member;
		member ??= {
			id: newMemberId,
			name: invite.name,
			role: invite.role ?? 'editor',
			createdAt: new Date().toISOString(),
			passkeys: []
		};
		if (!addCredential(team, member, credential)) return null;
		if (isNew) team.members.push(member);
		invite.usedAt = new Date().toISOString();
		return member.id;
	});
}
