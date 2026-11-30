<script lang="ts">
	// Artist card from the Figma design system: photo with the name on a blurred band.
	// "large" on the Artists page, "small" under "See also" on an artist's page.
	import { frameStyle, type Artist } from '../content.ts';

	let { artist, size = 'large' }: { artist: Artist; size?: 'large' | 'small' } = $props();
</script>

<a class="artist-card {size}" href="/artists/{artist.slug}">
	<img src={artist.portrait} alt="" loading="lazy" style={frameStyle(artist.cardFraming)} />
	<span class="band">{artist.name.toUpperCase()}</span>
</a>

<style>
	.artist-card {
		position: relative;
		display: block;
		overflow: hidden;
		border-radius: 15px;
		aspect-ratio: 376 / 184;
		background: var(--dark);
	}

	.small {
		aspect-ratio: 187 / 160;
		border-radius: 10px;
	}

	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: transform 0.4s ease;
	}

	.artist-card:hover img {
		transform: scale(1.03);
	}

	.band {
		position: absolute;
		inset: auto 0 0;
		padding: 10px 16px;
		background: rgb(0 0 0 / 0.3);
		backdrop-filter: blur(20px);
		-webkit-backdrop-filter: blur(20px);
		color: #fff;
		font-family: var(--font-display);
		font-weight: 400;
		font-size: 22px;
		line-height: 36px;
		letter-spacing: 0.1em;
		text-align: center;
	}

	.small .band {
		padding: 10px;
		font-size: 20px;
	}

	/* On wide screens both sizes use the wide card shape and a larger name. */
	@media (min-width: 900px) {
		.small {
			aspect-ratio: 376 / 184;
			border-radius: 15px;
		}

		.artist-card .band {
			padding: 14px 24px;
			font-size: 32px;
			line-height: 44px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		img {
			transition: none;
		}
	}
</style>
