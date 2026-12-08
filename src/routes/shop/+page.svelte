<script lang="ts">
	import MerchCard from '#lib/components/MerchCard.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import PageHeading from '#lib/components/PageHeading.svelte';
	import SuccessState from '#lib/components/SuccessState.svelte';
	import { frameStyle, lines, merch, shopPage as shop, site } from '#lib/content.ts';
	import { track } from '#lib/analytics.ts';
	import Seo from '#lib/components/Seo.svelte';

	let email = $state('');
	let website = $state(''); // honeypot: hidden from people, filled in by bots
	let error = $state('');
	let sending = $state(false);
	let successOpen = $state(false);

	// Saves the address to the launch list (src/routes/api/notify). Once it is saved, the form is
	// cleared and the thank-you opens in a modal, like the other forms' success messages.
	async function submit(e: SubmitEvent) {
		e.preventDefault();
		if (sending) return;
		if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
			error = 'Please enter a valid e-mail address.';
			return;
		}
		error = '';
		sending = true;
		try {
			const res = await fetch('/api/notify', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ email: email.trim(), website })
			});
			if (res.ok) {
				track('Launch sign-up');
				email = '';
				successOpen = true;
			} else {
				const body = await res.json().catch(() => null);
				error = body?.message ?? 'We couldn’t save your sign-up. Please try again later.';
			}
		} catch {
			error = 'No connection. Please check your internet and try again.';
		} finally {
			sending = false;
		}
	}
</script>

<Seo
	title="{merch.length ? shop.storeTitle : 'Shop'} — {site.name}"
	description={merch.length ? shop.storeSubtitle : shop.description}
	image={shop.backgroundImage}
/>

{#snippet launch()}
	<!-- Figma (Prototype → SHOP): full-bleed photo, outlined title, translucent "coming soon" band, light sign-up card. -->
	<section class="launch" class:photo={shop.backgroundImage}>
		{#if shop.backgroundImage}
			<img class="bg" src={shop.backgroundImage} alt="" style={frameStyle(shop.backgroundFraming)} />
		{/if}

		<div class="announce">
			<svelte:element this={merch.length ? 'h2' : 'h1'} class="big"
				>{#each lines(shop.title) as line, i (i)}{#if i}<br />{/if}{line}{/each}</svelte:element
			>
			<p class="type">{shop.tagline}</p>
		</div>

		<p class="soon">{shop.badge}</p>


		<div class="notify">
			<form novalidate onsubmit={submit}>
				<p class="caption">{shop.notifyText}</p>
				<h2 class="title-md">{shop.notifyHeading}</h2>
				<label class="visually-hidden" for="notify-email">E-mail address</label>
				<input
					id="notify-email"
					class="field"
					class:invalid={error}
					type="email"
					autocomplete="email"
					placeholder={shop.emailPlaceholder}
					bind:value={email}
					aria-invalid={!!error}
				/>
				{#if error}<p class="field-error" role="alert">{error}</p>{/if}
				<div class="hp" aria-hidden="true">
					<label for="notify-website">Website</label>
					<input id="notify-website" tabindex="-1" autocomplete="off" bind:value={website} />
				</div>
				<button class="btn" type="submit" disabled={sending}>{sending ? 'Sending…' : shop.buttonLabel}</button>
			</form>
		</div>
	</section>
{/snippet}

{#if merch.length}
	<!-- Products from the CMS "Merch" collection, then (optionally) the coming-soon banner to tease the next drop. -->
	<PageHeading title={shop.storeTitle} subtitle={shop.storeSubtitle} />

	<section class="section">
		<div class="store">
			{#each merch as item (item.slug)}
				<MerchCard
					{item}
					buyLabel={shop.buyLabel}
					soldOutLabel={shop.soldOutLabel}
					comingSoonLabel={shop.comingSoonLabel}
				/>
			{/each}
		</div>
	</section>

	{#if shop.bannerWithProducts}{@render launch()}{/if}
{:else}
	<!-- No products yet: only the coming-soon banner. -->
	{@render launch()}
{/if}

<Modal bind:open={successOpen} label="Signed up" width={480}>
	<div class="success-card">
		<SuccessState title={shop.successTitle} message={shop.successMessage} />
	</div>
</Modal>

<style>
	.hp {
		position: absolute;
		left: -10000px;
		width: 1px;
		height: 1px;
		overflow: hidden;
	}

	.store {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 40px 24px;
	}

	@media (max-width: 1024px) {
		.store {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}

	@media (max-width: 600px) {
		.store {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 32px 16px;
		}
	}

	/* The text sits on a photo, so its colours are fixed rather than following the light/dark theme. */
	.launch {
		position: relative;
		isolation: isolate;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 56px;
		min-height: 712px;
		padding: 72px var(--gutter) 32px;
		overflow: hidden;
		background: var(--placeholder);
	}

	.bg {
		position: absolute;
		inset: 0;
		z-index: -1;
		width: 100%;
		height: 100%;
		object-fit: cover;
		/* Keep faces in frame when a wide screen crops the photo top and bottom. */
		object-position: 50% 38%;
		/* Soft blur from the design so the text reads; the slight scale hides the blurred edges. */
		filter: blur(3px); /* matched to the Figma SHOP frame (its layer blur ≈ 6) */
		transform: scale(1.03);
	}

	.announce {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
	}

	.big {
		font-family: var(--font-display);
		font-weight: 400;
		font-size: clamp(56px, 6vw, 88px);
		line-height: 1.08;
		letter-spacing: 0.02em;
		color: #000;
		/* White outline from the design, drawn behind the black fill. */
		-webkit-text-stroke: 5px #fff;
		paint-order: stroke fill;
	}

	.type {
		font-family: var(--font-heading);
		font-weight: 500;
		font-size: clamp(20px, 1.8vw, 26px);
		line-height: 1.3;
		color: #000;
	}

	/* No photo yet: plain theme colours. */
	.launch:not(.photo) .big,
	.launch:not(.photo) .type {
		color: var(--ink);
		-webkit-text-stroke: 0;
	}

	/* Full-width translucent band. */
	.soon {
		align-self: stretch;
		margin-inline: calc(-1 * var(--gutter));
		padding: 6px var(--gutter);
		background: rgb(0 0 0 / 0.4);
		color: #fff;
		font-family: var(--font-heading);
		font-weight: 600;
		font-size: clamp(34px, 3.4vw, 48px);
		line-height: 1.4;
		letter-spacing: 0.04em;
		text-align: center;
	}

	.notify {
		/* Light card on any theme: re-point the theme colours its contents use. */
		--ink: #121212;
		--muted: #4a4a4a;
		--line: #d9d9d9;
		width: min(100%, 480px);
		margin-top: auto;
		border: 1px solid #121212;
		border-radius: 25px;
		background: #f3f3f3;
		color: var(--ink);
	}

	form {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 16px;
		padding: 24px;
		text-align: center;
	}

	.caption {
		color: var(--ink);
	}

	form .title-md {
		font-size: 19px;
		line-height: 26px;
	}

	form .field {
		background: #f7f7f7;
		border-color: var(--line);
		color: var(--ink);
	}

	form .field::placeholder {
		color: #6b6b6b;
	}

	.success-card {
		border-radius: 25px;
		background: var(--blush);
	}

	@media (max-width: 600px) {
		.launch {
			gap: 40px;
			padding-top: 72px;
		}

		form .btn {
			min-width: 140px;
		}
	}
</style>
