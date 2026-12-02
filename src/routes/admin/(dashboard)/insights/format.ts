// Number and date wording shared by the Insights dashboard's parts.

export const fmt = (n: number) => n.toLocaleString('en-GB');

export const monthName = (key: string) =>
	new Date(`${key}-01T00:00:00Z`).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export const dayName = (iso: string) =>
	new Date(`${iso}T00:00:00Z`).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

export const shortDay = (iso: string) =>
	new Date(`${iso}T00:00:00Z`).toLocaleString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export const percent = (n: number, total: number) => (total ? `${Math.round((n / total) * 100)}%` : '');

/** Change against the period before: "▲ 35%", "▼ 12%", "new", or null when both are 0. */
export function change(now: number, before: number) {
	if (!before) return now ? { text: 'new', up: true } : null;
	const pct = Math.round(((now - before) / before) * 100);
	if (!pct) return { text: '±0%', up: true };
	return { text: `${pct > 0 ? '▲' : '▼'} ${Math.abs(pct)}%`, up: pct > 0 };
}

let regions: Intl.DisplayNames | null = null;
try {
	regions = new Intl.DisplayNames(['en'], { type: 'region' });
} catch {
	regions = null;
}

/** "NG" → "Nigeria". */
export function country(code: string) {
	try {
		return regions?.of(code.toUpperCase()) ?? code;
	} catch {
		return code;
	}
}
