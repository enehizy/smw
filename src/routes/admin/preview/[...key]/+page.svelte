<script lang="ts">
	// Live preview for Sveltia CMS. The CMS preview panel shows this page in a frame and posts the
	// unsaved entry here on every change (see `previewScript` in src/routes/admin/+server.ts).
	// applyPreview() swaps the draft into the site's content, and the real page is drawn again,
	// header and footer included, so the preview matches the live site.
	import { onMount, tick, type Component } from 'svelte';
	import Header from '#lib/components/Header.svelte';
	import Footer from '#lib/components/Footer.svelte';
	import NewsArticle from '#lib/components/NewsArticle.svelte';
	import { applyPreview, artists, news, services } from '#lib/content.ts';
	import HomePage from '../../../+page.svelte';
	import ErrorPage from '../../../+error.svelte';
	import AboutPage from '../../../about/+page.svelte';
	import ArtistsPage from '../../../artists/+page.svelte';
	import MusicPage from '../../../music/+page.svelte';
	import ReleasesPage from '../../../music/releases/+page.svelte';
	import VideosPage from '../../../videos/+page.svelte';
	import NewsPage from '../../../news/+page.svelte';
	import ContactPage from '../../../contact/+page.svelte';
	import ShopPage from '../../../shop/+page.svelte';
	import ServicePage from '../../../services/[slug]/+page.svelte';
	import ArtistPage from '../../../artists/[slug]/+page.svelte';
	import { changedField, locate, reveal } from './locate.ts';
	import type { PreviewKey } from './views.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// The page each kind of entry is seen on.
	const pages: Partial<Record<PreviewKey, Component>> = {
		releases: ReleasesPage,
		videos: VideosPage,
		merch: ShopPage,
		team: AboutPage,
		'pages/home': HomePage,
		'pages/about': AboutPage,
		'pages/music': MusicPage,
		'pages/releases': ReleasesPage,
		'pages/videos': VideosPage,
		'pages/artists': ArtistsPage,
		'pages/news': NewsPage,
		'pages/contact': ContactPage,
		'pages/shop': ShopPage,
		'settings/site': HomePage,
		'settings/contact-form': ContactPage
	};

	const DRAFT = '__draft__';
	let slug = $state(DRAFT);
	let version = $state(0); // bumped per draft: redraws the page from the updated content
	let emails = $state<{ label: string; subject: string; html: string }[] | null>(null);
	let emailTimer: ReturnType<typeof setTimeout> | undefined;

	const article = $derived(version >= 0 ? news.find((n) => n.slug === slug) : undefined);
	const service = $derived(version >= 0 ? services.find((s) => s.slug === slug) : undefined);
	const artist = $derived(version >= 0 ? artists.find((a) => a.slug === slug) : undefined);
	const View = $derived(pages[data.key]);

	function previewEmail(draft: Record<string, unknown>) {
		clearTimeout(emailTimer);
		emailTimer = setTimeout(async () => {
			const res = await fetch('/admin/preview-email', { method: 'POST', body: JSON.stringify(draft) });
			if (res.ok) emails = await res.json();
		}, 250);
	}

	// Follow along: after an edit, scroll to where the changed field shows on the page.
	let previous: Record<string, unknown> | null = null;
	async function follow(draft: Record<string, unknown>) {
		const change = previous && changedField(previous, draft);
		previous = draft;
		if (!change) return;
		await tick();
		const target = locate(change);
		if (target) reveal(target);
	}

	onMount(() => {
		const onMessage = (e: MessageEvent) => {
			if (e.origin !== location.origin || e.data?.type !== 'smw-preview') return;
			const draft = (e.data.data ?? {}) as Record<string, unknown>;
			slug = String(e.data.slug || DRAFT);
			// Match the CMS's light/dark setting (without saving it as the site preference).
			if (e.data.theme === 'light' || e.data.theme === 'dark') {
				document.documentElement.dataset.theme = e.data.theme;
			}
			if (data.key === 'settings/emails') return previewEmail(draft);
			applyPreview(data.key, slug, draft);
			version += 1;
			follow(draft);
		};
		// Links and forms would leave the draft behind; keep them inert.
		const block = (e: Event) => {
			const target = e.target as Element | null;
			if (e.type === 'submit' || target?.closest('a[href]')) e.preventDefault();
		};
		addEventListener('message', onMessage);
		document.addEventListener('click', block, true);
		document.addEventListener('submit', block, true);
		// Ask the CMS for the current draft now that this page is listening.
		parent.postMessage({ type: 'smw-preview-ready' }, location.origin);
		return () => {
			removeEventListener('message', onMessage);
			document.removeEventListener('click', block, true);
			document.removeEventListener('submit', block, true);
		};
	});
</script>

<svelte:head>
	<title>Preview</title>
	<meta name="robots" content="noindex" />
</svelte:head>

{#if data.key === 'settings/emails'}
	<div class="email">
		{#if emails}
			{#each emails as email (email.label)}
				<h2 class="which">{email.label}</h2>
				<p class="subject"><span>Subject</span> {email.subject}</p>
				<iframe title={email.label} srcdoc={email.html}></iframe>
			{/each}
		{:else}
			<p class="waiting">Loading preview…</p>
		{/if}
	</div>
{:else if version === 0}
	<p class="section waiting">Loading preview…</p>
{:else}
	{#key version}
		<Header />
		<main id="main" tabindex="-1">
			{#if data.key === 'news'}
				{#if article}<NewsArticle {article} />{/if}
			{:else if data.key === 'services'}
				{#if service}<ServicePage data={{ service }} params={{ slug }} />{/if}
			{:else if data.key === 'artists'}
				{#if artist}<ArtistPage data={{ artist }} params={{ slug }} />{/if}
			{:else if data.key === 'settings/errors'}
				<ErrorPage previewStatus={404} />
			{:else if View}
				<View />
			{/if}
		</main>
		<Footer />
	{/key}
{/if}

<style>
	.waiting {
		color: var(--muted);
		text-align: center;
	}

	.email {
		display: flex;
		flex-direction: column;
		gap: 12px;
		min-height: 100vh;
		padding: 16px;
		background: #f3f3f3;
	}

	.which {
		margin: 12px 0 0;
		font-size: 13px;
		font-weight: 600;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: #6b6b6b;
	}

	.which:first-child {
		margin-top: 0;
	}

	.subject {
		margin: 0;
		font-size: 14px;
		color: #121212;
	}

	.subject span {
		margin-right: 8px;
		color: #6b6b6b;
	}

	iframe {
		flex: 1;
		width: 100%;
		min-height: 80vh;
		border: 0;
		background: #fff;
	}
</style>
