import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import config from '#lib/server/cms/config.yml?raw';
import { redis, useLiveRedis } from './redis.ts';

// Activity log for /admin: every save in the content manager, one line per item it touched, with
// who made it, when, what kind of change it was and which fields changed (before → after for
// short text). Recorded by the GitHub proxy (/admin/github) as each commit succeeds.
// Kept in Upstash Redis on the live site (newest first, capped), and in .data/ locally so trying
// the CMS on localhost never adds to the live log.

export type Action = 'added' | 'edited' | 'deleted';

export type FieldChange = {
	field: string;
	kind: 'changed' | 'added' | 'removed' | 'reordered';
	before?: string;
	after?: string;
	/** before/after are the changed part of a longer text, with a little around it. */
	excerpt?: boolean;
	/** For lists: the entries added and removed, by name. */
	listAdded?: string[];
	listRemoved?: string[];
};

export type Activity = {
	at: string;
	memberId: string;
	name: string;
	action: Action;
	/** What was saved, e.g. Big Slesh, Home page, or a picture's file name. */
	item: string;
	/** Where it lives in the CMS, e.g. Artists, Pages, Pictures. */
	area: string;
	changes: FieldChange[];
	/** For a new or deleted item: its main details, so the line says what it was. */
	snapshot?: { field: string; value: string }[];
	/** Pictures uploaded or removed in the same save. */
	pictures: { file: string; change: 'added' | 'removed' }[];
	cms?: string;
	site?: string;
	commit?: string;
};

const KEY = 'admin-activity';
const FILE = '.data/admin-activity.json';
const KEEP = 1000;

// ---------------------------------------------------------------------------------------------
// Names from the CMS config, so the log uses the words editors see in the CMS.

type Collection = { name: string; label: string; folder?: string; fields: Map<string, string> };
type FileEntry = { collection: Collection; name: string; label: string; fields: Map<string, string> };
type Names = { folders: Collection[]; files: Map<string, FileEntry> };
let names: Names | null = null;

const unquote = (v: string) => v.trim().replace(/^(['"])(.*)\1$/, '$2');

function readNames(): Names {
	const folders: Collection[] = [];
	const files = new Map<string, FileEntry>();
	let collection: Collection | null = null;
	let file: { name: string; label: string; fields: Map<string, string> } | null = null;
	let pendingField = '';
	for (const line of config.split('\n')) {
		let m;
		if ((m = line.match(/^ {2}- name: (.+)$/))) {
			collection = { name: unquote(m[1]), label: '', fields: new Map() };
			file = null;
		} else if (collection && (m = line.match(/^ {4}label: (.+)$/))) collection.label = unquote(m[1]);
		else if (collection && (m = line.match(/^ {4}folder: (.+)$/))) {
			collection.folder = unquote(m[1]).replace(/\/$/, '');
			folders.push(collection);
		} else if (collection && (m = line.match(/^ {6}- name: (.+)$/)) && !collection.folder) {
			file = { name: unquote(m[1]), label: '', fields: new Map() };
		} else if (file && !file.label && (m = line.match(/^ {8}label: (.+)$/))) file.label = unquote(m[1]);
		else if (collection && file && (m = line.match(/^ {8}file: (.+)$/))) {
			files.set(unquote(m[1]), { collection, ...file });
		} else if ((m = line.match(/- \{ ?name: ([\w-]+), label: ([^,}]+)/))) {
			const fields = file?.fields ?? collection?.fields;
			if (fields && !fields.has(m[1])) fields.set(m[1], unquote(m[2]));
		} else if ((m = line.match(/^\s+- name: ([\w-]+)$/))) pendingField = m[1];
		else if (pendingField && (m = line.match(/^\s+label: (.+)$/))) {
			const fields = file?.fields ?? collection?.fields;
			if (fields && !fields.has(pendingField)) fields.set(pendingField, unquote(m[1]));
			pendingField = '';
		}
	}
	return { folders, files };
}

/** The CMS collection (and single file) a content path belongs to. */
function locate(path: string) {
	names ??= readNames();
	const file = names.files.get(path);
	if (file) return { collection: file.collection, file, slug: file.name, fields: file.fields };
	for (const collection of names.folders) {
		if (path.startsWith(`${collection.folder}/`)) {
			const slug = path.slice(collection.folder!.length + 1).replace(/\.[^.]+$/, '');
			return { collection, file: null, slug, fields: collection.fields };
		}
	}
	return null;
}

// Where each kind of content shows on the website.
const FOLDER_PAGES: Record<string, (slug: string) => string> = {
	news: (s) => `/news/${s}`,
	artists: (s) => `/artists/${s}`,
	services: (s) => `/services/${s}`,
	releases: () => '/music/releases',
	videos: () => '/videos',
	merch: () => '/shop',
	team: () => '/about'
};
const FILE_PAGES: Record<string, string> = {
	home: '/',
	about: '/about',
	music: '/music',
	releases: '/music/releases',
	videos: '/videos',
	artists: '/artists',
	news: '/news',
	contact: '/contact',
	shop: '/shop',
	site: '/',
	'contact-form': '/contact'
};

// ---------------------------------------------------------------------------------------------
// What changed between two versions of a content file.

const humanize = (key: string) => key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
const short = (v: unknown) => typeof v === 'string' && v.length <= 160 && !v.includes('\n');
/** Picture paths read better as their file name (field changes keep the path, for thumbnails). */
const shown = (v: unknown) => (typeof v === 'string' && /^\/images\/.+\.\w+$/.test(v) ? (v.split('/').pop() as string) : (v as string));
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const empty = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A list entry's name: its title, name, label or platform, else its text. */
function entryName(v: unknown): string {
	if (typeof v === 'string') return shown(v).slice(0, 80);
	if (isObject(v)) {
		const named = ['title', 'name', 'label', 'heading', 'platform', 'subject'].map((k) => v[k]).find((x) => typeof x === 'string' && x);
		if (named) return (named as string).slice(0, 80);
		const text = Object.values(v).find((x) => typeof x === 'string' && x);
		if (text) return shown(text).slice(0, 80);
	}
	return 'an entry';
}

/** The part of a long text that changed, with up to `around` characters either side. */
function excerpts(before: string, after: string, around = 50) {
	let start = 0;
	while (start < before.length && start < after.length && before[start] === after[start]) start++;
	let endB = before.length;
	let endA = after.length;
	while (endB > start && endA > start && before[endB - 1] === after[endA - 1]) endB--, endA--;
	const from = Math.max(0, start - around);
	const cut = (text: string, end: string | number) => {
		const to = Math.min(text.length, Number(end) + around);
		let part = text.slice(from, to);
		if (part.length > 320) part = `${part.slice(0, 150)} … ${part.slice(-150)}`;
		return `${from > 0 ? '…' : ''}${part.replace(/\s+/g, ' ').trim()}${to < text.length ? '…' : ''}`;
	};
	return { before: cut(before, endB), after: cut(after, endA) };
}

function compare(before: unknown, after: unknown, label: string, out: FieldChange[], depth = 0) {
	if (same(before, after)) return;
	if (empty(before)) return void out.push({ field: label, kind: 'added', ...(short(after) ? { after: after as string } : {}) });
	if (empty(after)) return void out.push({ field: label, kind: 'removed', ...(short(before) ? { before: before as string } : {}) });
	if (depth < 1 && isObject(before) && isObject(after)) {
		for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
			compare(before[key], after[key], `${label} › ${humanize(key)}`, out, depth + 1);
		}
		return;
	}
	if (Array.isArray(before) && Array.isArray(after)) {
		const was = before.map((x) => JSON.stringify(x));
		const now = after.map((x) => JSON.stringify(x));
		const listAdded = after.filter((_, i) => !was.includes(now[i])).map(entryName);
		const listRemoved = before.filter((_, i) => !now.includes(was[i])).map(entryName);
		if (!listAdded.length && !listRemoved.length) return void out.push({ field: label, kind: 'reordered' });
		// The same number added as removed: entries were edited in place.
		return void out.push({
			field: label,
			kind: 'changed',
			before: `${before.length} ${before.length === 1 ? 'entry' : 'entries'}`,
			after: `${after.length} ${after.length === 1 ? 'entry' : 'entries'}`,
			listAdded: listAdded.slice(0, 8),
			listRemoved: listRemoved.slice(0, 8)
		});
	}
	if (short(before) && short(after)) return void out.push({ field: label, kind: 'changed', before: before as string, after: after as string });
	if (typeof before === 'string' && typeof after === 'string') {
		return void out.push({ field: label, kind: 'changed', excerpt: true, ...excerpts(before, after) });
	}
	out.push({ field: label, kind: 'changed' });
}

/** The main details of a new or deleted item: its short text fields, in the CMS's order. */
function snapshot(data: Record<string, unknown>, labels: Map<string, string>) {
	const out: { field: string; value: string }[] = [];
	for (const [key, value] of Object.entries(data)) {
		if (out.length >= 6) break;
		if (short(value) && value) out.push({ field: labels.get(key) ?? humanize(key), value: shown(value) });
		else if (Array.isArray(value) && value.length) {
			out.push({ field: labels.get(key) ?? humanize(key), value: value.map(entryName).slice(0, 5).join(', ') });
		}
	}
	return out;
}

function fieldChanges(before: Record<string, unknown>, after: Record<string, unknown>, labels: Map<string, string>) {
	const out: FieldChange[] = [];
	for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
		compare(before[key], after[key], labels.get(key) ?? humanize(key), out);
	}
	return out.slice(0, 20);
}

const parse = (text: string | null) => {
	try {
		const value = text ? JSON.parse(text) : null;
		return isObject(value) ? value : null;
	} catch {
		return null;
	}
};

const titleOf = (data: Record<string, unknown> | null) =>
	[data?.name, data?.title, data?.heading].find((v) => typeof v === 'string' && v.trim()) as string | undefined;

const isPicture = (path: string) => path.startsWith('static/');
const fileName = (path: string) => path.split('/').pop() ?? path;

/**
 * Turns one CMS save into log lines: one per content item it touched, with the pictures of that
 * save attached to the first (a save of pictures alone is one line of its own).
 * `before` reads a file as it was before the save (null when it didn't exist).
 */
export async function describeSave(save: {
	memberId: string;
	name: string;
	at: string;
	commit?: string;
	added: { path: string; contents: string }[];
	deleted: string[];
	before: (path: string) => Promise<string | null>;
}): Promise<Activity[]> {
	const pictures = [
		...save.added.filter((a) => isPicture(a.path)).map((a) => ({ file: fileName(a.path), change: 'added' as const })),
		...save.deleted.filter(isPicture).map((p) => ({ file: fileName(p), change: 'removed' as const }))
	];
	const content = [
		...save.added.filter((a) => !isPicture(a.path)).map((a) => ({ path: a.path, contents: a.contents as string | null })),
		...save.deleted.filter((p) => !isPicture(p)).map((path) => ({ path, contents: null }))
	];
	const base = { at: save.at, memberId: save.memberId, name: save.name, commit: save.commit };

	const lines = await Promise.all(
		content.slice(0, 10).map(async ({ path, contents }): Promise<Activity> => {
			const place = locate(path);
			const after = contents === null ? null : parse(Buffer.from(contents, 'base64').toString('utf8'));
			const before = parse(await save.before(path).catch(() => null));
			const action: Action = contents === null ? 'deleted' : before ? 'edited' : 'added';
			const slug = place?.slug ?? fileName(path);
			const item = place?.file?.label ?? titleOf(after) ?? titleOf(before) ?? slug;
			const site = place
				? place.file
					? FILE_PAGES[place.file.name]
					: FOLDER_PAGES[place.collection.name]?.(slug)
				: undefined;
			return {
				...base,
				action,
				item,
				area: place?.collection.label ?? 'Other',
				changes: action === 'edited' && after && before ? fieldChanges(before, after, place?.fields ?? new Map()) : [],
				...(action !== 'edited' && (after ?? before) ? { snapshot: snapshot((after ?? before)!, place?.fields ?? new Map()) } : {}),
				pictures: [],
				...(place && action !== 'deleted'
					? { cms: `/admin/cms#/collections/${place.collection.name}/entries/${slug}`, ...(site ? { site } : {}) }
					: {})
			};
		})
	);

	if (lines.length) lines[0].pictures = pictures;
	else if (pictures.length) {
		const added = pictures.filter((p) => p.change === 'added');
		lines.push({
			...base,
			action: added.length ? 'added' : 'deleted',
			item: pictures.length === 1 ? pictures[0].file : `${pictures.length} pictures`,
			area: 'Pictures',
			changes: [],
			pictures
		});
	}
	return lines;
}

// ---------------------------------------------------------------------------------------------
// Storage.

async function readFileLog(): Promise<Activity[]> {
	try {
		return JSON.parse(await readFile(FILE, 'utf8')) as Activity[];
	} catch {
		return [];
	}
}

let queue: Promise<unknown> = Promise.resolve();

/** Adds lines from one save (listed in the save's order; the log stays newest first). */
export async function recordActivity(lines: Activity[]) {
	if (!lines.length) return;
	const newestFirst = [...lines].reverse();
	if (useLiveRedis()) {
		await redis(['LPUSH', KEY, ...lines.map((l) => JSON.stringify(l))]);
		await redis(['LTRIM', KEY, 0, KEEP - 1]);
		return;
	}
	const run = queue.then(async () => {
		const log = [...newestFirst, ...(await readFileLog())].slice(0, KEEP);
		await mkdir(dirname(FILE), { recursive: true });
		await writeFile(`${FILE}.tmp`, JSON.stringify(log, null, 2));
		await rename(`${FILE}.tmp`, FILE);
	});
	queue = run.catch(() => undefined);
	return run;
}

/** Lines saved before the log recorded actions and fields (just a summary and places). */
type OldLine = { summary: string; places: { label: string; change: string }[] };

function upgrade(line: Activity | (Omit<Activity, keyof OldLine | 'action' | 'item' | 'area' | 'changes' | 'pictures'> & OldLine)): Activity {
	if (!('summary' in line)) return line;
	const { summary, places, ...rest } = line;
	const verb = summary.split(' ')[0];
	const first = places.find((p) => !p.label.startsWith('Picture:'));
	return {
		...rest,
		action: verb === 'Create' ? 'added' : verb === 'Delete' ? 'deleted' : 'edited',
		item: summary.match(/“(.+?)”/)?.[1] ?? summary,
		area: first?.label.split(' › ')[0] ?? 'Pictures',
		changes: [],
		pictures: places
			.filter((p) => p.label.startsWith('Picture:'))
			.map((p) => ({ file: p.label.slice('Picture: '.length), change: p.change === 'uploaded' ? 'added' : 'removed' }))
	};
}

/** Newest first. */
export async function activity(limit = 300): Promise<Activity[]> {
	const lines = useLiveRedis()
		? (await redis<string[]>(['LRANGE', KEY, 0, limit - 1])).map((r) => JSON.parse(r))
		: (await readFileLog()).slice(0, limit);
	return lines.map(upgrade);
}
