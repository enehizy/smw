<script lang="ts">
	import { adminPath, siteOrigin } from '#lib/admin-host.ts';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import { site } from '#lib/content.ts';
	import { onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { ICONS, provideMenu } from './menu.ts';
	import type { LayoutProps } from './$types';

	// The admin dashboard: a left menu (a drawer on tablets and phones) around Insights and Team.
	let { data, children }: LayoutProps = $props();

	let menuOpen = $state(false);
	/** Platform stats links fold away; the choice is remembered on this browser. */
	let platformsOpen = $state(false);
	const PLATFORMS_KEY = 'smw-dashboard-platforms';
	function togglePlatforms() {
		platformsOpen = !platformsOpen;
		try {
			localStorage.setItem(PLATFORMS_KEY, platformsOpen ? '1' : '0');
		} catch {
			// private browsing: just don't remember it
		}
	}
	provideMenu(() => (menuOpen = true));
	afterNavigate(() => (menuOpen = false));

	// Old content-manager links (/admin#/collections/…) now land here: send them on to /admin/cms.
	onMount(() => {
		try {
			platformsOpen = localStorage.getItem(PLATFORMS_KEY) === '1';
		} catch {
			// keep it folded
		}
		if (location.hash.startsWith('#/')) location.replace(`${adminPath('/admin/cms', location.hostname)}${location.hash}`);
	});

	/** An admin page's address on this host (/admin/team, or /team on admin.<website>). */
	const to = (path: string) => adminPath(path, page.url.hostname);
	/** Keep ?demo on links while trying the dashboard on your own computer. */
	const withDemo = (href: string) => (data.demo ? `${to(href)}${href.includes('?') ? '&' : '?'}demo` : to(href));
	/** The public website, from the dashboard. */
	const website = $derived(`${siteOrigin(page.url)}/`);

	const onInsights = $derived(page.route.id?.startsWith('/admin/(dashboard)/insights') ?? false);
	const view = $derived(onInsights ? (page.url.searchParams.get('view') ?? 'overview') : null);
	const stats = [
		{ id: 'overview', label: 'Overview', icon: ICONS.overview },
		{ id: 'music', label: 'Music', icon: ICONS.music },
		{ id: 'audience', label: 'Audience', icon: ICONS.audience },
		{ id: 'contact', label: 'Contact & shop', icon: ICONS.contact }
	];
	/** A section's address, keeping the period already chosen (7/30/90 days or a month). */
	function statsHref(id: string) {
		const q = new URLSearchParams();
		if (id !== 'overview') q.set('view', id);
		for (const k of ['days', 'month']) {
			const v = onInsights ? page.url.searchParams.get(k) : null;
			if (v) q.set(k, v);
		}
		return withDemo(`/admin/insights${q.size ? `?${q}` : ''}`);
	}
	const onTeam = $derived(page.route.id?.startsWith('/admin/(dashboard)/team') ?? false);
	const onActivity = $derived(page.route.id?.startsWith('/admin/(dashboard)/activity') ?? false);
	const words = site.name.split(/\s+/);
</script>

{#snippet icon(d: string)}
	<svg viewBox="0 0 24 24" aria-hidden="true"><path {d} /></svg>
{/snippet}

<svelte:head>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="dash" class:menu-open={menuOpen}>
	<a class="skip" href="#main">Skip to content</a>

	<aside class="side" aria-label="Dashboard menu">
		<div class="brand">
			<a href={website} class="mark" aria-label="{site.name}, website"><img src={site.logo} alt="" width="36" height="36" /></a>
			<div>
				<p class="brand-name">{words.slice(0, 2).join(' ')}</p>
				<p class="brand-sub">Dashboard</p>
			</div>
			<button type="button" class="icon-btn close" aria-label="Close menu" onclick={() => (menuOpen = false)}>
				{@render icon(ICONS.close)}
			</button>
		</div>

		<nav aria-label="Dashboard">
			<p class="nav-label">Statistics</p>
			{#each stats as s (s.id)}
				<a class="nav-item" href={statsHref(s.id)} aria-current={view === s.id ? 'page' : undefined}>
					{@render icon(s.icon)}<span>{s.label}</span>
				</a>
			{/each}

			{#if site.statsLinks.length}
				<button
					type="button"
					class="nav-label group-toggle"
					aria-expanded={platformsOpen}
					aria-controls="platform-links"
					onclick={togglePlatforms}
				>
					Platform stats
					<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
				</button>
				<div id="platform-links" class="group" hidden={!platformsOpen}>
					{#each site.statsLinks as l (l.href)}
						<a class="nav-item" href={l.href} target="_blank" rel="noopener noreferrer">
							{@render icon(ICONS.chart)}<span>{l.label}</span><span class="ext" aria-hidden="true">↗</span>
						</a>
					{/each}
				</div>
			{/if}

			<p class="nav-label">Manage</p>
			<a class="nav-item" href={withDemo('/admin/team')} aria-current={onTeam ? 'page' : undefined}>
				{@render icon(ICONS.team)}<span>Team</span>
			</a>
			<a class="nav-item" href={withDemo('/admin/activity')} aria-current={onActivity ? 'page' : undefined}>
				{@render icon(ICONS.history)}<span>Activity</span>
			</a>
			<a class="nav-item" href={to('/admin/cms')} data-sveltekit-reload>{@render icon(ICONS.edit)}<span>Content manager</span></a>
			<a class="nav-item" href={website} target="_blank" rel="noopener noreferrer">
				{@render icon(ICONS.web)}<span>View website</span><span class="ext" aria-hidden="true">↗</span>
			</a>
		</nav>

		<div class="side-foot">
			<div class="me">
				<span class="avatar" aria-hidden="true">{data.me.name.charAt(0).toUpperCase()}</span>
				<span class="me-text">
					<span class="me-name">{data.me.name}</span>
					<span class="me-role">{data.me.owner ? 'Owner' : 'Editor'}</span>
				</span>
				<ThemeToggle />
			</div>
			{#if !data.demo}
				<a class="nav-item" href={to('/admin/logout')}>{@render icon(ICONS.out)}<span>Sign out</span></a>
			{/if}
		</div>
	</aside>
	<button type="button" class="scrim" aria-label="Close menu" tabindex="-1" onclick={() => (menuOpen = false)}></button>

	<div class="content">
		{@render children()}
	</div>
</div>

<style>
	/* Dashboard surfaces: a soft canvas with white panels (dark: graphite). Pages use --canvas
	   and --panel for their own parts. */
	.dash {
		--canvas: #f6f6f7;
		--panel: #ffffff;
		--side: #ffffff;
		--side-w: 248px;
		display: grid;
		grid-template-columns: var(--side-w) minmax(0, 1fr);
		min-height: 100vh;
		min-height: 100dvh;
		/* The menu's column is white all the way down, however long the page. */
		background: linear-gradient(
			to right,
			var(--side) var(--side-w),
			var(--line) var(--side-w) calc(var(--side-w) + 1px),
			var(--canvas) 0
		);
		color: var(--ink);
	}

	:global(:root[data-theme='dark']) .dash {
		--canvas: #121212;
		--panel: #1b1b1c;
		--side: #161617;
	}

	.skip {
		position: absolute;
		left: 16px;
		top: -60px;
		z-index: 100;
		padding: 8px 16px;
		border-radius: var(--radius);
		background: var(--red);
		color: var(--on-accent);
	}

	.skip:focus {
		top: 16px;
	}

	svg {
		width: 20px;
		height: 20px;
		flex: none;
	}

	svg path {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.side {
		position: sticky;
		top: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
		height: 100vh;
		height: 100dvh;
		padding: 20px 14px;
		overflow-y: auto;
	}

	.brand {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 0 8px 16px;
	}

	.mark img {
		display: block;
		border-radius: 50%;
	}

	.brand p {
		margin: 0;
	}

	.brand-name {
		font: 600 15px/20px var(--font-heading);
	}

	.brand-sub {
		color: var(--red-text);
		font: 600 12px/16px var(--font-heading);
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	nav {
		display: grid;
		gap: 2px;
	}

	.nav-label {
		margin: 16px 12px 6px;
		color: var(--muted);
		font: 600 11px/16px var(--font-heading);
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	/* A folding group heading: looks like the other labels, with a turning arrow. */
	.group-toggle {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-right: 10px;
		padding: 0;
		border: 0;
		background: none;
		text-align: left;
		cursor: pointer;
	}

	.group-toggle:hover {
		color: var(--ink);
	}

	.group-toggle:focus-visible {
		outline: 2px solid var(--red);
		outline-offset: 4px;
		border-radius: 4px;
	}

	.chev {
		width: 16px;
		height: 16px;
		transition: rotate 0.15s ease;
	}

	.group-toggle[aria-expanded='true'] .chev {
		rotate: 180deg;
	}

	.group {
		display: grid;
		gap: 2px;
	}

	.group[hidden] {
		display: none;
	}

	.nav-item {
		display: flex;
		align-items: center;
		gap: 12px;
		width: 100%;
		padding: 9px 12px;
		border-radius: 8px;
		color: var(--ink);
		font: 500 15px/22px var(--font-heading);
	}

	.nav-item svg {
		color: var(--muted);
	}

	.nav-item:hover {
		background: var(--canvas);
	}

	.nav-item[aria-current='page'] {
		background: var(--blush-strong);
		color: var(--red-text);
	}

	.nav-item[aria-current='page'] svg {
		color: var(--red-text);
	}

	.nav-item:focus-visible,
	.icon-btn:focus-visible {
		outline: 2px solid var(--red);
		outline-offset: 2px;
	}

	.ext {
		margin-left: auto;
		color: var(--muted);
		font-size: 13px;
	}

	.side-foot {
		display: grid;
		gap: 4px;
		margin-top: auto;
		padding-top: 12px;
		border-top: 1px solid var(--line);
	}

	.me {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 6px 4px 6px 12px;
	}

	.avatar {
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		flex: none;
		border-radius: 50%;
		background: var(--red);
		color: var(--on-accent);
		font: 600 14px var(--font-heading);
	}

	.me-text {
		display: grid;
		flex: 1;
		min-width: 0;
	}

	.me-name {
		overflow: hidden;
		font: 500 14px/18px var(--font-heading);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.me-role {
		color: var(--muted);
		font-size: 12px;
		line-height: 16px;
	}

	.icon-btn {
		display: grid;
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

	.close,
	.scrim {
		display: none;
	}

	.content {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	/* ---- Shared by every dashboard page: the main area and its white panels ---- */
	.content :global(main) {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: 20px;
		width: 100%;
		max-width: 1400px;
		padding: 24px 32px 40px;
		transition: opacity 0.15s ease;
	}

	.content :global(main:focus) {
		outline: none;
	}

	.content :global(main.loading) {
		opacity: 0.5;
		pointer-events: none;
	}

	.content :global(.notice) {
		margin: 0;
		padding: 10px 14px;
		border-radius: 10px;
		background: var(--blush-strong);
		font-size: 14px;
	}

	.content :global(.panel) {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: 12px;
		min-width: 0;
		padding: 20px;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--panel);
	}

	.content :global(.panel-head) {
		display: flex;
		justify-content: space-between;
		gap: 12px;
	}

	.content :global(.panel h2) {
		margin: 0;
		font: 600 16px/24px var(--font-heading);
	}

	.content :global(.muted) {
		margin: 0;
		color: var(--muted);
		font-size: 13px;
		line-height: 18px;
	}

	.content :global(.message) {
		max-width: 720px;
		padding: 28px;
	}

	.content :global(.message h2) {
		font-size: 20px;
	}

	.content :global(.message p) {
		margin: 0;
	}

	/* Tablets and phones: the menu becomes a drawer, opened from each page's top bar. */
	@media (max-width: 900px) {
		.content :global(main) {
			padding: 16px 16px 32px;
		}

		.dash {
			grid-template-columns: minmax(0, 1fr);
			background: var(--canvas);
		}

		.side {
			position: fixed;
			inset: 0 auto 0 0;
			z-index: 40;
			width: min(300px, 85vw);
			background: var(--side);
			translate: -100% 0;
			transition: translate 0.2s ease;
		}

		.menu-open .side {
			translate: 0 0;
			box-shadow: 0 0 40px rgb(0 0 0 / 0.25);
		}

		.scrim {
			position: fixed;
			inset: 0;
			z-index: 30;
			display: block;
			border: 0;
			background: rgb(0 0 0 / 0.35);
			opacity: 0;
			pointer-events: none;
			transition: opacity 0.2s ease;
		}

		.menu-open .scrim {
			opacity: 1;
			pointer-events: auto;
		}

		.close {
			display: grid;
			margin-left: auto;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.side,
		.scrim,
		.chev {
			transition: none;
		}
	}
</style>
