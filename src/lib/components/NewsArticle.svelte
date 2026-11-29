<script lang="ts">
	import PageHeading from './PageHeading.svelte';
	import { frameStyle, newsPage, type NewsItem } from '../content.ts';

	// Used by the article page and by the CMS live preview (/admin/preview/news).
	let { article }: { article: NewsItem } = $props();
	const external = $derived(/^https?:\/\//.test(article.cta?.href ?? ''));
</script>

<PageHeading title={newsPage.title} subtitle={article.title} />

<!-- Figma: large centred image, centred copy, optional action button. -->
<article class="section article">
	<div class="back-row"><a class="back" href="/news">← {newsPage.backLabel}</a></div>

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

	/* Full content width (via .section > *), so the link lines up with the page's left edge. */
	.back-row {
		width: 100%; /* auto side margins would otherwise shrink it to the link's width */
	}

	.back {
		font-family: var(--font-heading);
		font-weight: 500;
		font-size: 16px;
		color: var(--red-text);
	}

	.back:hover {
		text-decoration: underline;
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
