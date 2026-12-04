import { activity, type Activity } from '#lib/server/admin-activity.ts';
import type { PageServerLoad } from './$types';

export const prerender = false;

const ago = (hours: number) => new Date(Date.now() - hours * 3600_000).toISOString();

// Sign-in is checked by the dashboard layout. ?demo (local only) shows made-up activity.
export const load: PageServerLoad = async ({ parent }) => {
	const { demo } = await parent();
	if (demo) {
		const entries: Activity[] = [
			{
				at: ago(0.3), memberId: 'kemi', name: 'Kemi', action: 'edited', item: 'Big Slesh', area: 'Artists',
				changes: [
					{ field: 'Portrait photo', kind: 'changed', before: '/images/artist-portrait.webp', after: '/images/big-slesh.webp' },
					{ field: 'Short bio', kind: 'changed', before: 'Afrobeats star from Benin City.', after: 'Afrobeats and highlife star from Benin City, Edo State.' },
					{ field: 'Biography', kind: 'changed', excerpt: true, before: '…signed to SMW in 2021 and released his debut EP the same year…', after: '…signed to SMW in 2021, released his debut EP that year and toured Europe in 2025…' },
					{ field: 'Social links › Instagram', kind: 'added', after: 'https://instagram.com/bigslesh' }
				],
				pictures: [{ file: '1000380046.jpg', change: 'added' }],
				cms: '/admin/cms#/collections/artists/entries/big-slesh', site: '/artists/big-slesh'
			},
			{
				at: ago(0.6), memberId: 'kemi', name: 'Kemi', action: 'edited', item: 'Big Slesh', area: 'Artists',
				changes: [{ field: 'Position', kind: 'changed', before: '3', after: '1' }], pictures: [],
				cms: '/admin/cms#/collections/artists/entries/big-slesh', site: '/artists/big-slesh'
			},
			{
				at: ago(3), memberId: 'demo', name: 'Demo', action: 'edited', item: 'Home page', area: 'Pages',
				changes: [
					{ field: 'Hero heading', kind: 'changed', before: 'Home of the hits', after: 'The sound of Benin City' },
					{ field: 'Slides', kind: 'changed', before: '3 entries', after: '4 entries', listAdded: ['Love World'], listRemoved: [] },
					{ field: 'Featured artists', kind: 'reordered' }
				],
				pictures: [], cms: '/admin/cms#/collections/pages/entries/home', site: '/'
			},
			{
				at: ago(4), memberId: 'tunde', name: 'Tunde', action: 'added', item: 'Love World', area: 'Music', changes: [],
				snapshot: [{ field: 'Title', value: 'Love World' }, { field: 'Artist(s)', value: 'Big Slesh' }, { field: 'Release date', value: '2026-12-12' }, { field: 'Listen link', value: 'https://slesh.lnk.to/loveworld' }],
				pictures: [{ file: 'love-world.jpg', change: 'added' }], cms: '/admin/cms#/collections/releases/entries/love-world', site: '/music/releases'
			},
			{
				at: ago(27), memberId: 'kemi', name: 'Kemi', action: 'deleted', item: 'Old tour dates', area: 'News & Updates', changes: [],
				snapshot: [{ field: 'Headline', value: 'Old tour dates' }, { field: 'Date', value: '2025-03-01' }], pictures: [{ file: 'tour.jpg', change: 'removed' }]
			},
			...[30, 52, 75, 98, 120, 150, 170, 200, 230, 260, 290, 300].map((h, i): Activity => ({
				at: ago(h),
				memberId: ['kemi', 'tunde', 'demo'][i % 3],
				name: ['Kemi', 'Tunde', 'Demo'][i % 3],
				action: 'edited',
				item: ['Love World', 'Home page', 'Tlo', 'Contact page', 'Brand partnerships'][i % 5],
				area: ['Music', 'Pages', 'Artists', 'Pages', 'Services'][i % 5],
				changes: [{ field: 'Short summary', kind: 'changed', before: 'Out now everywhere.', after: 'Out now on all platforms.' }],
				pictures: []
			})),
			{ at: ago(24 * 5), memberId: 'tunde', name: 'Tunde', action: 'edited', item: 'Big Slesh', area: 'Artists', changes: [{ field: 'Home page photo', kind: 'changed' }], pictures: [] },
			{
				at: ago(30), memberId: 'tunde', name: 'Tunde', action: 'edited', item: 'Contact form', area: 'Site settings',
				changes: [{ field: 'Subjects', kind: 'changed', before: '5 items', after: '6 items' }], pictures: [],
				cms: '/admin/cms#/collections/settings/entries/contact-form', site: '/contact'
			}
		];
		return { entries };
	}
	return { entries: await activity() };
};
