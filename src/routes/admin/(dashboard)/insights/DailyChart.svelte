<script lang="ts">
	import { dayName, fmt, shortDay } from './format.ts';

	// Bars per day with value gridlines, a dashed average and a hover tooltip. Clicking a bar picks
	// that day (`day`); clicking it again clears it.
	let {
		points,
		unit,
		day = $bindable(null)
	}: { points: { date: string; value: number }[]; unit: string; day?: string | null } = $props();

	let hover = $state<number | null>(null);

	const peak = $derived(Math.max(1, ...points.map((p) => p.value)));
	/** A round top for the scale (37 → 40) so the gridline labels read cleanly. */
	const scale = $derived.by(() => {
		const step = 10 ** Math.floor(Math.log10(peak));
		return Math.max(1, Math.ceil(peak / step) * step);
	});
	const average = $derived(points.length ? points.reduce((n, p) => n + p.value, 0) / points.length : 0);
	const shownIndex = $derived(hover ?? (day ? points.findIndex((p) => p.date === day) : -1));
	const shown = $derived(shownIndex >= 0 ? points[shownIndex] : null);
	const labelEvery = $derived(Math.max(1, Math.ceil(points.length / 6)));
</script>

<div class="plot">
	<div class="grid" aria-hidden="true">
		<span style="bottom: 100%"><i>{fmt(scale)}</i></span>
		<span style="bottom: 50%"><i>{fmt(scale / 2)}</i></span>
		<span style="bottom: 0"><i>0</i></span>
		{#if average}
			<span class="avg" style="bottom: {(average / scale) * 100}%"><i>avg {fmt(Math.round(average))}</i></span>
		{/if}
	</div>
	<div class="bars" role="group" aria-label="{unit} per day" onmouseleave={() => (hover = null)}>
		{#each points as p, i (p.date)}
			<button
				type="button"
				class="col"
				class:active={hover === i}
				class:picked={day === p.date}
				aria-pressed={day === p.date}
				aria-label="{dayName(p.date)}: {p.value} {unit}"
				onmouseenter={() => (hover = i)}
				onfocus={() => (hover = i)}
				onblur={() => (hover = null)}
				onclick={() => (day = day === p.date ? null : p.date)}
			>
				<span class="bar" style="height: {(p.value / scale) * 100}%"></span>
			</button>
		{/each}
	</div>
	{#if shown}
		{@const x = ((shownIndex + 0.5) / points.length) * 100}
		<div class="tip" style="left: clamp(60px, {x}%, calc(100% - 60px)); bottom: calc({(shown.value / scale) * 100}% + 10px)">
			<b>{fmt(shown.value)}</b> {unit}<br /><span>{dayName(shown.date)}</span>
		</div>
	{/if}
</div>
<div class="axis" aria-hidden="true">
	{#each points as p, i (p.date)}
		<span>{i % labelEvery === 0 ? shortDay(p.date) : ''}</span>
	{/each}
</div>

<style>
	.plot {
		position: relative;
		height: 220px;
		margin: 12px 0 0 36px;
	}

	.grid span {
		position: absolute;
		left: -36px;
		right: 0;
		border-top: 1px solid var(--line);
	}

	.grid i {
		position: absolute;
		left: 0;
		top: -9px;
		width: 30px;
		color: var(--muted);
		font-size: 12px;
		font-style: normal;
		line-height: 18px;
		text-align: right;
	}

	.grid .avg {
		left: 0;
		border-top: 1px dashed var(--red);
		opacity: 0.7;
	}

	.grid .avg i {
		left: auto;
		right: 0;
		top: -20px;
		width: auto;
		color: var(--red-text);
	}

	.bars {
		position: relative;
		display: flex;
		gap: 2px;
		height: 100%;
	}

	.col {
		flex: 1;
		display: flex;
		align-items: flex-end;
		min-width: 0;
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
	}

	.col:focus-visible {
		outline: 2px solid var(--red);
		outline-offset: 1px;
	}

	.bar {
		width: 100%;
		min-height: 2px;
		border-radius: 4px 4px 0 0;
		background: var(--red);
		opacity: 0.85;
	}

	.col.active .bar,
	.col.picked .bar {
		opacity: 1;
	}

	.col.picked .bar {
		box-shadow: 0 0 0 2px var(--panel, var(--bg)), 0 0 0 3px var(--red);
	}

	.bars:has(.active, .picked) .col:not(.active, .picked) .bar {
		opacity: 0.35;
	}

	.tip {
		position: absolute;
		z-index: 2;
		translate: -50% 0;
		padding: 6px 10px;
		border-radius: 8px;
		background: var(--dark);
		color: var(--on-dark);
		font-size: 13px;
		line-height: 18px;
		white-space: nowrap;
		pointer-events: none;
	}

	:global(:root[data-theme='dark']) .tip {
		background: #f5f5f5;
		color: #121212;
	}

	.tip span {
		opacity: 0.75;
	}

	.axis {
		display: flex;
		gap: 2px;
		margin-left: 36px;
		padding-top: 6px;
		color: var(--muted);
		font-size: 12px;
	}

	.axis span {
		flex: 1;
		min-width: 0;
		white-space: nowrap;
	}

	@media (max-width: 600px) {
		.plot {
			height: 160px;
		}
	}
</style>
