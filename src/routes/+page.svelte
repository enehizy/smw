<script lang="ts">
	import { artists, frameStyle, homePage as home, lines, news, releases, site } from '#lib/content.ts';
	import ReleaseGrid from '#lib/components/ReleaseGrid.svelte';
	import NewsCard from '#lib/components/NewsCard.svelte';
	import VideoGrid from '#lib/components/VideoGrid.svelte';
	import EmailForm from '#lib/components/EmailForm.svelte';
	import CallCard from '#lib/components/CallCard.svelte';
	import { onMount } from 'svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { SITE_URL, organizationData, siteDescription } from '#lib/seo.ts';

	// Artist slider: the artists are stacked in one frame and slide sideways between each other.
	// Going forward the next artist pushes in from the right and the current one leaves to the
	// left; going back runs the other way. Autoplay moves on every few seconds and loops; it pauses
	// while the slider is hovered, touched or focused and while the tab is hidden. The arrows and a
	// swipe slide too and restart the wait. Visitors who ask for reduced motion get no autoplay and
	// no slide.
	const AUTOPLAY_MS = 5000;
	const SLIDE_MS = 450;
	const SLIDE_EASE = 'cubic-bezier(0.65, 0, 0.35, 1)';
	let index = $state(0);
	let hovered = $state(false);
	let focused = $state(false);
	let stage: HTMLUListElement | undefined = $state();
	let timer: ReturnType<typeof setInterval> | undefined;

	const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

	/** Move to artist `to`; `dir` is 1 for forward (slides left) and -1 for back. */
	function go(to: number, dir: 1 | -1) {
		const from = index;
		index = (to + artists.length) % artists.length;
		if (from === index || !stage || reducedMotion()) return;
		const leaving = stage.children[from] as HTMLElement | undefined;
		const arriving = stage.children[index] as HTMLElement | undefined;
		for (const el of [leaving, arriving]) el?.getAnimations().forEach((a) => a.cancel());
		const timing = { duration: SLIDE_MS, easing: SLIDE_EASE };
		arriving?.animate([{ transform: `translateX(${dir * 100}%)` }, { transform: 'translateX(0)' }], timing);
		// Keep the leaving artist visible until it has slid out.
		leaving?.animate(
			[
				{ transform: 'translateX(0)', visibility: 'visible' },
				{ transform: `translateX(${-dir * 100}%)`, visibility: 'visible' }
			],
			timing
		);
	}

	function restartAutoplay() {
		clearInterval(timer);
		if (artists.length < 2 || reducedMotion()) return;
		timer = setInterval(() => {
			if (!hovered && !focused && !document.hidden) go(index + 1, 1);
		}, AUTOPLAY_MS);
	}

	function step(to: number, dir: 1 | -1) {
		go(to, dir);
		restartAutoplay();
	}

	// Swipe on touch screens: a clear sideways drag moves to the next or previous artist.
	let startX: number | null = null;
	function onPointerDown(e: PointerEvent) {
		if (e.pointerType !== 'mouse') startX = e.clientX;
	}
	function onPointerUp(e: PointerEvent) {
		if (startX === null) return;
		const dx = e.clientX - startX;
		startX = null;
		if (Math.abs(dx) > 40) step(index + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
	}

	onMount(() => {
		restartAutoplay();
		return () => clearInterval(timer);
	});
	const homeData = {
		'@graph': [
			organizationData(),
			{ '@type': 'WebSite', '@id': `${SITE_URL}/#website`, name: site.name, url: SITE_URL, publisher: { '@id': `${SITE_URL}/#organization` } }
		]
	};
</script>

<Seo title={home.metaTitle || site.name} description={siteDescription()} data={homeData} />

<section class="hero">
	<div class="hero-inner">
		<img class="hero-logo" src={site.logo} alt="{site.name} logo" width="380" height="380" />
		<div class="hero-content">
			<h1>{#each lines(home.heroTitle) as line, i (i)}{#if i}<br />{/if}{line}{/each}</h1>
			<p>{home.heroText}</p>
			{#if home.heroButtonLabel && home.heroButtonLink}
				<a class="btn" href={home.heroButtonLink}>{home.heroButtonLabel}</a>
			{/if}
		</div>
	</div>
</section>

<section class="section stack" aria-labelledby="artists-heading" aria-roledescription="carousel">
	<div class="row">
		<h2 id="artists-heading" class="section-heading">{home.artistsHeading}</h2>
		<a class="link" href="/artists">{home.viewAllLabel}</a>
	</div>
	<div
		class="slider"
		role="group"
		onpointerenter={() => (hovered = true)}
		onpointerleave={() => ((hovered = false), (startX = null))}
		onpointerdown={onPointerDown}
		onpointerup={onPointerUp}
		onfocusin={() => (focused = true)}
		onfocusout={(e) => (focused = e.currentTarget.contains(e.relatedTarget as Node | null))}
	>
		{#if artists.length > 1}
			<button type="button" class="slide-btn prev" aria-label="Previous artist" onclick={() => step(index - 1, -1)}>
				<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
			</button>
		{/if}
		<ul class="artist-stage" bind:this={stage}>
			{#each artists as a, i (a.slug)}
				<li
					class:active={i === index}
					aria-roledescription="slide"
					aria-label="{i + 1} of {artists.length}"
					aria-hidden={i !== index}
				>
					<a class="artist-card" href="/artists/{a.slug}" tabindex={i === index ? 0 : -1}>
						<img src={a.banner} alt={a.name} loading={i === 0 ? 'eager' : 'lazy'} style={frameStyle(a.bannerFraming)} />
						<span class="artist-name">{a.name.toUpperCase()}</span>
					</a>
				</li>
			{/each}
		</ul>
		{#if artists.length > 1}
			<button type="button" class="slide-btn next" aria-label="Next artist" onclick={() => step(index + 1, 1)}>
				<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="m7.5 4 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
			</button>
		{/if}
	</div>
</section>

<section class="section stack" aria-labelledby="music-heading">
	<div class="row">
		<h2 id="music-heading" class="section-heading">{home.musicHeading}</h2>
		<a class="link" href="/music/releases">{home.viewAllLabel}</a>
	</div>
	<ReleaseGrid releases={releases.slice(0, 4)} />
</section>

<section class="section stack" aria-labelledby="videos-heading">
	<div class="row">
		<h2 id="videos-heading" class="section-heading">{home.videosHeading}</h2>
		<a class="link" href="/videos">{home.viewAllLabel}</a>
	</div>
	<VideoGrid limit={3} />
</section>

<section class="section stack about" aria-labelledby="about-heading">
	<h2 id="about-heading" class="section-heading">{home.aboutHeading}</h2>
	<div class="about-card">
		<p class="body-text about-copy">{home.aboutText}</p>
		<a class="btn" href="/about">{home.aboutButtonLabel}</a>
	</div>
</section>

<section class="section stack" aria-labelledby="news-heading">
	<div class="row">
		<h2 id="news-heading" class="section-heading">{home.newsHeading}</h2>
		<a class="link" href="/news">{home.viewAllLabel}</a>
	</div>
	<ul class="news">
		{#each news.slice(0, 3) as item (item.slug)}
			<li><NewsCard {item} /></li>
		{/each}
	</ul>
</section>

{#if home.merchImage}
	{#if home.merchLink}
		<a class="merch" href={home.merchLink}>
			<img src={home.merchImage} alt={home.merchAlt} loading="lazy" />
		</a>
	{:else}
		<div class="merch"><img src={home.merchImage} alt={home.merchAlt} loading="lazy" /></div>
	{/if}
{/if}

<section class="section stack" aria-labelledby="contact-heading">
	<h2 id="contact-heading" class="section-heading">{home.contactHeading}</h2>
	<div class="contact">
		<EmailForm idPrefix="home-email" />
		<CallCard />
	</div>
</section>

<style>
	/* Hero */
	.hero {
		background: var(--dark);
		color: var(--on-dark);
		padding: 80px var(--gutter);
	}

	.hero-inner {
		display: flex;
		align-items: center;
		gap: 64px;
		max-width: var(--content);
		min-height: 560px;
		margin-inline: auto;
	}

	.hero-logo {
		width: clamp(180px, 26vw, 380px);
		height: auto;
		flex: none;
	}

	.hero-content {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 24px;
	}

	h1 {
		font-family: var(--font-display);
		font-weight: 400;
		font-size: clamp(44px, 5.6vw, 80px);
		line-height: 1.05;
		color: var(--on-dark);
	}

	.hero-content p {
		font-family: var(--font-heading);
		font-weight: 500;
		font-size: clamp(16px, 1.75vw, 25px);
		line-height: 1.3;
		letter-spacing: 0;
		max-width: 796px;
	}

	/* Artists slider */
	/* The image spans the full content width so it lines up with its heading;
	   the arrows sit in the side gutters, 24px from the image. */
	.slider {
		position: relative;
	}

	.slide-btn {
		position: absolute;
		top: 50%;
		z-index: 1;
		transform: translateY(-50%);
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 1px solid var(--red);
		border-radius: 50%;
		background: transparent;
		color: var(--red-text);
		cursor: pointer;
		transition:
			background-color 0.15s ease,
			color 0.15s ease,
			opacity 0.15s ease;
	}

	.slide-btn.prev {
		left: -68px;
	}

	.slide-btn.next {
		right: -68px;
	}

	.slide-btn:hover:not(:disabled) {
		background: var(--red);
		color: var(--on-accent);
	}

	.slide-btn:disabled {
		opacity: 0.35;
		cursor: default;
	}

	/* All artists stacked in one frame; only the active one is shown. The sideways slide
	   between them is run from the script (see go()). */
	.artist-stage {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
		overflow: hidden;
		border-radius: 32px;
		touch-action: pan-y; /* vertical scrolling still works; sideways drags are swipes */
	}

	.artist-stage li {
		grid-area: 1 / 1;
		visibility: hidden;
	}

	.artist-stage li.active {
		visibility: visible;
	}

	.artist-card {
		position: relative;
		display: block;
		overflow: hidden;
		border-radius: 32px;
		aspect-ratio: 1240 / 582;
		background: var(--dark);
	}

	.artist-card img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: transform 0.5s ease;
	}

	.artist-card:hover img {
		transform: scale(1.03);
	}

	.artist-name {
		position: absolute;
		left: 8%;
		bottom: 8%;
		font-family: var(--font-display);
		font-size: clamp(28px, 4.8vw, 70px);
		line-height: 1.4;
		letter-spacing: 0.04em;
		color: var(--on-dark);
		text-shadow: 0 4px 24px rgb(0 0 0 / 0.45);
	}

	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.link {
		padding: 4px 8px;
		border-radius: var(--radius);
		font-family: var(--font-heading);
		font-weight: 500;
		font-size: 20px;
		line-height: 28px;
		color: var(--red-text);
	}

	.link:hover {
		background: var(--blush);
	}

	/* About */
	/* Black band covers the whole section so heading-to-card spacing matches every other section. */
	.about {
		background: var(--black);
	}

	.about .section-heading {
		color: var(--on-dark);
	}

	.about-card {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 48px;
		max-width: var(--content);
		margin-inline: auto;
		padding: 56px 88px;
		border-radius: var(--radius);
		background: var(--blush);
	}

	.about-copy {
		flex: 0 1 817px;
		display: -webkit-box;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.about-card .btn {
		flex: none;
	}

	/* News */
	.news {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 24px;
		margin-block: 0; /* not `margin: 0`, which would cancel the section's centring */
		padding: 0;
		list-style: none;
	}

	/* Merch */
	.merch {
		display: block;
		background: var(--black);
	}

	.merch img {
		width: 100%;
		height: auto;
		max-height: 520px;
		aspect-ratio: 1298 / 680;
		object-fit: contain;
		margin-inline: auto;
	}

	/* Contact */
	.contact {
		display: grid;
		grid-template-columns: 760fr 456fr;
		align-items: start;
		gap: 24px;
	}

	/* Gutters get too narrow for outside arrows: overlay them on the image edges. */
	@media (max-width: 1180px) {
		.slide-btn {
			width: 40px;
			height: 40px;
			border-color: transparent;
			background: rgb(0 0 0 / 0.45);
			color: #fff;
		}

		.slide-btn.prev {
			left: 12px;
		}

		.slide-btn.next {
			right: 12px;
		}
	}

	@media (max-width: 1024px) {
		.news {
			grid-template-columns: 1fr;
		}

		.contact {
			grid-template-columns: 1fr;
		}
	}

	@media (max-width: 900px) {
		.hero-inner {
			position: relative;
			flex-direction: column;
			justify-content: center;
			text-align: center;
			gap: 32px;
			min-height: 0;
		}

		.hero-content {
			align-items: center;
		}

		.about-card {
			padding: 32px;
		}
	}

	@media (max-width: 600px) {
		.hero {
			padding-block: 56px;
		}

		.artist-card {
			aspect-ratio: 16 / 10;
			border-radius: 16px;
		}

		.link {
			font-size: 16px;
		}

		.about-card {
			flex-direction: column;
			align-items: center;
			padding: 24px 20px;
			gap: 24px;
		}

		.about-copy {
			flex: none;
			-webkit-line-clamp: 5;
			line-clamp: 5;
		}

		.artist-stage {
			border-radius: 16px;
		}
	}
</style>
