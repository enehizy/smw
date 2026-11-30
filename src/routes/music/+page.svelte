<script lang="ts">
	import { musicPage, releases, site } from '#lib/content.ts';
	import PageHeading from '#lib/components/PageHeading.svelte';
	import ReleaseGrid from '#lib/components/ReleaseGrid.svelte';
	import VideoGrid from '#lib/components/VideoGrid.svelte';
</script>

<svelte:head>
	<title>{musicPage.title} — {site.name}</title>
	<meta name="description" content={musicPage.description} />
</svelte:head>

<PageHeading
	title={musicPage.title}
	subtitle={musicPage.subtitle}
	back={musicPage.backLabel ? { href: '/', label: musicPage.backLabel } : undefined}
/>

<section class="section stack" aria-labelledby="music-heading">
	<h2 id="music-heading" class="section-heading">{musicPage.musicHeading}</h2>
	<ReleaseGrid {releases} />
</section>

<section class="section stack" aria-labelledby="videos-heading">
	<h2 id="videos-heading" class="section-heading">{musicPage.videosHeading}</h2>
	<VideoGrid />
</section>
