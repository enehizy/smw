<script lang="ts">
	import { adminPath } from '#lib/admin-host.ts';
	import { onMount } from 'svelte';
	import AdminPanel from '#lib/components/AdminPanel.svelte';
	import EmailSignIn from '#lib/components/EmailSignIn.svelte';
	import MethodChoice from '#lib/components/MethodChoice.svelte';
	import PageHeading from '#lib/components/PageHeading.svelte';
	import { createPasskey, deviceHoldsPasskeys, passkeysSupported } from '#lib/passkey-client.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let name = $state('');
	let code = $state('');
	let busy = $state(false);
	let error = $state('');
	let supported = $state(true);
	/** This device can hold a passkey; null until checked. */
	let holds = $state<boolean | null>(null);
	let method = $state<'email' | 'passkey' | null>(null);

	onMount(async () => {
		supported = passkeysSupported();
		holds = await deviceHoldsPasskeys();
	});

	const missing = () => (!name.trim() || !code.trim() ? 'Enter your name and the setup code.' : '');

	async function withPasskey(e?: SubmitEvent) {
		e?.preventDefault();
		error = missing();
		if (error) return;
		busy = true;
		try {
			await createPasskey({ mode: 'setup', name, code });
			location.href = adminPath('/admin/team', location.hostname);
		} catch (err) {
			error = (err as Error).message;
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>Admin setup — Slesh Music Worldwide</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<PageHeading title="Admin" subtitle="First setup" />

<div class="admin-stage">
	{#if !data.configured}
		<AdminPanel icon="shield" title="Sign-in isn’t switched on yet" intro="Ask your developer to set it up, then come back to this page." />
	{:else}
		<AdminPanel
			icon="shield"
			medium
			title="Set up your access"
			intro={data.email
				? `You’re the first person here. Enter your name and the setup code your developer gave you, then ${holds === false ? 'your email' : 'choose how you’ll sign in'}.`
				: 'You’re the first person here. Enter your name and the setup code your developer gave you.'}
		>
			<div class="form">
				<div class="form-field">
					<label class="form-label" for="setup-name">Your name</label>
					<input id="setup-name" class="field" autocomplete="name" bind:value={name} />
				</div>
				<div class="form-field">
					<label class="form-label" for="setup-code">Setup code</label>
					<input id="setup-code" class="field" autocomplete="off" bind:value={code} />
				</div>
			</div>
			{#if data.email}
				{#if holds}<MethodChoice bind:value={method} />{/if}
				{#if holds === false || method === 'email'}
					<EmailSignIn mode="setup" extra={() => ({ name, code })} validate={missing} button="Email me a link to finish" />
				{:else if method === 'passkey'}
					<button class="btn block" type="button" onclick={() => withPasskey()} disabled={busy}>
						{busy ? 'Waiting for your passkey…' : 'Create passkey'}
					</button>
				{/if}
			{:else}
				<button class="btn block" type="button" onclick={() => withPasskey()} disabled={busy || !supported}>
					{busy ? 'Waiting for your passkey…' : 'Create passkey'}
				</button>
				{#if !supported}<p class="status error">This browser doesn’t support passkeys. Use an up-to-date Chrome, Safari or Edge.</p>{/if}
			{/if}
			{#if error}<p class="status error" role="alert">{error}</p>{/if}

			{#snippet help()}
				{#if data.email}
					<p><b>What happens next?</b> {holds === false ? 'We email you a link to confirm your address. From then on you sign in with your email.' : 'You can add the other way to sign in later from the Team page.'}</p>
				{:else}
					<p><b>What happens next?</b> Your device asks you to confirm with your face, fingerprint or PIN. From then on you sign in that way, with no password.</p>
				{/if}
				<p>Afterwards you can invite the rest of your team.</p>
			{/snippet}
		</AdminPanel>
	{/if}
</div>

<style>
	.form {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 16px;
	}

	@media (max-width: 480px) {
		.form {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
