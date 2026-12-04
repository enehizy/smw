<script lang="ts">
	import { adminPath } from '#lib/admin-host.ts';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import AdminPanel from '#lib/components/AdminPanel.svelte';
	import EmailSignIn from '#lib/components/EmailSignIn.svelte';
	import MethodChoice from '#lib/components/MethodChoice.svelte';
	import PageHeading from '#lib/components/PageHeading.svelte';
	import { createPasskey, deviceHoldsPasskeys, passkeysSupported } from '#lib/passkey-client.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let busy = $state(false);
	let error = $state('');
	let supported = $state(true);
	/** This device can hold a passkey; null until checked. */
	let holds = $state<boolean | null>(null);
	let method = $state<'email' | 'passkey' | null>(null);
	const token = $derived(page.params.token ?? '');

	onMount(async () => {
		supported = passkeysSupported();
		holds = await deviceHoldsPasskeys();
	});

	async function join() {
		busy = true;
		error = '';
		try {
			await createPasskey({ mode: 'invite', token });
			location.href = adminPath('/admin', location.hostname);
		} catch (err) {
			error = (err as Error).message;
			busy = false;
		}
	}

	const welcome = $derived(
		data.rekey
			? 'Here’s your link to sign in again.'
			: data.role === 'owner'
				? 'You’ve been invited as an owner of the Slesh Music Worldwide website. You’ll have full access to the content manager (CMS) and can manage the team.'
				: 'You’ve been invited as an editor of the Slesh Music Worldwide website, with full access to the content manager (CMS) to edit its pages, text, images and links.'
	);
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
			medium
			title="Welcome, {data.name}"
			intro={data.email ? `${welcome} ${holds === false ? 'Enter your email to get started.' : 'Choose how you’ll sign in to get started.'}` : `${welcome} Create a passkey on this device to get started.`}
		>
			{#if data.email}
				{#if holds}<MethodChoice bind:value={method} />{/if}
				{#if holds === false || method === 'email'}
					<EmailSignIn mode="invite" extra={() => ({ token })} button="Email me a link to join" />
				{:else if method === 'passkey'}
					<button class="btn block" type="button" onclick={join} disabled={busy}>
						{busy ? 'Waiting for your passkey…' : 'Create passkey'}
					</button>
				{/if}
			{:else}
				<button class="btn block" type="button" onclick={join} disabled={busy || !supported}>
					{busy ? 'Waiting for your passkey…' : 'Create passkey'}
				</button>
				{#if !supported}<p class="status error">This browser doesn’t support passkeys. Use an up-to-date Chrome, Safari or Edge.</p>{/if}
			{/if}
			{#if error}<p class="status error" role="alert">{error}</p>{/if}

			{#snippet help()}
				{#if data.email}
					<p><b>What happens next?</b> {holds === false ? 'We email you a link each time you sign in.' : 'You can add the other way to sign in later from the Team page.'}</p>
				{:else}
					<p><b>What’s a passkey?</b> Your device confirms it’s you with your face, fingerprint or PIN. There’s no password to remember.</p>
				{/if}
				<p>This link works once. After this, sign in at the admin page.</p>
			{/snippet}
		</AdminPanel>
	{/if}
</div>
