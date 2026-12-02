import { merch, releases, videos } from '#lib/content.ts';
import type { Day } from '#lib/insights.ts';

// Made-up statistics for trying the Insights page on your own computer (localhost), where
// visits are never counted: /admin/insights?demo. Never used on the live site.

/** Repeatable pseudo-random numbers, so the demo looks the same on every reload. */
function random(seed: number) {
	return () => {
		seed = (seed * 1664525 + 1013904223) % 4294967296;
		return seed / 4294967296;
	};
}

const pick = <T>(rand: () => number, items: [T, number][]) => {
	let r = rand() * items.reduce((n, [, w]) => n + w, 0);
	for (const [item, w] of items) if ((r -= w) <= 0) return item;
	return items[0][0];
};

export function demoDays(dates: string[]): Day[] {
	const rand = random(7);
	const songs = releases.slice(0, 8).map((r, i) => [r.title, 8 - i] as [string, number]);
	const clips = videos.slice(0, 6).map((v, i) => [v.title, 6 - i] as [string, number]);
	const items = merch.slice(0, 4).map((m) => [m.name, 1] as [string, number]);
	const platforms: [string, number][] = [['Spotify', 9], ['Apple Music', 5], ['Audiomack', 4], ['Boomplay', 3], ['YouTube Music', 2], ['All platforms', 3]];
	const pages: [string, number][] = [['/', 10], ['/music', 7], ['/artists', 5], ['/artists/big-slesh', 4], ['/news', 3], ['/about', 2], ['/contact', 2], ['/shop', 2]];
	const sources: [string, number][] = [['Instagram', 8], ['WhatsApp', 4], ['Google', 4], ['TikTok', 3], ['X (Twitter)', 2], ['YouTube', 2], ['Facebook', 1]];
	const countries: [string, number][] = [['NG', 12], ['ZA', 6], ['GB', 3], ['US', 3], ['GH', 2], ['KE', 1]];
	const devices: [string, number][] = [['Mobile', 8], ['Desktop', 3], ['Tablet', 1]];
	const subjects: [string, number][] = [['Bookings', 4], ['Features', 3], ['Press', 1], ['Other', 1]];

	return dates.map((date, i) => {
		const weekend = [0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay());
		const growth = 0.6 + (i / dates.length) * 0.8; // traffic grows over time
		const spike = i % 41 === 30 ? 3 : 1; // the odd release-day spike
		const visitors = Math.round((20 + rand() * 25) * growth * spike * (weekend ? 1.3 : 1));
		const fields: Record<string, number> = {};
		const add = (k: string, n = 1) => (fields[k] = (fields[k] ?? 0) + n);
		add('pv', 0);
		for (let v = 0; v < visitors; v++) {
			const views = 1 + Math.floor(rand() * 3);
			for (let p = 0; p < views; p++) {
				add('pv');
				add(`page:${pick(rand, pages)}`);
				add(`country:${pick(rand, countries)}`);
				add(`device:${pick(rand, devices)}`);
			}
			if (rand() < 0.55) add(`ref:${pick(rand, sources)}`);
			if (songs.length && rand() < 0.35) {
				const song = pick(rand, songs);
				const platform = pick(rand, platforms);
				add('e:Listen');
				add(`p:Listen:release:${song}`);
				add(`p:Listen:platform:${platform}`);
				add(`x:Listen:${song}|${platform}`);
			}
			if (clips.length && rand() < 0.2) {
				add('e:Video play');
				add(`p:Video play:video:${pick(rand, clips)}`);
			}
			if (rand() < 0.03) {
				add('e:Enquiry');
				add(`p:Enquiry:subject:${pick(rand, subjects)}`);
			}
			if (rand() < 0.04) {
				const social = pick(rand, [['Instagram', 3], ['YouTube', 2], ['X', 1]] as [string, number][]);
				add('e:Social click');
				add(`p:Social click:platform:${social}`);
			}
			if (rand() < 0.02) add('e:Call click');
			if (items.length && rand() < 0.02) {
				add('e:Merch click');
				add(`p:Merch click:item:${pick(rand, items)}`);
			}
			if (rand() < 0.01) add('e:Launch sign-up');
		}
		return { date, visitors, fields };
	});
}
