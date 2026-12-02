<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import PageHeading from '#lib/components/PageHeading.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import { createPasskey } from '#lib/passkey-client.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const isOwner = $derived(data.me.role === 'owner');
	let confirmRemove = $state<string | null>(null);
	let copied = $state(false);
	let deviceMessage = $state('');
	let deviceBusy = $state(false);
	let inviteOpen = $state(false);

	function openInvite() {
		copied = false;
		form = null; // clear an earlier invite link before creating a new one
		inviteOpen = true;
	}

	const when = (iso: string) =>
		new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
	const hoursLeft = (iso: string) => Math.max(1, Math.round((Date.parse(iso) - Date.now()) / 3600_000));

	async function copy(text: string) {
		try {
			await navigator.clipboard.writeText(text);
			copied = true;
		} catch {
			copied = false;
		}
	}

	async function addDevice() {
		deviceBusy = true;
		deviceMessage = '';
		try {
			await createPasskey({ mode: 'device' });
			deviceMessage = 'Passkey added. You can now sign in on this device too.';
			await invalidateAll();
		} catch (err) {
			deviceMessage = (err as Error).message;
		} finally {
			deviceBusy = false;
		}
	}
</script>

<svelte:head>
	<title>Team access — Slesh Music Worldwide</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<PageHeading title="Admin" subtitle="Team access">
	{#snippet action()}
		<a class="btn open-cms" href="/admin">
			Open content manager
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
		</a>
	{/snippet}
</PageHeading>

<section class="section stack" aria-labelledby="team-heading">
	<div class="team-head">
		<div class="intro">
			<h2 id="team-heading" class="section-heading">Team access</h2>
			<p class="body-text">Signed in as <b>{data.me.name}</b>. Everyone here can edit the website.</p>
		</div>
	</div>

	<!-- Secondary actions as light links, like the site's "View all" links. -->
	<div class="links">
		{#if isOwner}
			<button class="tlink" type="button" onclick={openInvite}>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>Invite someone
			</button>
		{/if}
		<a class="tlink" href="/admin/insights">
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10m6 10V4m6 16v-7m4 7H2" /></svg>Website insights
		</a>
		<button class="tlink" type="button" onclick={addDevice} disabled={deviceBusy}>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm4 15h2" /></svg>
			{deviceBusy ? 'Waiting for your passkey…' : 'Add a passkey on this device'}
		</button>
	</div>

	{#if deviceMessage}<p class="status" role="status">{deviceMessage}</p>{/if}
	{#if form?.error && !inviteOpen}<p class="status error" role="alert">{form.error}</p>{/if}
	{#if form?.done}<p class="status success" role="status">{form.done}</p>{/if}

	<ul class="people">
		{#each data.members as m (m.id)}
			<li class="person">
				<div class="who">
					<p class="card-title">
						{m.name}{#if m.id === data.me.id}<span class="you">(you)</span>{/if}
						<span class="badge" class:owner={m.role === 'owner'}>{m.role === 'owner' ? 'Owner' : 'Editor'}</span>
					</p>
					<p class="card-text">{m.devices} {m.devices === 1 ? 'passkey' : 'passkeys'} · last signed in {when(m.lastUsedAt)}</p>
				</div>
				{#if m.id === data.me.id}
					<a class="signout" href="/admin/logout">
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg>
						Sign out
					</a>
				{:else if isOwner && m.role !== 'owner'}
					<div class="end">
						{#if confirmRemove === m.id}
							<form method="POST" action="?/remove" use:enhance={() => async ({ update }) => { confirmRemove = null; await update(); }}>
								<input type="hidden" name="id" value={m.id} />
								<span class="card-text">Remove {m.name}?</span>
								<button class="small danger" type="submit">Remove</button>
								<button class="small" type="button" onclick={() => (confirmRemove = null)}>Keep</button>
							</form>
						{:else}
							<button class="small" type="button" onclick={() => (confirmRemove = m.id)}>Remove</button>
						{/if}
					</div>
				{/if}
			</li>
		{/each}
		{#each data.invites as i (i.token)}
			<li class="person invited">
				<div class="who">
					<p class="card-title">{i.name}<span class="badge invite">Invited</span></p>
					<p class="card-text">Hasn’t joined yet · link expires in {hoursLeft(i.expiresAt)}h</p>
				</div>
				{#if isOwner}
					<form class="end" method="POST" action="?/cancel" use:enhance>
						<input type="hidden" name="token" value={i.token} />
						<button class="small" type="submit">Cancel invite</button>
					</form>
				{/if}
			</li>
		{/each}
	</ul>
</section>

<!-- Invite: a name, then the one-time link, in a dialog. -->
<Modal bind:open={inviteOpen} label="Invite someone" width={520}>
	<div class="dialog">
		<h2 class="dialog-title">Invite someone</h2>
		{#if form?.invited}
			<p class="dialog-text">Send this link to <b>{form.invited.name}</b> privately. It works once and expires in 24 hours.</p>
			<div class="link-row">
				<code>{form.invited.link}</code>
				<button class="small" type="button" onclick={() => copy(form!.invited!.link)}>{copied ? 'Copied' : 'Copy link'}</button>
			</div>
			<button class="btn block" type="button" onclick={() => (inviteOpen = false)}>Done</button>
		{:else}
			<p class="dialog-text">They’ll get a one-time link to create their own passkey. No password needed.</p>
			<form class="invite" method="POST" action="?/invite" use:enhance={() => async ({ update }) => update({ reset: false })}>
				<div class="form-field">
					<label class="form-label" for="invite-name">Their name</label>
					<input id="invite-name" class="field" name="name" placeholder="e.g. Kemi" autocomplete="off" />
				</div>
				{#if form?.error}<p class="status error" role="alert">{form.error}</p>{/if}
				<button class="btn block" type="submit">Create invite link</button>
			</form>
		{/if}
	</div>
</Modal>

<style>
	/* Heading on the left, actions on the right (as the home page sections). */
	.team-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 16px 24px;
	}

	.intro {
		display: grid;
		gap: 4px;
	}

	.intro p {
		margin: 0;
	}

	/* The one main action: compact, with an arrow that nudges on hover. */
	.open-cms {
		gap: 10px;
		min-height: 48px;
		padding-inline: 24px 20px;
		font-size: 17px;
	}

	.open-cms svg {
		width: 20px;
		height: 20px;
		transition: transform 0.15s ease;
	}

	.open-cms path {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.open-cms:hover svg {
		transform: translateX(3px);
	}

	@media (prefers-reduced-motion: reduce) {
		.open-cms svg {
			transition: none;
		}
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px 28px;
	}

	.tlink {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 0;
		border: 0;
		background: none;
		color: var(--red-text);
		font-family: var(--font-heading);
		font-weight: 500;
		font-size: 17px;
		line-height: 28px;
		cursor: pointer;
	}

	.tlink:hover {
		text-decoration: underline;
		text-underline-offset: 4px;
	}

	.tlink:disabled {
		cursor: progress;
		opacity: 0.7;
	}

	.tlink svg {
		width: 18px;
		height: 18px;
	}

	.tlink path {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	/* People: soft pink cards, like the news cards. */
	.people {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 380px), 1fr));
		gap: 16px;
		margin-block: 0; /* keep the page's centring (margin-inline: auto) */
		padding: 0;
		list-style: none;
	}

	.person {
		display: flex;
		align-items: center;
		gap: 16px;
		padding: 20px 24px;
		border-radius: var(--radius);
		background: var(--blush);
	}

	.person.invited {
		border: 1px dashed var(--line-strong);
		background: transparent;
	}


	.who {
		flex: 1;
		min-width: 0;
	}

	.who p {
		margin: 0;
	}

	.who .card-title {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 8px;
	}

	.who .card-text {
		font-size: 15px;
		line-height: 22px;
	}

	.you {
		font-weight: 400;
		color: var(--muted);
	}

	/* Badges in the style of the "Coming soon" tag on the menu. */
	.badge {
		padding: 2px 9px;
		border-radius: 999px;
		background: var(--blush-strong);
		color: var(--red-text);
		font-family: var(--font-heading);
		font-weight: 600;
		font-size: 12px;
		line-height: 18px;
		letter-spacing: 0.02em;
		white-space: nowrap;
	}

	.badge.owner {
		background: var(--red);
		color: var(--on-accent);
	}

	.badge.invite {
		border: 1px solid var(--red);
		background: transparent;
	}

	/* Sign out: a small pill on your own card, icon plus a tiny label. */
	.signout {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		flex: none;
		padding: 6px 12px 6px 10px;
		border: 1px solid var(--red);
		border-radius: 999px;
		color: var(--red-text);
		font-family: var(--font-heading);
		font-weight: 600;
		font-size: 12px;
		line-height: 16px;
		letter-spacing: 0.02em;
		white-space: nowrap;
		transition: background-color 0.15s ease, color 0.15s ease;
	}

	.signout:hover {
		background: var(--red);
		color: var(--on-accent);
	}

	.signout svg {
		width: 16px;
		height: 16px;
	}

	.signout path {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.end {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		align-items: center;
		gap: 8px;
	}

	.end form {
		display: contents;
	}

	.small {
		padding: 6px 14px;
		border: 1px solid var(--red);
		border-radius: var(--radius);
		background: transparent;
		color: var(--red-text);
		font: 500 14px var(--font-heading);
		white-space: nowrap;
		cursor: pointer;
	}

	.small:hover {
		background: var(--bg);
	}

	.small.danger {
		background: var(--red);
		color: var(--on-accent);
	}

	.link-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}

	.link-row code {
		flex: 1;
		min-width: 0;
		padding: 10px 12px;
		border: 1px solid var(--line);
		border-radius: 5px;
		background: var(--blush);
		font-size: 14px;
		overflow-wrap: anywhere;
	}

	@media (max-width: 600px) {
		.person {
			flex-wrap: wrap;
			padding: 16px;
		}

		.end {
			width: 100%;
		}
	}

	/* Invite dialog */
	.dialog {
		display: grid;
		gap: 16px;
		padding: 32px;
		border-radius: 20px;
		background: var(--bg);
	}

	.dialog-title {
		margin: 0;
		padding-right: 40px;
		font-family: var(--font-heading);
		font-weight: 600;
		font-size: 24px;
		line-height: 32px;
	}

	.dialog-text {
		margin: 0;
		color: var(--ink);
	}

	.invite {
		display: grid;
		gap: 16px;
	}

	.link-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}

	.link-row code {
		flex: 1;
		min-width: 0;
		padding: 8px 10px;
		border: 1px solid var(--line);
		border-radius: 8px;
		background: var(--bg);
		font-size: 14px;
		overflow-wrap: anywhere;
	}
</style>
