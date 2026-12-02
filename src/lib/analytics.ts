// Custom events for visitor statistics (Umami). Clicks on links and buttons are tracked with
// data-umami-event attributes in the markup; this is for things that happen in code, such as a
// form that was sent. Does nothing when statistics are off or blocked.

type Umami = { track: (event: string, data?: Record<string, string>) => void };

export function track(event: string, data?: Record<string, string>) {
	try {
		(globalThis as { umami?: Umami }).umami?.track(event, data);
	} catch {
		// Statistics must never break the site.
	}
}
