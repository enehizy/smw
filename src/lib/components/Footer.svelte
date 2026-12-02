<script lang="ts">
	import { site } from '../content.ts';
	import Icon from './Icon.svelte';
</script>

<footer class="footer">
	<div class="inner">
		<ul class="socials">
			{#each site.socials as s (s.name)}
				<li>
					<a href={s.href} target="_blank" rel="noopener noreferrer" aria-label={s.name} data-umami-event="Social click" data-umami-event-platform={s.name}>
						<Icon name={s.icon} />
					</a>
				</li>
			{/each}
		</ul>
		<p class="caption">{site.name} {new Date().getFullYear()}. {site.copyright}</p>
	</div>
</footer>

<style>
	.footer {
		padding: 24px var(--gutter);
		background: var(--bg);
	}

	.inner {
		max-width: var(--content);
		margin-inline: auto;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.socials {
		display: flex;
		align-items: center;
		gap: 16px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.socials a {
		display: grid;
		place-items: center;
		color: var(--muted);
		transition: color 0.15s ease;
	}

	.socials a:hover {
		color: var(--red-text);
	}
</style>
