<script lang="ts">
	import { siteOrigin } from '#lib/admin-host.ts';
	import { page } from '$app/state';
	import { countOf, pairsOf, seriesOf, type Day, type Row } from '#lib/insights.ts';
	import { change, dayName, fmt, percent } from './format.ts';

	// A ranked list in a panel: count, share, change against the period before and a slim bar per
	// row. Rows open to show their day-by-day trend, best day, and what they split into.
	let {
		title,
		hint,
		rows,
		empty,
		period,
		current,
		previous,
		compareLabel,
		rangeLabel,
		day = null,
		limit = 5,
		pairTitle = 'Breakdown',
		more = null
	}: {
		title: string;
		hint: string;
		rows: Row[];
		empty: string;
		/** Every day shown, for the trend. */
		period: Day[];
		/** The days counted (one, when a day is picked), for the breakdown. */
		current: Day[];
		previous: Day[];
		compareLabel: string;
		rangeLabel: string;
		day?: string | null;
		limit?: number;
		pairTitle?: string;
		/** A link to the full list elsewhere on the dashboard, instead of "Show all". */
		more?: { label: string; onclick: () => void } | null;
	} = $props();

	let opened = $state<string | null>(null);
	let all = $state(false);

	const total = $derived(rows.reduce((n, r) => n + r.count, 0));
	const max = $derived(Math.max(1, ...rows.map((r) => r.count)));
	const shown = $derived(all ? rows : rows.slice(0, limit));
</script>

<section class="panel" class:empty={!rows.length} aria-label={title}>
	<header>
		<div>
			<h3>{title}</h3>
			<p class="hint">{hint}</p>
		</div>
		{#if total}<span class="total">{fmt(total)}</span>{/if}
	</header>

	{#if rows.length}
		<ol class="rows">
			{#each shown as r, i (r.label)}
				{@const isOpen = !!r.key && opened === r.key}
				{@const delta = r.key ? change(r.count, countOf(previous, r.key)) : null}
				<li class:open={isOpen}>
					{#snippet body()}
						<span class="rank" aria-hidden="true">{i + 1}</span>
						<span class="main">
							<span class="line">
								<span class="label" title={r.label}>{r.label}</span>
								<span class="count">{fmt(r.count)}</span>
								<span class="share">{percent(r.count, total)}</span>
								<span class="delta" class:down={delta && !delta.up} title={delta ? `${delta.text} ${compareLabel}` : undefined}>
									{delta?.text.replace(' ', '') ?? ''}
								</span>
							</span>
							<span class="track"><span style="width: {(r.count / max) * 100}%"></span></span>
						</span>
					{/snippet}
					{#if r.key}
						<button type="button" class="row" aria-expanded={isOpen} onclick={() => (opened = isOpen ? null : r.key!)}>
							{@render body()}
							<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
						</button>
					{:else}
						<div class="row">{@render body()}<span class="chev"></span></div>
					{/if}

					{#if isOpen}
						{@const series = seriesOf(period, r.key!)}
						{@const top = Math.max(1, ...series.map((p) => p.count))}
						{@const best = series.reduce((a, b) => (b.count > a.count ? b : a), series[0])}
						{@const pairs = pairsOf(current, r.key!)}
						{@const pairTotal = pairs.reduce((n, p) => n + p.count, 0)}
						<div class="detail">
							<p class="detail-title">
								{rangeLabel}, day by day
								{#if best?.count}<span>· best {dayName(best.date)} ({fmt(best.count)})</span>{/if}
							</p>
							<div class="spark" aria-hidden="true">
								{#each series as p (p.date)}
									<span class:picked={day === p.date} style="height: {(p.count / top) * 100}%" title="{dayName(p.date)}: {p.count}"></span>
								{/each}
							</div>
							{#if pairs.length}
								<p class="detail-title">{pairTitle}</p>
								<ul class="pairs">
									{#each pairs as p (p.label)}
										<li><span>{p.label}</span><b>{fmt(p.count)}</b><span class="share">{percent(p.count, pairTotal)}</span></li>
									{/each}
								</ul>
							{/if}
							{#if r.key!.startsWith('page:')}
								<a class="link" href={siteOrigin(page.url) + r.key!.slice(5)} target="_blank" rel="noopener noreferrer">Open this page ↗</a>
							{/if}
						</div>
					{/if}
				</li>
			{/each}
		</ol>
		{#if more}
			<button type="button" class="link" onclick={more.onclick}>{more.label} →</button>
		{:else if rows.length > limit}
			<button type="button" class="link" aria-expanded={all} onclick={() => (all = !all)}>
				{all ? 'Show fewer' : `Show all ${rows.length}`}
			</button>
		{/if}
	{:else}
		<p class="hint none">{empty}</p>
	{/if}
</section>

<style>
	.panel {
		container-type: inline-size; /* narrow panels drop the change column (see below) */
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: 12px;
		min-width: 0;
		padding: 20px;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--panel);
	}

	.panel.empty {
		border-style: dashed;
		background: transparent;
	}

	header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
	}

	h3 {
		margin: 0;
		font: 600 16px/24px var(--font-heading);
		color: var(--ink);
	}

	.hint {
		margin: 0;
		color: var(--muted);
		font-size: 13px;
		line-height: 18px;
	}

	.none {
		font-size: 14px;
		line-height: 20px;
	}

	.total {
		font: 400 24px/26px var(--font-display);
		color: var(--ink);
		font-variant-numeric: tabular-nums;
	}

	.rows {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 2px;
		margin: 0 -8px;
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		border-radius: 8px;
	}

	li.open {
		background: var(--canvas);
	}

	.row {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		width: 100%;
		padding: 7px 8px;
		border: 0;
		border-radius: 8px;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
	}

	button.row {
		cursor: pointer;
	}

	button.row:hover {
		background: var(--canvas);
	}

	button.row:focus-visible {
		outline: 2px solid var(--red);
		outline-offset: -2px;
	}

	.rank {
		flex: none;
		width: 20px;
		color: var(--muted);
		font: 600 13px/22px var(--font-heading);
		text-align: center;
	}

	li:first-child .rank {
		color: var(--red-text);
	}

	.main {
		flex: 1;
		display: grid;
		gap: 5px;
		min-width: 0;
	}

	.line {
		display: flex;
		align-items: baseline;
		gap: 8px;
		font-size: 14px;
		line-height: 22px;
	}

	.label {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		color: var(--ink);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.count {
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	.share {
		min-width: 2.6em;
		color: var(--muted);
		font-size: 12px;
		font-variant-numeric: tabular-nums;
		text-align: right;
	}

	.delta {
		min-width: 3.6em;
		color: var(--ink);
		font-size: 12px;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		text-align: right;
		white-space: nowrap;
	}

	.delta.down {
		color: var(--muted);
		font-weight: 500;
	}

	.track {
		height: 3px;
		border-radius: 2px;
		background: var(--line);
	}

	.track span {
		display: block;
		height: 100%;
		border-radius: 2px;
		background: var(--red);
	}

	.chev {
		flex: none;
		width: 16px;
		height: 16px;
		margin-top: 3px;
		color: var(--muted);
		transition: transform 0.15s ease;
	}

	.chev path {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	li.open .chev {
		transform: rotate(180deg);
	}

	.detail {
		display: grid;
		gap: 8px;
		padding: 4px 12px 14px 38px;
	}

	.detail-title {
		margin: 0;
		color: var(--ink);
		font: 600 12px/18px var(--font-heading);
	}

	.detail-title span {
		color: var(--muted);
		font-weight: 400;
	}

	.spark {
		display: flex;
		align-items: flex-end;
		gap: 1px;
		height: 44px;
		border-bottom: 1px solid var(--line);
	}

	.spark span {
		flex: 1;
		min-height: 1px;
		border-radius: 2px 2px 0 0;
		background: var(--red);
		opacity: 0.8;
	}

	.spark span.picked {
		opacity: 1;
		box-shadow: 0 0 0 1px var(--red);
	}

	.pairs {
		display: grid;
		gap: 4px;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 13px;
	}

	.pairs li {
		display: flex;
		gap: 8px;
		align-items: baseline;
	}

	.pairs li span:first-child {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.link {
		justify-self: start;
		padding: 0;
		border: 0;
		background: none;
		color: var(--red-text);
		font: 500 14px var(--font-heading);
		cursor: pointer;
	}

	.link:hover {
		text-decoration: underline;
		text-underline-offset: 4px;
	}

	/* Narrow panels (e.g. four across on the overview): no room for the change column. */
	@container (max-width: 290px) {
		.delta {
			display: none;
		}
	}

	@media (max-width: 600px) {
		.panel {
			padding: 16px;
		}

		.rows {
			margin-inline: -4px;
		}

		.detail {
			padding-left: 12px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.chev {
			transition: none;
		}
	}
</style>
