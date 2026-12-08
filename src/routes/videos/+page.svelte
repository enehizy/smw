<script lang="ts">
	import { site, videosPage as page } from '#lib/content.ts';
	import PageHeading from '#lib/components/PageHeading.svelte';
	import VideoGrid from '#lib/components/VideoGrid.svelte';
	import Seo from '#lib/components/Seo.svelte';
</script>

<Seo title="{page.title} — {site.name}" description={page.description} />

<PageHeading
	title={page.title}
	subtitle={page.subtitle}
	back={page.backLabel ? { href: '/', label: page.backLabel } : undefined}
/>

<section class="section" aria-label="All videos">
	<VideoGrid />
</section>
