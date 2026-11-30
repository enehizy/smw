import { error } from '@sveltejs/kit';
import { artists } from '#lib/content.ts';
import type { EntryGenerator, PageLoad } from './$types';

export const load: PageLoad = ({ params }) => {
	const artist = artists.find((a) => a.slug === params.slug);
	if (!artist) error(404, 'Artist not found');
	return { artist };
};

export const entries: EntryGenerator = () => artists.map((a) => ({ slug: a.slug }));
