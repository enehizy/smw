// Visitor statistics. Page views and clicks go to the site's own counter (/api/track, shown on
// the admin Insights page) and, while it is still switched on, to Umami.
//
// Clicks are tracked from the markup: an element with data-umami-event="Listen" and details such
// as data-umami-event-release="Anaconda" is counted when clicked (see `trackClicks`). `track()`
// is for things that happen in code, such as a form that was sent.

type Umami = { track: (event: string, data?: Record<string, string>) => void };

function send(body: Record<string, unknown>) {
	if (import.meta.env.DEV) return;
	try {
		const json = JSON.stringify(body);
		// sendBeacon survives the page closing (e.g. a click that opens Spotify).
		if (!navigator.sendBeacon?.('/api/track', json)) {
			fetch('/api/track', { method: 'POST', body: json, keepalive: true }).catch(() => {});
		}
	} catch {
		// Statistics must never break the site.
	}
}

/** One page view. Pass the referrer and campaign only for the first page of a visit. */
export function pageview(path: string, referrer = '', utm = '') {
	send({ type: 'view', path, referrer, utm });
}

export function track(event: string, data?: Record<string, string>) {
	send({ type: 'event', name: event, data });
	try {
		(globalThis as { umami?: Umami }).umami?.track(event, data);
	} catch {
		// as above
	}
}

/** Counts clicks on elements marked with data-umami-event (Umami counts them on its own). */
export function trackClicks() {
	const onClick = (e: MouseEvent) => {
		const el = (e.target as Element | null)?.closest?.('[data-umami-event]');
		if (!(el instanceof HTMLElement)) return;
		const data: Record<string, string> = {};
		for (const [k, v] of Object.entries(el.dataset)) {
			const m = /^umamiEvent(.+)$/.exec(k);
			if (m && v) data[m[1].charAt(0).toLowerCase() + m[1].slice(1)] = v;
		}
		send({ type: 'event', name: el.dataset.umamiEvent, data });
	};
	document.addEventListener('click', onClick, { capture: true });
	return () => document.removeEventListener('click', onClick, { capture: true });
}
