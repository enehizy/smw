<script lang="ts">
	let { title, subtitle }: { title: string; subtitle: string } = $props();
	// Keep "&" with the word before it, so "News & Updates" wraps as "News &" / "Updates" on phones.
	const display = $derived(title.replace(/ & /g, '\u00a0& '));
</script>

<header class="page-heading">
	<div class="inner">
		<h1>{display}</h1>
		<span class="divider" aria-hidden="true"></span>
		<p>{subtitle}</p>
	</div>
</header>

<style>
	.page-heading {
		background: var(--blush);
		padding: 20px var(--gutter);
	}

	.inner {
		max-width: var(--content);
		margin-inline: auto;
		display: flex;
		align-items: center;
		gap: 24px;
		min-height: 60px;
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
			gap: 16px;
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
