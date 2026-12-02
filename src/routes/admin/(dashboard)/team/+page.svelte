<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import Modal from '#lib/components/Modal.svelte';
	import { site } from '#lib/content.ts';
	import { createPasskey } from '#lib/passkey-client.ts';
	import TopBar from '../TopBar.svelte';
	import { ICONS } from '../menu.ts';
	import type { PageProps } from './$types';

	// Team: who can sign in to the admin, pending invites, and adding people (owner only).
	let { data, form }: PageProps = $props();

	const isOwner = $derived(data.me.owner);
	let confirmRemove = $state<string | null>(null);
	let copied = $state(false);
	let deviceMessage = $state('');
	let deviceFailed = $state(false);
	let deviceBusy = $state(false);
	let inviteOpen = $state(false);

	function openInvite() {
		copied = false;
		form = null; // clear an earlier invite link before creating a new one
		inviteOpen = true;
	}

	const when = (iso: string) => {
		const hours = (Date.now() - Date.parse(iso)) / 3600_000;
		if (hours < 1) return 'within the hour';
		if (hours < 24) return `${Math.round(hours)}h ago`;
		if (hours < 24 * 7) return `${Math.round(hours / 24)}d ago`;
		return `${new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
	};
	const hoursLeft = (iso: string) => Math.max(1, Math.round((Date.parse(iso) - Date.now()) / 3600_000));
	const passkeys = $derived(data.members.reduce((n, m) => n + m.devices, 0));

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
		deviceFailed = false;
		try {
			await createPasskey({ mode: 'device' });
			deviceMessage = 'Passkey added. You can now sign in on this device too.';
			await invalidateAll();
		} catch (err) {
			deviceMessage = (err as Error).message;
			deviceFailed = true;
		} finally {
			deviceBusy = false;
		}
	}
</script>

<svelte:head>
	<title>Team · Dashboard — {site.name}</title>
</svelte:head>

{#snippet icon(d: string)}
	<svg viewBox="0 0 24 24" aria-hidden="true"><path {d} /></svg>
{/snippet}

{#snippet sub()}Everyone on the team can edit the website and see its statistics.{/snippet}

{#snippet controls()}
	{#if !data.demo}
		<button type="button" class="action" onclick={addDevice} disabled={deviceBusy}>
			{@render icon(ICONS.key)}{deviceBusy ? 'Waiting for your passkey…' : 'Add a passkey on this device'}
		</button>
	{/if}
	{#if isOwner}
		<button type="button" class="action primary" onclick={openInvite}>{@render icon(ICONS.plus)}Invite member</button>
	{/if}
{/snippet}

<TopBar title="Team" {sub} {controls} />

<main id="main" tabindex="-1">
	{#if data.demo}
		<p class="notice">Demo: a made-up team for trying this dashboard on your computer. Buttons here don’t change anything.</p>
	{/if}
	{#if deviceMessage}<p class="status" class:error={deviceFailed} role="status">{deviceMessage}</p>{/if}
	{#if form?.error && !inviteOpen}<p class="status error" role="alert">{form.error}</p>{/if}
	{#if form?.done}<p class="status" role="status">{form.done}</p>{/if}

	<ul class="tiles" aria-label="Team totals">
		<li class="panel tile"><span class="tile-label">Members</span><span class="tile-value">{data.members.length}</span></li>
		<li class="panel tile"><span class="tile-label">Pending invites</span><span class="tile-value">{data.invites.length}</span></li>
		<li class="panel tile"><span class="tile-label">Passkeys</span><span class="tile-value">{passkeys}</span></li>
	</ul>

	<div class="cols">
		<section class="panel" aria-labelledby="members-heading">
			<header class="panel-head">
				<div>
					<h2 id="members-heading">Members</h2>
					<p class="muted">Signed in as {data.me.name}</p>
				</div>
			</header>

			<ul class="people">
				{#each data.members as m (m.id)}
					<li class="person">
						<span class="avatar" class:owner={m.role === 'owner'} aria-hidden="true">{m.name.charAt(0).toUpperCase()}</span>
						<div class="who">
							<p class="name">
								{m.name}{#if m.id === data.me.id}<span class="you">you</span>{/if}
								<span class="badge" class:owner={m.role === 'owner'}>{m.role === 'owner' ? 'Owner' : 'Editor'}</span>
							</p>
							<p class="muted">
								{m.devices}
								{m.devices === 1 ? 'passkey' : 'passkeys'} · last active {when(m.lastUsedAt)}
							</p>
						</div>
						{#if m.id === data.me.id}
							{#if !data.demo}<a class="small" href="/admin/logout">Sign out</a>{/if}
						{:else if isOwner && m.role !== 'owner'}
							{#if confirmRemove === m.id}
								<form
									class="confirm"
									method="POST"
									action="?/remove"
									use:enhance={() => async ({ update }) => {
										confirmRemove = null;
										await update();
									}}
								>
									<input type="hidden" name="id" value={m.id} />
									<span class="muted">Remove {m.name}?</span>
									<button class="small danger" type="submit">Remove</button>
									<button class="small" type="button" onclick={() => (confirmRemove = null)}>Keep</button>
								</form>
							{:else}
								<button class="small" type="button" onclick={() => (confirmRemove = m.id)}>Remove</button>
							{/if}
						{/if}
					</li>
				{/each}
			</ul>
		</section>

		<div class="side-col">
			<section class="panel" aria-labelledby="invites-heading">
				<header class="panel-head">
					<div>
						<h2 id="invites-heading">Pending invites</h2>
						<p class="muted">Links that haven’t been used yet</p>
					</div>
				</header>
				{#if data.invites.length}
					<ul class="people">
						{#each data.invites as i (i.token)}
							<li class="person">
								<span class="avatar invited" aria-hidden="true">{i.name.charAt(0).toUpperCase()}</span>
								<div class="who">
									<p class="name">{i.name}</p>
									<p class="muted">Expires in {hoursLeft(i.expiresAt)}h</p>
								</div>
								{#if isOwner}
									<form method="POST" action="?/cancel" use:enhance>
										<input type="hidden" name="token" value={i.token} />
										<button class="small" type="submit">Cancel</button>
									</form>
								{/if}
							</li>
						{/each}
					</ul>
				{:else}
					<p class="empty">
						No pending invites.
						{#if isOwner}<button type="button" class="link" onclick={openInvite}>Invite someone</button>{/if}
					</p>
				{/if}
			</section>

			<section class="panel how" aria-labelledby="how-heading">
				<h2 id="how-heading">How access works</h2>
				<ol>
					<li>The owner invites someone by name and sends them the link privately.</li>
					<li>The link works once, for 24 hours. They open it and create a passkey (fingerprint, face or phone PIN). No password.</li>
					<li>On a new phone or computer, sign in and choose “Add a passkey on this device”.</li>
					<li>Removing someone stops all their passkeys straight away.</li>
				</ol>
			</section>
		</div>
	</div>
</main>

<!-- Invite: a name, then the one-time link. -->
<Modal bind:open={inviteOpen} label="Invite member" width={520}>
	<div class="dialog">
		<h2>Invite member</h2>
		{#if form?.invited}
			<p>Send this link to <b>{form.invited.name}</b> privately. It works once and expires in 24 hours.</p>
			<div class="link-row">
				<code>{form.invited.link}</code>
				<button class="action" type="button" onclick={() => copy(form!.invited!.link)}>
					{@render icon(ICONS.copy)}{copied ? 'Copied' : 'Copy'}
				</button>
			</div>
			<button class="action primary wide" type="button" onclick={() => (inviteOpen = false)}>Done</button>
		{:else}
			<p>They’ll get a one-time link to create their own passkey and sign in. No password needed.</p>
			<form class="invite" method="POST" action="?/invite" use:enhance={() => async ({ update }) => update({ reset: false })}>
				<div class="form-field">
					<label class="form-label" for="invite-name">Their name</label>
					<input id="invite-name" class="field" name="name" placeholder="e.g. Kemi" autocomplete="off" required />
				</div>
				{#if form?.error}<p class="status error" role="alert">{form.error}</p>{/if}
				<button class="action primary wide" type="submit">Create invite link</button>
			</form>
		{/if}
	</div>
</Modal>

<style>
	svg {
		width: 18px;
		height: 18px;
		flex: none;
	}

	svg path {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	/* Buttons sized like the dashboard's other controls. */
	.action {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		height: 40px;
		padding: 0 14px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--panel);
		color: var(--ink);
		font: 600 14px var(--font-heading);
		white-space: nowrap;
		cursor: pointer;
	}

	.action:hover {
		border-color: var(--line-strong);
	}

	.action.primary {
		border-color: var(--red);
		background: var(--red);
		color: var(--on-accent);
	}

	.action.primary:hover {
		border-color: var(--red-dark);
		background: var(--red-dark);
	}

	.action:disabled {
		opacity: 0.6;
		cursor: progress;
	}

	.action.wide {
		width: 100%;
		height: 46px;
	}

	.action:focus-visible,
	.small:focus-visible,
	.link:focus-visible {
		outline: 2px solid var(--red);
		outline-offset: 2px;
	}

	.status {
		margin: 0;
		padding: 10px 14px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--panel);
		font-size: 14px;
	}

	.status.error {
		border-color: var(--red);
		color: var(--red-text);
	}

	/* Totals */
	.tiles {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 16px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.tile {
		gap: 6px;
	}

	.tile-label {
		color: var(--muted);
		font: 500 14px/20px var(--font-heading);
	}

	.tile-value {
		font: 400 34px/1 var(--font-display);
		font-variant-numeric: tabular-nums;
	}

	.cols {
		display: grid;
		grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		align-items: start;
		gap: 20px;
	}

	.side-col {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 20px;
	}

	/* People */
	.people {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.person {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px 14px;
		padding: 14px 0;
		border-top: 1px solid var(--line);
	}

	.person:first-child {
		border-top: 0;
		padding-top: 4px;
	}

	.avatar {
		display: grid;
		place-items: center;
		width: 38px;
		height: 38px;
		flex: none;
		border-radius: 50%;
		background: var(--canvas);
		border: 1px solid var(--line);
		color: var(--ink);
		font: 600 15px var(--font-heading);
	}

	.avatar.owner {
		border-color: var(--red);
		background: var(--red);
		color: var(--on-accent);
	}

	.avatar.invited {
		border-style: dashed;
		color: var(--muted);
	}

	.who {
		flex: 1;
		min-width: 160px;
	}

	.name {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		margin: 0;
		font: 600 15px/22px var(--font-heading);
	}

	.you {
		color: var(--muted);
		font-weight: 500;
	}

	.you::before {
		content: '(';
	}

	.you::after {
		content: ')';
	}

	.badge {
		padding: 1px 8px;
		border: 1px solid var(--line);
		border-radius: 999px;
		color: var(--muted);
		font-size: 12px;
		font-weight: 600;
		line-height: 18px;
	}

	.badge.owner {
		border-color: transparent;
		background: var(--blush-strong);
		color: var(--red-text);
	}

	.small {
		padding: 6px 12px;
		border: 1px solid var(--line);
		border-radius: 8px;
		background: none;
		color: var(--ink);
		font: 500 13px/18px var(--font-heading);
		cursor: pointer;
	}

	.small:hover {
		border-color: var(--line-strong);
	}

	.small.danger {
		border-color: var(--red);
		background: var(--red);
		color: var(--on-accent);
	}

	.confirm {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.empty {
		margin: 0;
		color: var(--muted);
		font-size: 14px;
	}

	.link {
		padding: 0;
		border: 0;
		background: none;
		color: var(--red-text);
		font: 600 14px var(--font-heading);
		text-decoration: underline;
		cursor: pointer;
	}

	.how ol {
		display: grid;
		gap: 8px;
		margin: 0;
		padding-left: 20px;
		color: var(--muted);
		font-size: 14px;
		line-height: 21px;
	}

	/* Invite dialog: the shared Modal is see-through, so the dialog brings its own card. */
	.dialog {
		display: grid;
		gap: 16px;
		padding: 28px;
		border: 1px solid var(--line);
		border-radius: 16px;
		background: var(--panel, var(--bg));
		box-shadow: 0 24px 60px rgb(0 0 0 / 0.25);
	}

	.dialog h2 {
		margin: 0;
		font: 600 22px/30px var(--font-heading);
	}

	.dialog p {
		margin: 0;
		color: var(--muted);
		line-height: 22px;
	}

	.dialog b {
		color: var(--ink);
	}

	.invite {
		display: grid;
		gap: 16px;
	}

	.link-row {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.link-row code {
		flex: 1;
		min-width: 0;
		padding: 10px 12px;
		overflow: hidden;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--blush);
		font-size: 13px;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	@media (max-width: 1080px) {
		.cols {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	@media (max-width: 640px) {
		.action {
			flex: 1;
		}

		.dialog {
			padding: 20px;
		}

		.tiles {
			gap: 10px;
		}

		.tile {
			padding: 14px;
		}

		.tile-label {
			font-size: 12px;
		}

		.tile-value {
			font-size: 28px;
		}
	}
</style>
