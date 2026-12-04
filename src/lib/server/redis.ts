import { UPSTASH_REDIS_REST_TOKEN, UPSTASH_REDIS_REST_URL } from '$app/env/private';

// Upstash Redis over its REST API (plain HTTPS, so it works in Netlify's serverless functions).
// Holds the admin team (passkey public keys, invites) and the sign-in attempt counters.
// Without the two UPSTASH_ settings, callers fall back to local storage for development.

export const redisConfigured = () => !!UPSTASH_REDIS_REST_URL && !!UPSTASH_REDIS_REST_TOKEN;

/**
 * Admin sign-in data (team, email checks, attempt counters) goes to Redis only on the live site.
 * Local development never touches it, even with the Upstash settings in .env, so trying things on
 * localhost can't change the real team: it uses .data/ and memory instead.
 */
export const useLiveRedis = () => redisConfigured() && !import.meta.env.DEV;

/** Runs one Redis command, e.g. redis(['GET', 'key']). */
export async function redis<T = unknown>(command: (string | number)[]): Promise<T> {
	const res = await fetch((UPSTASH_REDIS_REST_URL ?? '').replace(/\/$/, ''), {
		method: 'POST',
		headers: { Authorization: `Bearer ${UPSTASH_REDIS_REST_TOKEN}`, 'Content-Type': 'application/json' },
		body: JSON.stringify(command)
	});
	const body = (await res.json().catch(() => null)) as { result?: T; error?: string } | null;
	if (!res.ok || !body || body.error) {
		throw new Error(`Upstash ${command[0]} failed: ${body?.error ?? res.status}`);
	}
	return body.result as T;
}

/** Runs several commands in one request; each result is null where that command failed. */
export async function redisPipeline<T = unknown>(commands: (string | number)[][]): Promise<(T | null)[]> {
	if (!commands.length) return [];
	const res = await fetch(`${(UPSTASH_REDIS_REST_URL ?? '').replace(/\/$/, '')}/pipeline`, {
		method: 'POST',
		headers: { Authorization: `Bearer ${UPSTASH_REDIS_REST_TOKEN}`, 'Content-Type': 'application/json' },
		body: JSON.stringify(commands)
	});
	const body = (await res.json().catch(() => null)) as { result?: T; error?: string }[] | null;
	if (!res.ok || !Array.isArray(body)) throw new Error(`Upstash pipeline failed: ${res.status}`);
	return body.map((r) => (r && !r.error ? (r.result as T) : null));
}
