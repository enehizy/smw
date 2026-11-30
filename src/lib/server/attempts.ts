// Best-effort brake on repeated failures (wrong setup code, unknown passkey), per IP address,
// kept in memory for this server instance. A store shared between instances is needed for a
// hard guarantee on serverless hosts.
const WINDOW_MS = 15 * 60_000;
const MAX_FAILURES = 10;
const failures = new Map<string, { count: number; since: number }>();

export function tooManyAttempts(key: string) {
	const entry = failures.get(key);
	if (!entry || Date.now() - entry.since > WINDOW_MS) return false;
	return entry.count >= MAX_FAILURES;
}

export function recordFailure(key: string) {
	const entry = failures.get(key);
	if (!entry || Date.now() - entry.since > WINDOW_MS) failures.set(key, { count: 1, since: Date.now() });
	else entry.count += 1;
}
