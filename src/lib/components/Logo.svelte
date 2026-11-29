<script lang="ts">
	import { site } from '../content.ts';

	// The wordmark stacks the site name one word per line.
	const words = site.name.split(/\s+/);
</script>

<a class="logo" href="/" aria-label="{site.name}, home">
	<span class="mark"><img src={site.logo} alt="" width="44" height="44" /></span>
	<span class="word">{#each words as word, i (i)}{#if i}<br />{/if}{word}{/each}</span>
</a>

<style>
	.logo {
		display: inline-flex;
		align-items: center;
		gap: 12px;
	}

	.mark {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 3px;
	}

	.mark img {
		width: 38px;
		height: 38px;
		border-radius: 50%;
	}

	.word {
		font-family: var(--font-heading);
		font-weight: 600;
		font-size: 14px;
		line-height: 15px;
		letter-spacing: 0;
		color: var(--ink);
	}
</style>
