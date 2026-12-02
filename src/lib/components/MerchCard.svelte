<script lang="ts">
	import { buyHref, frameStyle, type MerchItem } from '../content.ts';

	let {
		item,
		buyLabel,
		soldOutLabel,
		comingSoonLabel
	}: { item: MerchItem; buyLabel: string; soldOutLabel: string; comingSoonLabel: string } = $props();

	const badge = $derived(
		item.status === 'sold-out' ? soldOutLabel : item.status === 'coming-soon' ? comingSoonLabel : ''
	);

	const href = $derived(buyHref(item));
	const external = $derived(/^https?:\/\//.test(href));
</script>

<article class="merch" class:sold-out={item.status === 'sold-out'}>
	<div class="photo">
		<img src={item.image} alt={item.name} loading="lazy" width="400" height="400" style={frameStyle(item.imageFraming)} />
		{#if badge}<span class="badge" class:soon={item.status === 'coming-soon'}>{badge}</span>{/if}
	</div>
	<div class="meta">
		<h2 class="card-title">{item.name}</h2>
		{#if item.description}<p class="body-text">{item.description}</p>{/if}
		<p class="price">{item.price}</p>
	</div>
	{#if href && item.status === 'available'}
		<a
			class="btn"
			{href}
			target={external ? '_blank' : undefined}
			rel={external ? 'noopener noreferrer' : undefined}
			data-umami-event="Merch click"
			data-umami-event-item={item.name}
			aria-label="{buyLabel}: {item.name}{external ? ' (opens in a new tab)' : ''}"
		>
			{buyLabel}
		</a>
	{/if}
</article>

<style>
	.merch {
		display: flex;
		flex-direction: column;
		gap: 12px;
		min-width: 0;
	}

	.photo {
		position: relative;
		overflow: hidden; /* clips a zoomed photo (Photo framing in the CMS) */
		border-radius: var(--radius);
	}

	img {
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 1;
		object-fit: cover;
		border-radius: var(--radius);
		background: var(--paper);
	}

	.sold-out img {
		opacity: 0.55;
	}

	.badge {
		position: absolute;
		top: 12px;
		left: 12px;
		padding: 4px 12px;
		border-radius: 999px;
		background: var(--ink);
		color: var(--bg, #fff);
		font-family: var(--font-heading);
		font-weight: 600;
		font-size: 13px;
		line-height: 20px;
	}

	.badge.soon {
		background: var(--red);
		color: var(--on-accent);
	}

	.meta {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding-inline: 4px;
	}

	.price {
		font-family: var(--font-heading);
		font-weight: 600;
		font-size: 17px;
		color: var(--red-text);
	}

	.btn {
		margin-top: auto;
		min-height: 44px;
		padding-inline: 16px;
		font-size: 16px;
	}
</style>
