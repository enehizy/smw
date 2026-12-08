<script lang="ts">
	import { releases, releasesPage as page, site } from '#lib/content.ts';
	import PageHeading from '#lib/components/PageHeading.svelte';
	import ReleaseGrid from '#lib/components/ReleaseGrid.svelte';
	import Seo from '#lib/components/Seo.svelte';
</script>

<Seo title="{page.title} — {site.name}" description={page.description} />

<PageHeading
	title={page.title}
	subtitle={page.subtitle}
	back={page.backLabel ? { href: '/', label: page.backLabel } : undefined}
/>

<section class="section" aria-label="All releases">
	<ReleaseGrid {releases} />
</section>
