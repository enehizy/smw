<script lang="ts">
	// Email sign-in (the default way into /admin): enter an address and get an email with a
	// one-time link. Also used to confirm an address when setting up, joining with an invite or
	// adding an email (pairs with /admin/email/*).

	type Mode = 'login' | 'setup' | 'invite' | 'add';

	let {
		mode,
		extra = () => ({}),
		email = $bindable(''),
		button = 'Email me a sign-in link',
		validate = () => ''
	}: {
		mode: Mode;
		/** More fields for the send step, e.g. the invite token or setup code. */
		extra?: () => Record<string, string>;
		email?: string;
		button?: string;
		/** Returns an error message to stop before sending. */
		validate?: () => string;
	} = $props();

	let sent = $state(false);
	let busy = $state(false);
	let error = $state('');
	let note = $state('');
	const uid = $props.id();

	async function post(path: string, body: unknown) {
		const res = await fetch(path, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		});
		const data = await res.json().catch(() => null);
		if (!res.ok) throw new Error(data?.message ?? 'Something went wrong. Please try again.');
		return data;
	}

	async function send(e?: SubmitEvent) {
		e?.preventDefault();
		error = validate() || (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? '' : 'Enter your email address.');
		if (error) return;
		busy = true;
		note = '';
		try {
			await post('/admin/email/send', { mode, email, ...extra() });
			if (sent) note = 'Sent again. Use the newest email.';
			sent = true;
		} catch (err) {
			error = (err as Error).message;
		} finally {
			busy = false;
		}
	}

</script>

{#if !sent}
	<form class="form" novalidate onsubmit={send}>
		<div class="form-field">
			<label class="form-label" for="{uid}-email">Your email</label>
			<input id="{uid}-email" class="field" type="email" autocomplete="email" inputmode="email" bind:value={email} />
		</div>
		<button class="btn block" type="submit" disabled={busy}>{busy ? 'Sending…' : button}</button>
	</form>
{:else}
	<p class="status success" role="status">
		{mode === 'login' ? 'If that email is on the team, a sign-in link is on its way to' : 'We’ve sent a link to'} <b>{email}</b>.
		Open it on this device to continue. It works for 15 minutes.
	</p>
	<p class="again">
		No email? Check your spam folder, or
		<button type="button" class="link" onclick={() => send()} disabled={busy}>send it again</button>
		· <button type="button" class="link" onclick={() => ((sent = false), (error = ''), (note = ''))}>use another email</button>
	</p>
	{#if note}<p class="status" role="status">{note}</p>{/if}
{/if}
{#if error}<p class="status error" role="alert">{error}</p>{/if}

<style>
	.form {
		display: grid;
		gap: 16px;
	}


	.again {
		margin: 0;
		color: var(--muted);
		font-size: 14px;
	}

	.link {
		padding: 0;
		border: 0;
		background: none;
		color: var(--red-text);
		font: inherit;
		font-weight: 600;
		text-decoration: underline;
		cursor: pointer;
	}
</style>
