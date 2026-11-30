<script lang="ts">
	import { releases, releasesPage as page, site } from '#lib/content.ts';
	import PageHeading from '#lib/components/PageHeading.svelte';
	import ReleaseGrid from '#lib/components/ReleaseGrid.svelte';
</script>

<svelte:head>
	<title>{page.title} — {site.name}</title>
	<meta name="description" content={page.description} />
</svelte:head>

<PageHeading
	title={page.title}
	subtitle={page.subtitle}
	back={page.backLabel ? { href: '/', label: page.backLabel } : undefined}
/>

<section class="section" aria-label="All releases">
	<ReleaseGrid {releases} />
</section>
