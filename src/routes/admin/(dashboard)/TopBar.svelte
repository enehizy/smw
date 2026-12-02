<script lang="ts">
	import type { Snippet } from 'svelte';
	import { ICONS, useMenu } from './menu.ts';

	// A dashboard page's top bar: menu button (tablets and phones), title, a line under it, and the
	// page's own controls on the right.
	let { title, sub, controls }: { title: string; sub?: Snippet; controls?: Snippet } = $props();
	const openMenu = useMenu();
</script>

<header class="top">
	<button type="button" class="burger" aria-label="Open menu" onclick={openMenu}>
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS.menu} /></svg>
	</button>
	<div class="title">
		<h1>{title}</h1>
		{#if sub}<p>{@render sub()}</p>{/if}
	</div>
	{#if controls}<div class="controls">{@render controls()}</div>{/if}
</header>

<style>
	.top {
		position: sticky;
		top: 0;
		z-index: 10;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px 20px;
		padding: 18px 32px;
		border-bottom: 1px solid var(--line);
		background: var(--canvas);
	}

	.burger {
		display: none;
		place-items: center;
		width: 40px;
		height: 40px;
		padding: 0;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--panel);
		color: var(--ink);
		cursor: pointer;
	}

	.burger svg {
		width: 20px;
		height: 20px;
	}

	.burger path {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
	}

	.title {
		flex: 1;
		min-width: 0;
	}

	h1 {
		margin: 0;
		font: 600 24px/32px var(--font-heading);
		letter-spacing: 0.01em;
	}

	.title p {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 12px;
		margin: 0;
		color: var(--muted);
		font-size: 14px;
		line-height: 20px;
	}

	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}

	@media (max-width: 900px) {
		.top {
			padding: 12px 16px;
		}

		.burger {
			display: grid;
		}
	}

	@media (max-width: 640px) {
		.top {
			gap: 10px 12px;
		}

		h1 {
			font-size: 20px;
			line-height: 28px;
		}

		.controls {
			width: 100%;
		}
	}
</style>
