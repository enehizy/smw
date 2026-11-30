<script lang="ts">
	import PageHeading from './PageHeading.svelte';
	import { frameStyle, newsPage, type NewsItem } from '../content.ts';

	// Used by the article page and by the CMS live preview (/admin/preview/news).
	let { article }: { article: NewsItem } = $props();
	const external = $derived(/^https?:\/\//.test(article.cta?.href ?? ''));
</script>

<PageHeading title={newsPage.title} subtitle={article.title} back={{ href: '/news', label: newsPage.backLabel }} />

<!-- Figma: large centred image, centred copy, optional action button. -->
<article class="section article">

	<div class="photo">
		<img src={article.image} alt={article.title} width="440" height="440" style={frameStyle(article.imageFraming)} />
	</div>

	<!-- Markdown from the CMS, written by trusted editors. -->
	<div class="body body-text">{@html article.html}</div>

	{#if article.cta}
		<a
			class="btn"
			href={article.cta.href}
			target={external ? '_blank' : undefined}
			rel={external ? 'noopener noreferrer' : undefined}>{article.cta.label}</a
		>
	{/if}
</article>

<style>
	.article {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 40px;
	}

	/* Clips a zoomed photo (Photo framing in the CMS). */
	.photo {
		width: min(100%, 440px);
		aspect-ratio: 1;
		overflow: hidden;
	}

	.photo img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.body {
		max-width: 720px;
		text-align: center;
	}

	.body :global(:where(p, ul, ol, blockquote, h2, h3, figure)) {
		margin: 0 0 24px; /* same paragraph gap as the artist bios */
	}

	.body :global(:last-child) {
		margin-bottom: 0;
	}

	.body :global(:where(ul, ol)) {
		display: inline-block;
		text-align: left;
	}

	.body :global(h2),
	.body :global(h3) {
		font-family: var(--font-heading);
		font-weight: 600;
		font-size: 24px;
		line-height: 32px;
		color: var(--ink);
		margin-top: 32px;
	}

	.body :global(a) {
		color: var(--red-text);
		text-decoration: underline;
	}

	.body :global(img) {
		height: auto;
		border-radius: var(--radius);
	}

	.body :global(blockquote) {
		color: var(--muted);
		font-style: italic;
	}

	@media (max-width: 600px) {
		.article {
			gap: 32px;
		}
	}
</style>
