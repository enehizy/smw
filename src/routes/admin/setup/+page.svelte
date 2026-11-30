<script lang="ts">
	import { onMount } from 'svelte';
	import AdminPanel from '#lib/components/AdminPanel.svelte';
	import PageHeading from '#lib/components/PageHeading.svelte';
	import { createPasskey, passkeysSupported } from '#lib/passkey-client.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let name = $state('');
	let code = $state('');
	let busy = $state(false);
	let error = $state('');
	let supported = $state(true);

	onMount(() => (supported = passkeysSupported()));

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		if (!name.trim() || !code.trim()) {
			error = 'Enter your name and the setup code.';
			return;
		}
		busy = true;
		error = '';
		try {
			await createPasskey({ mode: 'setup', name, code });
			location.href = '/admin/team';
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
			title="Set up your access"
			intro="You’re the first person here. Enter your name and the setup code your developer gave you."
		>
			<form class="form" novalidate onsubmit={submit}>
				<div class="form-field">
					<label class="form-label" for="setup-name">Your name</label>
					<input id="setup-name" class="field" autocomplete="name" bind:value={name} />
				</div>
				<div class="form-field">
					<label class="form-label" for="setup-code">Setup code</label>
					<input id="setup-code" class="field" autocomplete="off" bind:value={code} />
				</div>
				<button class="btn block" type="submit" disabled={busy || !supported}>
					{busy ? 'Waiting for your passkey…' : 'Create passkey'}
				</button>
			</form>
			{#if !supported}<p class="status error">This browser doesn’t support passkeys. Use an up-to-date Chrome, Safari or Edge.</p>{/if}
			{#if error}<p class="status error" role="alert">{error}</p>{/if}

			{#snippet help()}
				<p><b>What happens next?</b> Your device asks you to confirm with your face, fingerprint or PIN. From then on you sign in that way, with no password.</p>
				<p>Afterwards you can invite the rest of your team.</p>
			{/snippet}
		</AdminPanel>
	{/if}
</div>

<style>
	.form {
		display: grid;
		gap: 16px;
	}
</style>
