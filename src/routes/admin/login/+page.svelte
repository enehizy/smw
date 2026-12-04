<script lang="ts">
	import { adminPath } from '#lib/admin-host.ts';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import AdminPanel from '#lib/components/AdminPanel.svelte';
	import EmailSignIn from '#lib/components/EmailSignIn.svelte';
	import PageHeading from '#lib/components/PageHeading.svelte';
	import { deviceHoldsPasskeys, passkeysSupported, signInWithPasskey } from '#lib/passkey-client.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const signedOut = $derived(page.url.searchParams.has('signed_out'));
	let supported = $state(true);
	let holds = $state(false);
	let busy = $state(false);
	let error = $state('');

	onMount(async () => {
		supported = passkeysSupported();
		holds = await deviceHoldsPasskeys();
	});

	async function signIn() {
		busy = true;
		error = '';
		try {
			await signInWithPasskey();
			location.href = adminPath('/admin', location.hostname); // full load: opens the dashboard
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
			<a class="btn block" href={adminPath('/admin/setup', page.url.hostname)}>Set up my access</a>
		</AdminPanel>
	{:else}
		<AdminPanel
			icon="key"
			title="Sign in"
			intro={data.email ? 'Enter your email and we’ll send you a link to sign in.' : 'Use the passkey on this device: your face, fingerprint or PIN.'}
		>
			{#if signedOut}<p class="status success" role="status">You’ve been signed out.</p>{/if}
			{#if data.email}
				<EmailSignIn mode="login" />
				{#if holds}
					<p class="or-divider">or</p>
					<button class="btn btn-outline block" type="button" onclick={signIn} disabled={busy}>
						{busy ? 'Waiting for your passkey…' : 'Sign in with a passkey'}
					</button>
				{/if}
			{:else}
				<button class="btn block" type="button" onclick={signIn} disabled={busy || !supported}>
					{busy ? 'Waiting for your passkey…' : 'Sign in with passkey'}
				</button>
				{#if !supported}
					<p class="status error">This browser doesn’t support passkeys. Use an up-to-date Chrome, Safari or Edge.</p>
				{/if}
			{/if}
			{#if error}<p class="status error" role="alert">{error}</p>{/if}
			<p class="newcomer"><b>New to the team?</b> You can’t sign up here. Ask an owner of the site to send you an invite link.</p>

			{#snippet help()}
				{#if data.email}
					<p><b>Added a passkey?</b> Sign in with your face, fingerprint or PIN instead of waiting for an email. Add one from the Team page once you’re in.</p>
				{:else}
					<p><b>On another computer?</b> Choose “Use a phone” when asked, then scan the code with the phone that has your passkey.</p>
				{/if}
			{/snippet}
		</AdminPanel>
	{/if}
</div>

<style>
	.newcomer {
		margin: 0;
		padding: 10px 14px;
		border-radius: 10px;
		background: var(--blush);
		font-size: 14px;
		line-height: 20px;
	}
</style>
