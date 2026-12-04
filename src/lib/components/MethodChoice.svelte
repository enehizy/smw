<script lang="ts">
	// "How do you want to sign in?": email or passkey as two equal choices, for first setup and
	// invites, shown only on devices that can hold a passkey. The page shows the chosen step below.

	let { value = $bindable<'email' | 'passkey' | null>(null) }: { value?: 'email' | 'passkey' | null } = $props();
</script>

<fieldset class="choice">
	<legend class="form-label">How do you want to sign in?</legend>
	<label class="option">
		<input type="radio" name="sign-in-method" value="email" bind:group={value} />
		<span>
			<b>Email</b>
			<span class="muted">We email you a one-time link each time. Works on any device.</span>
		</span>
	</label>
	<label class="option">
		<input type="radio" name="sign-in-method" value="passkey" bind:group={value} />
		<span>
			<b>Passkey</b>
			<span class="muted">Your face, fingerprint or PIN on this device. No email to wait for.</span>
		</span>
	</label>
</fieldset>

<style>
	.choice {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		margin-bottom: 8px;
	}

	.option {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		padding: 12px 14px;
		border: 1px solid var(--line);
		border-radius: var(--radius, 10px);
		cursor: pointer;
	}

	.option:has(input:checked) {
		border-color: var(--red);
		box-shadow: inset 0 0 0 1px var(--red);
	}

	.option:has(input:focus-visible) {
		outline: 2px solid var(--red);
		outline-offset: 2px;
	}

	.option input {
		margin-top: 4px;
		accent-color: var(--red);
	}

	.option > span {
		display: grid;
		gap: 2px;
	}

	.muted {
		color: var(--muted);
		font-size: 13px;
		line-height: 19px;
	}

	@media (max-width: 480px) {
		.choice {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
