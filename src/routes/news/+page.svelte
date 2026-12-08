<script lang="ts">
	import { news, newsPage as page, site } from '#lib/content.ts';
	import PageHeading from '#lib/components/PageHeading.svelte';
	import NewsCard from '#lib/components/NewsCard.svelte';
	import Seo from '#lib/components/Seo.svelte';
</script>

<Seo title="{page.title} — {site.name}" description="{page.subtitle} {news.slice(0, 3).map((n) => n.title).join(' · ')}" />

<PageHeading title={page.title} subtitle={page.subtitle} />

<section class="section" aria-label="All news">
	<ul class="list">
		{#each news as item (item.slug)}
			<li><NewsCard {item} /></li>
		{/each}
	</ul>
</section>

<style>
	.list {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 24px;
		margin-block: 0;
		margin-inline: auto;
		padding: 0;
		list-style: none;
	}

	/* Figma (mobile): one column with a thin divider under each card. */
	@media (max-width: 1024px) {
		.list {
			grid-template-columns: 1fr;
		}

		.list li {
			display: flex;
			flex-direction: column;
			gap: 12px;
		}

		.list li::after {
			content: '';
			height: 1px;
			margin-inline: 8px;
			background: var(--line);
		}
	}
</style>
