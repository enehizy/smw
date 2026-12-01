import { redis, redisConfigured } from './redis.ts';

// Brake on repeated failures (wrong setup code, unknown passkey), per IP address: 10 failures
// within 15 minutes of the first one block further tries until the window ends. Counted in
// Upstash Redis so every serverless instance shares the count; in memory when Redis isn't set
// up (local development).
const WINDOW_SECONDS = 15 * 60;
const MAX_FAILURES = 10;
const failures = new Map<string, { count: number; since: number }>();

const redisKey = (key: string) => `admin-attempts:${key}`;

// Count and start the window in one step, so a counter can never be left without an expiry.
const COUNT = "local n = redis.call('INCR', KEYS[1]) if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end return n";

export async function tooManyAttempts(key: string) {
	if (redisConfigured()) return Number((await redis<string | null>(['GET', redisKey(key)])) ?? 0) >= MAX_FAILURES;
	const entry = failures.get(key);
	if (!entry || Date.now() - entry.since > WINDOW_SECONDS * 1000) return false;
	return entry.count >= MAX_FAILURES;
}

export async function recordFailure(key: string) {
	if (redisConfigured()) {
		await redis(['EVAL', COUNT, 1, redisKey(key), WINDOW_SECONDS]);
		return;
	}
	const entry = failures.get(key);
	if (!entry || Date.now() - entry.since > WINDOW_SECONDS * 1000) failures.set(key, { count: 1, since: Date.now() });
	else entry.count += 1;
}
