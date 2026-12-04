<script lang="ts">
	import { adminPath } from '#lib/admin-host.ts';
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import AdminPanel from '#lib/components/AdminPanel.svelte';
	import PageHeading from '#lib/components/PageHeading.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let busy = $state(false);
	const label = $derived(data.kind === 'login' ? 'Sign in' : 'Confirm my email');
</script>

<svelte:head>
	<title>Admin sign in — Slesh Music Worldwide</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<PageHeading title="Admin" subtitle={data.kind === 'login' ? 'Sign in' : 'Confirm your email'} />

<div class="admin-stage">
	{#if !data.valid}
		<AdminPanel icon="link-off" title="This link can’t be used" intro="It has been used already, or it has expired. Links from the email work once, for 15 minutes.">
			<a class="btn block" href={adminPath('/admin/login', page.url.hostname)}>Send a new email</a>
		</AdminPanel>
	{:else}
		<AdminPanel icon="key" title={label} intro="Press the button to continue on this device.">
			<form
				method="POST"
				use:enhance={() => {
					busy = true;
					return async ({ update }) => {
						await update();
						busy = false;
					};
				}}
			>
				<button class="btn block" type="submit" disabled={busy}>{busy ? 'One moment…' : label}</button>
			</form>
			{#if form?.error}<p class="status error" role="alert">{form.error}</p>{/if}
		</AdminPanel>
	{/if}
</div>
