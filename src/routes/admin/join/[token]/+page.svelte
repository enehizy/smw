<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import AdminPanel from '#lib/components/AdminPanel.svelte';
	import PageHeading from '#lib/components/PageHeading.svelte';
	import { createPasskey, passkeysSupported } from '#lib/passkey-client.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let busy = $state(false);
	let error = $state('');
	let supported = $state(true);

	onMount(() => (supported = passkeysSupported()));

	async function join() {
		busy = true;
		error = '';
		try {
			await createPasskey({ mode: 'invite', token: page.params.token ?? '' });
			location.href = '/admin';
		} catch (err) {
			error = (err as Error).message;
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>Join the team — Slesh Music Worldwide</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<PageHeading title="Admin" subtitle="Join the team" />

<div class="admin-stage">
	{#if !data.name}
		<AdminPanel
			icon="link-off"
			title="This invite link can’t be used"
			intro="It has been used already, or it has expired. Invite links work once and only for 24 hours."
		>
			<p class="status">If you were expecting to join, ask the person who invited you for a new link.</p>
		</AdminPanel>
	{:else}
		<AdminPanel
			icon="user-plus"
			title="Welcome, {data.name}"
			intro={data.rekey
				? 'Here’s your link for a new passkey. Create one on this device to sign in again.'
				: data.role === 'owner'
					? 'You’ve been invited as an owner of the Slesh Music Worldwide website. You’ll have full access to the content manager (CMS) and can manage the team. Create a passkey on this device to get started.'
					: 'You’ve been invited as an editor of the Slesh Music Worldwide website, with full access to the content manager (CMS) to edit its pages, text, images and links. Create a passkey on this device to get started.'}
		>
			<button class="btn block" type="button" onclick={join} disabled={busy || !supported}>
				{busy ? 'Waiting for your passkey…' : 'Create passkey'}
			</button>
			{#if !supported}<p class="status error">This browser doesn’t support passkeys. Use an up-to-date Chrome, Safari or Edge.</p>{/if}
			{#if error}<p class="status error" role="alert">{error}</p>{/if}

			{#snippet help()}
				<p><b>What’s a passkey?</b> Your device confirms it’s you with your face, fingerprint or PIN. There’s no password to remember.</p>
				<p>This link works once. After this, sign in at the admin page.</p>
			{/snippet}
		</AdminPanel>
	{/if}
</div>
