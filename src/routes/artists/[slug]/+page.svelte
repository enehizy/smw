<script lang="ts">
	import { artists, artistsPage as page, byArtist, forArtist, frameStyle, releases, site, videos } from '#lib/content.ts';
	import PageHeading from '#lib/components/PageHeading.svelte';
	import ReleaseGrid from '#lib/components/ReleaseGrid.svelte';
	import VideoGrid from '#lib/components/VideoGrid.svelte';
	import ArtistCard from '#lib/components/ArtistCard.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import type { PageProps } from './$types';
	import Seo from '#lib/components/Seo.svelte';
	import { SITE_URL, absoluteUrl, excerpt, profileLinks } from '#lib/seo.ts';

	let { data }: PageProps = $props();
	const artist = $derived(data.artist);
	const songs = $derived(byArtist(releases, artist));
	const clips = $derived(byArtist(videos, artist));
	const others = $derived(artists.filter((a) => a.slug !== artist.slug));
	const artistData = $derived({
		'@type': 'MusicGroup',
		name: artist.name,
		url: `${SITE_URL}/artists/${artist.slug}`,
		image: absoluteUrl(artist.portrait),
		description: excerpt(artist.html, 300),
		sameAs: profileLinks(artist.socials),
		genre: 'Afrobeats',
		track: songs.map((r) => ({ '@type': 'MusicRecording', name: r.title, byArtist: r.artists, ...(r.link ? { url: r.link } : {}) }))
	});
</script>

<Seo
	title="{artist.name} — {site.name}"
	description={excerpt(artist.html) || `${artist.name} on ${site.name}: biography, songs and videos.`}
	image={artist.banner || artist.portrait}
	imageAlt={artist.name}
	type="profile"
	data={artistData}
/>

<PageHeading title={page.title} subtitle={artist.name} back={{ href: '/artists', label: page.backLabel }} />

<!-- Figma (Prototype → ARTISTS, artist page): photo with name and socials, bio, songs, videos, see also. -->
<section class="profile-wrap" aria-label={artist.name}>
	<div class="profile">
		<div class="hero">
			<img src={artist.portrait} alt={artist.name} width="500" height="760" style={frameStyle(artist.portraitFraming)} />
			<div class="name-bar">
				<h2>{artist.name.toUpperCase()}</h2>
				{#if artist.socials.length}
					<ul class="socials">
						{#each artist.socials as s (s.name)}
							<li>
								<a href={s.href} target="_blank" rel="noopener noreferrer" aria-label="{artist.name} on {s.name}">
									<Icon name={s.icon} />
								</a>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		</div>
		{#if artist.html.trim()}
			<!-- Markdown from the CMS, written by trusted editors. -->
			<div class="bio body-text">{@html artist.html}</div>
		{/if}
	</div>
</section>

{#if songs.length}
	<section class="section stack" aria-labelledby="songs-heading">
		<h2 id="songs-heading" class="block-heading">{forArtist(page.songsHeading, artist)}</h2>
		<ReleaseGrid releases={songs} />
	</section>
{/if}

{#if clips.length}
	<section class="section stack" aria-labelledby="videos-heading">
		<h2 id="videos-heading" class="block-heading">{forArtist(page.videosHeading, artist)}</h2>
		<VideoGrid videos={clips} />
	</section>
{/if}

{#if others.length}
	<section class="section stack" aria-labelledby="see-also-heading">
		<h2 id="see-also-heading" class="block-heading">{page.seeAlsoHeading}</h2>
		<ul class="others">
			{#each others as other (other.slug)}
				<li><ArtistCard artist={other} size="small" /></li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	.profile-wrap {
		padding: 32px var(--gutter);
	}


	.profile {
		display: grid;
		grid-template-columns: 500fr 692fr;
		align-items: center;
		gap: 48px;
		max-width: var(--content);
		margin-inline: auto;
	}

	.hero {
		position: relative;
		overflow: hidden;
		aspect-ratio: 500 / 760;
		background: var(--dark);
	}

	.hero img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	/* Translucent band with a background blur, as on the artist cards. */
	.name-bar {
		position: absolute;
		inset: auto 0 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 16px;
		padding: 24px;
		background: rgb(0 0 0 / 0.3);
		backdrop-filter: blur(20px);
		-webkit-backdrop-filter: blur(20px);
		color: var(--on-dark);
	}

	.name-bar h2 {
		font-family: var(--font-display);
		font-weight: 400;
		font-size: clamp(36px, 3.9vw, 56px);
		line-height: 1.07;
		letter-spacing: 0.1em;
		text-align: center;
	}

	.socials {
		display: flex;
		gap: 24px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.socials a {
		display: grid;
		color: var(--on-dark);
		transition: color 0.15s ease;
	}

	.socials a:hover {
		color: var(--red-text);
	}

	.bio {
		display: flex;
		flex-direction: column;
		gap: 24px;
	}

	.block-heading {
		font-family: var(--font-heading);
		font-weight: 600;
		font-size: 24px;
		line-height: 32px;
		letter-spacing: -0.01em;
	}

	.others {
		display: grid;
		/* Two per row, filling the width (as in the design). */
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 16px;
		margin-block: 0; /* keep the page's centring (margin-inline: auto) */
		padding: 0;
		list-style: none;
	}

	@media (max-width: 900px) {
		.profile {
			grid-template-columns: 1fr;
		}

		.hero {
			aspect-ratio: 4 / 5;
			max-width: 520px;
			width: 100%;
			justify-self: center;
		}
	}

	/* Phones: the photo runs edge to edge (as in the design); the bio keeps the page padding. */
	@media (max-width: 600px) {
		.profile-wrap {
			padding: 20px 0 8px;
		}

		.profile {
			gap: 32px;
		}

		.hero {
			max-width: none;
			aspect-ratio: 440 / 756;
		}

		.bio {
			padding-inline: var(--gutter);
		}

		.others {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
