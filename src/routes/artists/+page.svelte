<script lang="ts">
	import { artists, artistsPage as page, site } from '#lib/content.ts';
	import PageHeading from '#lib/components/PageHeading.svelte';
	import ArtistCard from '#lib/components/ArtistCard.svelte';
	import Seo from '#lib/components/Seo.svelte';
</script>

<Seo
	title="{page.title} — {site.name}"
	description="{page.subtitle} Meet the artists of {site.name}: {artists.map((a) => a.name).join(', ')}."
/>

<PageHeading title={page.title} subtitle={page.subtitle} />

<!-- Figma (Prototype → ARTISTS): every artist on the label as a card linking to their page. -->
<section class="section stack" aria-labelledby="artists-heading">
	<h2 id="artists-heading" class="list-heading">{page.listHeading}</h2>
	<ul class="cards">
		{#each artists as artist (artist.slug)}
			<li><ArtistCard {artist} /></li>
		{/each}
	</ul>
</section>

<style>
	.list-heading {
		font-family: var(--font-heading);
		font-weight: 600;
		font-size: 24px;
		line-height: 32px;
		letter-spacing: -0.01em;
	}

	.cards {
		display: grid;
		/* One card per row on phones, two filling the width from tablet up. */
		grid-template-columns: minmax(0, 1fr);
		gap: 24px;
		margin-block: 0; /* keep the page's centring (margin-inline: auto) */
		padding: 0;
		list-style: none;
	}

	@media (min-width: 700px) {
		.cards {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
