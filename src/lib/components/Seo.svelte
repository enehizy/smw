<script lang="ts">
	// Everything a page tells search engines and link previews: title, description, canonical
	// address, Open Graph / X cards and optional structured data. One per page, in place of <svelte:head>.
	import { page } from '$app/state';
	import { site } from '#lib/content.ts';
	import { SITE_URL, absoluteUrl, defaultShareImage, excerpt, jsonLdTag } from '#lib/seo.ts';

	let {
		title,
		description,
		image = '',
		imageAlt = '',
		type = 'website',
		data = undefined,
		noindex = false
	}: {
		/** Full <title>; pages usually pass "Page — Site name". */
		title: string;
		description: string;
		/** Photo for link previews; the site's share picture when empty. */
		image?: string;
		imageAlt?: string;
		type?: 'website' | 'article' | 'profile';
		/** schema.org data for this page (one object, or a list under @graph). */
		data?: object;
		noindex?: boolean;
	} = $props();

	const desc = $derived(excerpt(description, 170));
	const url = $derived(SITE_URL + page.url.pathname);
	const img = $derived(absoluteUrl(image || defaultShareImage()));
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={desc} />
	{#if noindex}
		<meta name="robots" content="noindex" />
	{:else}
		<link rel="canonical" href={url} />
	{/if}
	<meta property="og:site_name" content={site.name} />
	<meta property="og:type" content={type} />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={desc} />
	<meta property="og:url" content={url} />
	<meta property="og:image" content={img} />
	<meta property="og:image:alt" content={imageAlt || title} />
	<meta property="og:locale" content="en_GB" />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={desc} />
	<meta name="twitter:image" content={img} />
	{#if data}
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- built by jsonLdTag, which escapes `<` -->
		{@html jsonLdTag(data)}
	{/if}
</svelte:head>
