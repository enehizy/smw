<script lang="ts">
	import { page } from '$app/state';
	import { contactPage as contact, contactForm, site } from '#lib/content.ts';
	import PageHeading from '#lib/components/PageHeading.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import EmailForm from '#lib/components/EmailForm.svelte';
	import CallCard from '#lib/components/CallCard.svelte';
	import Seo from '#lib/components/Seo.svelte';

	const presetSubject = page.url.searchParams.get('subject') ?? '';
	let emailOpen = $state(false);
	let callOpen = $state(false);

	$effect(() => {
		if (presetSubject) emailOpen = true;
	});
</script>

<Seo title="{contact.title} — {site.name}" description="{contact.subtitle} Bookings, collaborations, brand partnerships and music licensing with {site.name}." />

<PageHeading title={contact.title} subtitle={contact.subtitle} />

<section class="section">
	<div class="options">
		<button class="option" type="button" aria-haspopup="dialog" onclick={() => (emailOpen = true)}>
			<span class="icon"><Icon name="email" /></span>
			<span class="text">
				<span class="title-md">{contact.emailOptionTitle}</span>
				<span class="caption">{contact.emailOptionText}</span>
			</span>
		</button>

		<button class="option" type="button" aria-haspopup="dialog" onclick={() => (callOpen = true)}>
			<span class="icon"><Icon name="call" /></span>
			<span class="text">
				<span class="title-md">{contact.callOptionTitle}</span>
			</span>
		</button>

		<div class="option static">
			<span class="icon"><Icon name="location" /></span>
			<span class="text">
				<span class="title-md">{contact.visitOptionTitle}</span>
				<span class="caption">{site.address}</span>
			</span>
		</div>
	</div>
</section>

<Modal bind:open={emailOpen} label={contactForm.emailFormTitle}>
	<EmailForm idPrefix="contact-email" subject={presetSubject} inModal />
</Modal>

<Modal bind:open={callOpen} label={contactForm.callCardTitle} width={480}>
	<CallCard />
</Modal>

<style>
	.section {
		padding-block: 48px;
		min-height: 560px;
	}

	.options {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		align-items: start;
		gap: 24px;
	}

	.option {
		display: flex;
		align-items: center;
		gap: 16px;
		min-height: 130px;
		padding: 24px;
		border: 0;
		border-radius: var(--radius);
		background: var(--blush);
		text-align: left;
		cursor: pointer;
		transition:
			box-shadow 0.2s ease,
			transform 0.2s ease;
	}

	button.option:hover {
		box-shadow: 0 8px 24px rgb(148 21 37 / 0.12);
		transform: translateY(-2px);
	}

	.option.static {
		cursor: default;
	}

	.icon {
		display: grid;
		place-items: center;
		width: 26px;
		flex: none;
		color: var(--red-text);
	}

	.text {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	@media (max-width: 1024px) {
		.options {
			grid-template-columns: 1fr;
		}

		.option {
			min-height: 104px;
		}
	}
</style>
