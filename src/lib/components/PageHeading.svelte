<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		title,
		subtitle,
		back,
		action
	}: {
		title: string;
		subtitle: string;
		/** Detail pages (an article, an artist, a service): link back to their overview page. */
		back?: { href: string; label: string };
		/** Optional button on the right of the band (e.g. "Open content manager" on the admin team page). */
		action?: Snippet;
	} = $props();
	// Keep "&" with the word before it, so "News & Updates" wraps as "News &" / "Updates" on phones.
	const display = $derived(title.replace(/ & /g, '\u00a0& '));
</script>

<header class="page-heading">
	<div class="wrap">
		<div class="inner">
			<h1>{display}</h1>
			<span class="divider" aria-hidden="true"></span>
			<p>{subtitle}</p>
			{#if action}<div class="action">{@render action()}</div>{/if}
		</div>
	</div>
</header>

<!-- The back link sits just under the header band, lined up with the page content. -->
{#if back}
	<div class="back-row"><a class="back" href={back.href}>← {back.label}</a></div>
{/if}

<style>
	.page-heading {
		background: var(--blush);
		padding: 20px var(--gutter);
	}

	.wrap {
		max-width: var(--content);
		margin-inline: auto;
	}

	.back-row {
		max-width: calc(var(--content) + 2 * var(--gutter));
		margin-inline: auto;
		padding: 24px var(--gutter) 0;
	}

	.back {
		display: inline-block;
		font-family: var(--font-heading);
		font-weight: 500;
		font-size: 16px;
		line-height: 24px;
		color: var(--red-text);
	}

	.back:hover {
		text-decoration: underline;
	}

	.inner {
		display: flex;
		align-items: center;
		gap: 24px;
		min-height: 60px;
	}

	.action {
		margin-left: auto;
	}

	h1 {
		font-family: var(--font-display);
		font-weight: 400;
		font-size: 56px;
		line-height: 60px;
		color: var(--red-text);
		flex: none;
	}

	.divider {
		align-self: stretch;
		width: 1px;
		margin-block: 4px;
		background: var(--line);
		flex: none;
	}

	p {
		font-family: var(--font-heading);
		font-weight: 600;
		font-size: 28px;
		line-height: 44px;
		letter-spacing: 0.02em;
		color: var(--muted);
	}

	@media (max-width: 900px) {
		h1 {
			font-size: 44px;
			line-height: 48px;
		}

		p {
			font-size: 20px;
			line-height: 30px;
		}
	}

	/* Figma (mobile section header): title and subtitle stay side by side; a long title wraps. */
	@media (max-width: 600px) {
		.page-heading {
			padding-block: 16px;
		}

		.inner {
			flex-wrap: wrap;
			gap: 16px;
		}

		/* Phones: the button drops onto its own row under the title. */
		.action {
			flex-basis: 100%;
			margin-left: 0;
		}

		.back-row {
			padding-top: 20px;
		}

		h1 {
			width: min-content; /* wrap at every space, so the box hugs the title */
			font-size: 36px;
			line-height: 38px;
		}

		p {
			min-width: 0;
			font-size: 15px;
			line-height: 20px;
			letter-spacing: 0;
		}
	}
</style>
