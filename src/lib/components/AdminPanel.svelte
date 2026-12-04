<script lang="ts">
	// Card layout for the /admin screens (sign in, setup, invites, team): an icon, a clear title and
	// a one-line explanation, then the screen's content, then optional help set apart at the bottom.
	import type { Snippet } from 'svelte';

	type Icon = 'key' | 'shield' | 'user-plus' | 'users' | 'device' | 'link-off';

	let {
		icon,
		title,
		intro,
		wide = false,
		medium = false,
		headingLevel = 2,
		children,
		help
	}: {
		icon: Icon;
		title: string;
		intro?: string;
		/** Wider card, for tables. */
		wide?: boolean;
		/** Roomier card, for forms with side-by-side choices (setup, invites). */
		medium?: boolean;
		headingLevel?: 1 | 2;
		children?: Snippet;
		help?: Snippet;
	} = $props();

	const paths: Record<Icon, string> = {
		key: 'M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.78 7.78 5.5 5.5 0 0 1 7.78-7.78Zm0 0L15.5 7.5m0 0 3 3L22 7l-3-3m-3.5 3.5L19 4',
		shield: 'M12 3 4.5 6v5.5c0 4.3 3.1 8.3 7.5 9.5 4.4-1.2 7.5-5.2 7.5-9.5V6L12 3Zm-3 9 2 2 4-4',
		'user-plus': 'M10 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0M19 8v6m-3-3h6',
		users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0m1-9a3 3 0 1 0 0-6m2 15a6 6 0 0 0-3.5-5.4',
		device: 'M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm4 15h2',
		'link-off': 'M9 15l6-6M7.5 11.5 6 13a3.5 3.5 0 0 0 5 5l1.5-1.5M16.5 12.5 18 11a3.5 3.5 0 0 0-5-5l-1.5 1.5M4 4l16 16'
	};
</script>

<section class="panel" class:wide class:medium>
	<header>
		<span class="icon" aria-hidden="true">
			<svg viewBox="0 0 24 24" width="24" height="24"><path d={paths[icon]} /></svg>
		</span>
		<svelte:element this={headingLevel === 1 ? 'h1' : 'h2'} class="title">{title}</svelte:element>
		{#if intro}<p class="intro">{intro}</p>{/if}
	</header>

	{#if children}<div class="content">{@render children()}</div>{/if}

	{#if help}
		<footer class="help">{@render help()}</footer>
	{/if}
</section>

<style>
	.panel {
		display: grid;
		gap: 24px;
		width: 100%;
		max-width: 480px;
		margin-inline: auto;
		padding: 32px;
		border: 1px solid var(--line);
		border-radius: 20px;
		background: var(--bg);
		box-shadow: 0 12px 40px rgb(0 0 0 / 0.06);
	}

	.medium {
		max-width: 640px;
	}

	.wide {
		max-width: 860px;
	}

	header {
		display: grid;
		gap: 8px;
	}

	.icon {
		display: grid;
		place-items: center;
		width: 48px;
		height: 48px;
		margin-bottom: 8px;
		border-radius: 14px;
		background: var(--blush);
		color: var(--red-text);
	}

	.icon path {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.title {
		margin: 0;
		font-family: var(--font-heading);
		font-weight: 600;
		font-size: 26px;
		line-height: 34px;
		letter-spacing: -0.01em;
		color: var(--ink);
		text-wrap: balance;
	}

	.intro {
		margin: 0;
		font-size: 17px;
		line-height: 26px;
		color: var(--ink);
	}

	.content {
		display: grid;
		gap: 16px;
		min-width: 0;
	}

	.help {
		padding-top: 20px;
		border-top: 1px solid var(--line);
		font-size: 15px;
		line-height: 22px;
		color: var(--muted);
	}

	.help :global(p) {
		margin: 0;
	}

	.help :global(p + p) {
		margin-top: 10px;
	}

	@media (max-width: 600px) {
		.panel {
			padding: 24px 20px;
			border-radius: 16px;
		}

		.title {
			font-size: 22px;
			line-height: 30px;
		}
	}
</style>
