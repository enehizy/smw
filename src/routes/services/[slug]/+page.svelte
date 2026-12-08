<script lang="ts">
	import PageHeading from '#lib/components/PageHeading.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import EmailForm from '#lib/components/EmailForm.svelte';
	import { aboutPage, frameStyle, services, site } from '#lib/content.ts';
	import type { PageProps } from './$types';
	import Seo from '#lib/components/Seo.svelte';
	import { SITE_URL, organizationData } from '#lib/seo.ts';

	let { data }: PageProps = $props();
	const service = $derived(data.service);
	let emailOpen = $state(false);
	const serviceData = $derived({
		'@type': 'Service',
		name: service.title,
		description: service.description,
		url: `${SITE_URL}/services/${service.slug}`,
		provider: organizationData()
	});
</script>

<Seo
	title="{service.title} — {site.name}"
	description={service.description}
	image={service.image}
	imageAlt={service.title}
	data={serviceData}
/>

<PageHeading
	title={aboutPage.servicePageTitle}
	subtitle={service.title}
	back={{ href: '/about#services-heading', label: aboutPage.serviceBackLabel }}
/>

<section class="section">
	<div class="service">
		<div class="copy">
			<p class="body-text">{service.description}</p>
			<button class="btn" type="button" onclick={() => (emailOpen = true)}>{service.buttonLabel}</button>
			<nav class="others" aria-label="Other services">
				{#each services.filter((s) => s.slug !== service.slug) as s (s.slug)}
					<a href="/services/{s.slug}">{s.title} →</a>
				{/each}
			</nav>
		</div>
		<div class="photo">
			<img src={service.image} alt="" width="692" height="480" style={frameStyle(service.imageFraming)} />
		</div>
	</div>
</section>

<Modal bind:open={emailOpen} label="Send an e-mail">
	{#key service.slug}
		<EmailForm idPrefix="service-email" subject={service.subject} inModal />
	{/key}
</Modal>

<style>
	.section {
		padding-block: 64px;
	}

	.service {
		display: grid;
		grid-template-columns: 500fr 692fr;
		align-items: center;
		gap: 48px;
		min-height: 576px;
	}

	.copy {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 40px;
	}

	.others {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 24px;
		margin-top: -8px;
		font-family: var(--font-heading);
		font-weight: 500;
		font-size: 15px;
		color: var(--red-text);
	}

	.others a:hover {
		text-decoration: underline;
	}

	/* Clips a zoomed photo (Photo framing in the CMS). */
	.photo {
		overflow: hidden;
		aspect-ratio: 692 / 480;
		border-radius: var(--radius);
	}

	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	@media (max-width: 900px) {
		.service {
			grid-template-columns: 1fr;
			min-height: 0;
		}

		.photo {
			order: -1;
		}

		.copy {
			gap: 28px;
		}
	}

	@media (max-width: 600px) {
		.section {
			padding-block: 32px;
		}

		.copy .btn {
			align-self: stretch;
		}
	}
</style>
