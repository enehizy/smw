import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { redis, redisConfigured } from './redis.ts';

// The admin team: who may sign in to /admin and their passkeys. Only *public* keys are stored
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

export type Member = {
	id: string;
	name: string;
	role: 'owner' | 'editor';
	createdAt: string;
	passkeys: Passkey[];
};

export type Invite = {
	/** Random token in the invite link. */
	token: string;
	name: string;
	createdBy: string;
	expiresAt: string;
	usedAt?: string;
};

type Team = { members: Member[]; invites: Invite[] };

const FILE = '.data/admin-team.json';
const KEY = 'admin-team';
const INVITE_HOURS = 24;

const useRedis = () => redisConfigured() && !import.meta.env.DEV;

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

export function addMember(member: Member) {
	return update((team) => {
		team.members.push(member);
	});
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

export function removeMember(id: string) {
	return update((team) => {
		const before = team.members.length;
		// The owner can't be removed (that would lock everyone out).
		team.members = team.members.filter((m) => m.id !== id || m.role === 'owner');
		return team.members.length < before;
	});
}

export function createInvite(name: string, createdBy: string) {
	return update((team) => {
		const invite: Invite = {
			token: randomBytes(24).toString('base64url'),
			name,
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

/** Marks an invite used, once. Returns false if it was already used or has expired. */
export function useInvite(token: string) {
	return update((team) => {
		const invite = team.invites.find((i) => i.token === token);
		if (!invite || invite.usedAt || Date.parse(invite.expiresAt) <= Date.now()) return false;
		invite.usedAt = new Date().toISOString();
		return true;
	});
}
