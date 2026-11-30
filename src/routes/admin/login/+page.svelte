<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import AdminPanel from '#lib/components/AdminPanel.svelte';
	import PageHeading from '#lib/components/PageHeading.svelte';
	import { passkeysSupported, signInWithPasskey } from '#lib/passkey-client.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const signedOut = $derived(page.url.searchParams.has('signed_out'));
	let supported = $state(true);
	let busy = $state(false);
	let error = $state('');

	onMount(() => (supported = passkeysSupported()));

	async function signIn() {
		busy = true;
		error = '';
		try {
			await signInWithPasskey();
			location.href = '/admin'; // full load: the content manager is its own app
		} catch (e) {
			error = (e as Error).message;
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>Admin sign in — Slesh Music Worldwide</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<PageHeading title="Admin" subtitle="Sign in" />

<div class="admin-stage">
	{#if !data.configured}
		<AdminPanel icon="shield" title="Sign-in isn’t switched on yet" intro="Please ask your developer to set it up." />
	{:else if !data.hasTeam}
		<AdminPanel icon="shield" title="Welcome" intro="No one has been set up yet. If you’re the site owner, start here with the setup code from your developer.">
			<a class="btn block" href="/admin/setup">Set up my access</a>
		</AdminPanel>
	{:else}
		<AdminPanel icon="key" title="Sign in" intro="Use the passkey on this device: your face, fingerprint or PIN.">
			{#if signedOut}<p class="status success" role="status">You’ve been signed out.</p>{/if}
			<button class="btn block" type="button" onclick={signIn} disabled={busy || !supported}>
				{busy ? 'Waiting for your passkey…' : 'Sign in with passkey'}
			</button>
			{#if !supported}
				<p class="status error">This browser doesn’t support passkeys. Use an up-to-date Chrome, Safari or Edge.</p>
			{/if}
			{#if error}<p class="status error" role="alert">{error}</p>{/if}

			{#snippet help()}
				<p><b>On another computer?</b> Choose “Use a phone” when asked, then scan the code with the phone that has your passkey.</p>
				<p><b>New to the team?</b> Ask the site owner for an invite link.</p>
			{/snippet}
		</AdminPanel>
	{/if}
</div>
