<script lang="ts">
	import '../app.css';
	import Header from '#lib/components/Header.svelte';
	import Footer from '#lib/components/Footer.svelte';
	import BackToTop from '#lib/components/BackToTop.svelte';
	import { page } from '$app/state';
	import { onAdminHost } from '#lib/admin-host.ts';
	import { pageview, trackClicks } from '#lib/analytics.ts';
	import { afterNavigate } from '$app/navigation';
	import { onMount } from 'svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
	// The CMS live preview (/admin/preview/…) draws its own header and footer from the draft.
	// The admin dashboard (Insights, Activity, Team) is a full-screen app with its own menu.
	// Decided by route, not address: on admin.<website> the admin pages sit at the top (/team).
	const route = $derived(page.route.id ?? '');
	const bare = $derived(route.startsWith('/admin/preview/') || route.startsWith('/admin/(dashboard)'));
	// Admin screens (sign in, setup, invites) need no site navigation.
	const admin = $derived(route.startsWith('/admin') || onAdminHost(page.url.hostname));
	// The site's own statistics (admin → Insights): a page view per page, and marked clicks.
	let first = true;
	afterNavigate(({ to }) => {
		if (!to || to.route.id?.startsWith('/admin') || onAdminHost(to.url.hostname)) return;
		const external = first ? document.referrer : '';
		pageview(to.url.pathname, external, first ? (to.url.searchParams.get('utm_source') ?? '') : '');
		first = false;
	});
	onMount(trackClicks);
</script>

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
