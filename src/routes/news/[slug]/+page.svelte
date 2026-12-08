<script lang="ts">
	import NewsArticle from '#lib/components/NewsArticle.svelte';
	import { site } from '#lib/content.ts';
	import type { PageProps } from './$types';
	import Seo from '#lib/components/Seo.svelte';
	import { SITE_URL, absoluteUrl, excerpt, organizationData } from '#lib/seo.ts';

	let { data }: PageProps = $props();
	const article = $derived(data.article);
	const articleData = $derived({
		'@type': 'NewsArticle',
		headline: article.title,
		description: article.summary,
		...(article.image ? { image: [absoluteUrl(article.image)] } : {}),
		...(article.date ? { datePublished: article.date } : {}),
		mainEntityOfPage: `${SITE_URL}/news/${article.slug}`,
		author: { '@type': 'Organization', name: site.name, url: SITE_URL },
		publisher: organizationData()
	});
</script>

<Seo
	title="{article.title} — {site.name}"
	description={article.summary || excerpt(article.html)}
	image={article.image}
	imageAlt={article.title}
	type="article"
	data={articleData}
/>

<NewsArticle {article} />
