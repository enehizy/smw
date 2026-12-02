<script lang="ts">
	import '../app.css';
	import Header from '#lib/components/Header.svelte';
	import Footer from '#lib/components/Footer.svelte';
	import BackToTop from '#lib/components/BackToTop.svelte';
	import { page } from '$app/state';
	import { site } from '#lib/content.ts';
	import { pageview, trackClicks } from '#lib/analytics.ts';
	import { afterNavigate } from '$app/navigation';
	import { onMount } from 'svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
	// The CMS live preview (/admin/preview/…) draws its own header and footer from the draft.
	// The admin dashboard (Insights, Team) is a full-screen app with its own menu.
	const bare = $derived(
		page.url.pathname.startsWith('/admin/preview/') ||
			page.url.pathname.startsWith('/admin/insights') ||
			page.url.pathname.startsWith('/admin/team')
	);
	// Admin screens (sign in, setup, invites, team) need no site navigation.
	const admin = $derived(page.url.pathname.startsWith('/admin'));
	// Visitor statistics (Umami), once a website ID is set in Site settings. Not counted: local
	// development and the admin screens, so editors don't inflate the numbers.
	const umamiId = site.umamiWebsiteId;

	// The site's own statistics (admin → Insights): a page view per page, and marked clicks.
	let first = true;
	afterNavigate(({ to }) => {
		if (!to || to.url.pathname.startsWith('/admin')) return;
		const external = first ? document.referrer : '';
		pageview(to.url.pathname, external, first ? (to.url.searchParams.get('utm_source') ?? '') : '');
		first = false;
	});
	onMount(trackClicks);
</script>

<svelte:head>
	{#if umamiId && !import.meta.env.DEV && !admin}
		<script defer src="https://cloud.umami.is/script.js" data-website-id={umamiId}></script>
	{/if}
</svelte:head>

{#if bare}
	{@render children()}
{:else}
	<a class="skip-link" href="#main">Skip to content</a>
	<Header minimal={admin} />
	<main id="main" tabindex="-1">
		{@render children()}
	</main>
	<Footer />
	<BackToTop />
{/if}

<style>
	.skip-link {
		position: absolute;
		left: 16px;
		top: -60px;
		z-index: 100;
		padding: 8px 16px;
		border-radius: var(--radius);
		background: var(--red);
		color: var(--on-accent);
	}

	.skip-link:focus {
		top: 16px;
	}

	main:focus {
		outline: none;
	}
</style>
