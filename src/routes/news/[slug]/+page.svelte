<script lang="ts">
	import NewsArticle from '#lib/components/NewsArticle.svelte';
	import { site } from '#lib/content.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const article = $derived(data.article);
</script>

<svelte:head>
	<title>{article.title} — {site.name}</title>
	<meta name="description" content={article.summary} />
</svelte:head>

<NewsArticle {article} />
