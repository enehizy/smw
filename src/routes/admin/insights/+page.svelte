<script lang="ts">
	import PageHeading from '#lib/components/PageHeading.svelte';
	import { summarize, type Row } from '#lib/insights.ts';
	import { goto, replaceState } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();


	const fmt = (n: number) => n.toLocaleString('en-GB');
	const monthName = (key: string) =>
		new Date(`${key}-01T00:00:00Z`).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
	const dayName = (iso: string) =>
		new Date(`${iso}T00:00:00Z`).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

	let countryNames: Intl.DisplayNames | null = null;
	try {
		countryNames = new Intl.DisplayNames(['en'], { type: 'region' });
	} catch {
		countryNames = null;
	}
	const country = (code: string) => {
		try {
			return countryNames?.of(code.toUpperCase()) ?? code;
		} catch {
			return code;
		}
	};

	// 7 / 30 / 90 days are cut from the 90 days already loaded, so switching is instant.
	const RANGES = [7, 30, 90];
	const initial = Number(page.url.searchParams.get('days'));
	let range = $state(RANGES.includes(initial) ? initial : 30);
	const month = $derived(data.ready ? data.month : null);

	function pick(days: number) {
		hover = null;
		if (month) {
			goto(`?days=${days}`); // back from a month: load the last 90 days
			return;
		}
		range = days;
		replaceState(`?days=${days}`, {}); // keep the choice in the address, without reloading
	}

	const stats = $derived(data.ready ? summarize(month ? data.days : data.days.slice(-range)) : null);
	const loading = $derived(!!navigating.to);
	const eventCount = (name: string) => stats?.events.find((e) => e.label === name)?.count ?? 0;
	const detail = (key: string): Row[] => stats?.details[key] ?? [];
	// Visits with no other site recorded came straight in (typed, bookmarked, or an app that hides it).
	const direct = $derived(stats ? Math.max(0, stats.visitors - stats.referrers.reduce((n, r) => n + r.count, 0)) : 0);

	// Daily chart: visitors per day as bars, hover or focus a bar for the numbers.
	const days = $derived(stats?.days ?? []);
	const peak = $derived(Math.max(1, ...days.map((d) => d.visitors)));
	let hover = $state<number | null>(null);
	const shown = $derived(hover === null ? null : days[hover]);
	const labelEvery = $derived(Math.max(1, Math.ceil(days.length / 8)));

	const tiles = $derived(
		stats
			? [
					{ label: 'Visitors', value: stats.visitors, note: 'different people each day' },
					{ label: 'Page views', value: stats.pageviews, note: stats.visitors ? `${(stats.pageviews / stats.visitors).toFixed(1)} per visitor` : 'pages opened' },
					{ label: 'Listen clicks', value: eventCount('Listen'), note: 'to Spotify, Apple Music…' },
					{ label: 'Video plays', value: eventCount('Video play'), note: 'on the site' },
					{ label: 'Enquiries', value: eventCount('Enquiry'), note: 'contact form sent' }
				]
			: []
	);

	const lists = $derived(
		stats
			? [
					{ title: 'Most listened releases', hint: 'Clicks on a release’s listen links', rows: detail('Listen:release') },
					{ title: 'Streaming platforms', hint: 'Which platform listeners chose', rows: detail('Listen:platform') },
					{ title: 'Most played videos', hint: 'Plays on the site', rows: detail('Video play:video') },
					{ title: 'Top pages', hint: 'Page views', rows: stats.pages.map((r) => ({ ...r, label: r.label === '/' ? 'Home' : r.label })) },
					{
						title: 'Where visitors come from',
						hint: 'Sites and apps that sent people here',
						rows: [...stats.referrers, ...(direct ? [{ label: 'Direct / unknown', count: direct }] : [])]
					},
					{ title: 'Countries', hint: 'Page views', rows: stats.countries.map((r) => ({ ...r, label: country(r.label) })) },
					{ title: 'Devices', hint: 'Page views', rows: stats.devices },
					{ title: 'Enquiries by subject', hint: 'Contact form messages sent', rows: detail('Enquiry:subject') },
					{ title: 'Social links', hint: 'Clicks in the footer', rows: detail('Social click:platform') },
					{ title: 'Merch', hint: 'Clicks on “Buy”', rows: detail('Merch click:item') },
					{ title: 'All actions', hint: 'Every tracked click and form', rows: stats.events }
				]
			: []
	);

</script>

<svelte:head>
	<title>Insights — Slesh Music Worldwide</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<PageHeading title="Admin" subtitle="Insights">
	{#snippet action()}
		<a class="btn open-cms" href="/admin">
			Open content manager
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
		</a>
	{/snippet}
</PageHeading>

<section class="section stack" aria-labelledby="insights-heading">
	<div class="intro">
		<h2 id="insights-heading" class="section-heading">Website insights</h2>
		<p class="body-text">
			Visits, listen clicks, video plays and enquiries on the website. Stream counts themselves are in Spotify for
			Artists, Apple Music for Artists and YouTube Studio.
		</p>
	</div>

	{#if !data.ready}
		<div class="card setup">
			<h3 class="card-title">Statistics aren’t switched on</h3>
			<p class="body-text">
				They are kept in the same Upstash Redis database as the team list. Add <code>UPSTASH_REDIS_REST_URL</code> and
				<code>UPSTASH_REDIS_REST_TOKEN</code> to the hosting settings and redeploy.
			</p>
		</div>
	{:else if stats}
		<nav class="periods" aria-label="Period">
			{#each RANGES as d (d)}
				<button type="button" class="chip" aria-pressed={!month && range === d} onclick={() => pick(d)}>{d} days</button>
			{/each}
			{#if data.months.length}
				<label class="month">
					<span>Month</span>
					<select
						class="field"
						value={month ?? ''}
						onchange={(e) => {
							const v = e.currentTarget.value;
							hover = null;
							goto(v ? `?month=${v}` : `?days=${range}`);
						}}
					>
						<option value="">Choose a month…</option>
						{#each data.months as m (m)}<option value={m}>{monthName(m)}</option>{/each}
					</select>
				</label>
			{/if}
		</nav>

		<p class="card-text range">
			{#if loading}
				Loading…
			{:else if month}
				{monthName(month)}
			{:else}
				{dayName(stats.start)} – today
			{/if}
		</p>

		<div class="results" class:loading>

		<ul class="tiles">
			{#each tiles as t (t.label)}
				<li class="tile">
					<span class="tile-label">{t.label}</span>
					<span class="tile-value">{fmt(t.value)}</span>
					<span class="tile-note">{t.note}</span>
				</li>
			{/each}
		</ul>

		<div class="card">
			<div class="card-head">
				<h3 class="card-title">Visitors per day</h3>
				<p class="card-text readout" aria-live="polite">
					{#if shown}
						<b>{dayName(shown.date)}</b> · {fmt(shown.visitors)} visitors · {fmt(shown.pageviews)} page views
					{:else}
						Hover or tap a bar for the numbers
					{/if}
				</p>
			</div>
			<div class="chart" role="group" aria-label="Visitors per day" onmouseleave={() => (hover = null)}>
				{#each days as d, i (d.date)}
					<button
						type="button"
						class="col"
						class:active={hover === i}
						aria-label="{dayName(d.date)}: {d.visitors} visitors, {d.pageviews} page views"
						onmouseenter={() => (hover = i)}
						onfocus={() => (hover = i)}
						onclick={() => (hover = i)}
					>
						<span class="bar" style="height: {(d.visitors / peak) * 100}%"></span>
					</button>
				{/each}
			</div>
			<div class="axis" aria-hidden="true">
				{#each days as d, i (d.date)}
					<span>{i % labelEvery === 0 ? new Date(`${d.date}T00:00:00Z`).toLocaleString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : ''}</span>
				{/each}
			</div>
		</div>

		<div class="lists">
			{#each lists as l (l.title)}
				{@const max = Math.max(1, ...l.rows.map((r: Row) => r.count))}
				<div class="card">
					<h3 class="card-title">{l.title}</h3>
					<p class="card-text hint">{l.hint}</p>
					{#if l.rows.length}
						<ol class="rows">
							{#each l.rows as r (r.label)}
								<li>
									<span class="row-bar" style="width: {(r.count / max) * 100}%"></span>
									<span class="row-label" title={r.label}>{r.label}</span>
									<span class="row-count">{fmt(r.count)}</span>
								</li>
							{/each}
						</ol>
					{:else}
						<p class="card-text empty">Nothing yet for this period.</p>
					{/if}
				</div>
			{/each}
		</div>

		</div>

		<p class="card-text footnote">
			Counted by the website itself and kept for good. Only totals are stored: no names, e-mail or IP addresses.
			Ad blockers don’t affect these numbers; visitors without JavaScript and search-engine robots aren’t counted.
			{#if data.umami}
				To compare, <a href={data.umami} target="_blank" rel="noopener noreferrer">open Umami’s numbers</a>.
			{/if}
		</p>
	{/if}
</section>

<style>
	.open-cms {
		gap: 10px;
		min-height: 48px;
		padding-inline: 24px 20px;
		font-size: 17px;
	}

	.open-cms svg {
		width: 20px;
		height: 20px;
	}

	.open-cms path {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.intro {
		display: grid;
		gap: 4px;
	}

	.intro p {
		margin: 0;
		max-width: 70ch;
	}

	.card {
		display: grid;
		align-content: start;
		gap: 8px;
		min-width: 0;
		padding: 20px 24px;
		border-radius: var(--radius);
		background: var(--blush);
	}

	.card h3,
	.card p {
		margin: 0;
	}


	.footnote a {
		color: var(--red-text);
		text-decoration: underline;
	}

	/* Period: chips like the site's filter pills, then a month picker for the saved history. */
	.periods {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 10px;
	}

	.chip {
		padding: 6px 16px;
		border: 1px solid var(--red);
		border-radius: 999px;
		color: var(--red-text);
		font: 500 15px var(--font-heading);
	}

	.chip {
		background: transparent;
		cursor: pointer;
	}

	.chip[aria-pressed='true'] {
		background: var(--red);
		color: var(--on-accent);
	}

	.month {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		margin-left: auto;
		font: 500 15px var(--font-heading);
	}

	.month select {
		width: auto;
		min-height: 38px;
		padding-block: 4px;
	}

	.range {
		margin-block: -8px 0; /* keep the page's centring (margin-inline: auto) */
		color: var(--muted);
	}

	.results {
		display: grid;
		gap: 24px;
		min-width: 0;
		transition: opacity 0.15s ease;
	}

	.results.loading {
		opacity: 0.5;
		pointer-events: none;
	}

	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
		gap: 16px;
		margin-block: 0; /* keep the page's centring (margin-inline: auto) */
		padding: 0;
		list-style: none;
	}

	.tile {
		display: grid;
		gap: 2px;
		padding: 18px 20px;
		border-radius: var(--radius);
		background: var(--blush);
	}

	.tile-label {
		font: 500 14px var(--font-heading);
		color: var(--muted);
	}

	.tile-value {
		font: 600 32px/1.2 var(--font-heading);
		font-variant-numeric: tabular-nums;
	}

	.tile-note {
		font-size: 13px;
		color: var(--muted);
	}

	.card-head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 4px 16px;
	}

	.readout {
		font-size: 14px;
		color: var(--muted);
	}

	.readout b {
		color: var(--ink);
	}

	/* Daily bars: thin, rounded at the top, 2px gaps; the hit area is the whole column. */
	.chart {
		display: flex;
		align-items: stretch;
		gap: 2px;
		height: 180px;
		padding-top: 8px;
		border-bottom: 1px solid var(--line);
	}

	.col {
		flex: 1;
		display: flex;
		align-items: flex-end;
		min-width: 0;
		padding: 0;
		border: 0;
		background: none;
		cursor: default;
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

	.col.active .bar {
		opacity: 1;
		box-shadow: 0 0 0 2px var(--blush), 0 0 0 3px var(--red);
	}

	.chart:has(.active) .col:not(.active) .bar {
		opacity: 0.45;
	}

	.axis {
		display: flex;
		gap: 2px;
		font-size: 12px;
		color: var(--muted);
	}

	.axis span {
		flex: 1;
		min-width: 0;
		overflow: visible;
		white-space: nowrap;
	}

	.lists {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
		gap: 16px;
	}

	.hint {
		font-size: 14px;
		color: var(--muted);
	}

	.rows {
		display: grid;
		gap: 4px;
		margin: 4px 0 0;
		padding: 0;
		list-style: none;
	}

	/* Each row: a soft bar behind the label, sized to the count. */
	.rows li {
		position: relative;
		display: flex;
		gap: 12px;
		align-items: center;
		padding: 6px 10px;
		font-size: 15px;
	}

	.row-bar {
		position: absolute;
		inset: 0 auto 0 0;
		border-radius: 4px;
		background: var(--blush-strong);
	}

	.row-label {
		position: relative;
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.row-count {
		position: relative;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	.empty {
		color: var(--muted);
		font-size: 14px;
	}

	.footnote {
		font-size: 14px;
		color: var(--muted);
	}

	@media (max-width: 600px) {
		.card {
			padding: 16px;
		}

		.month {
			margin-left: 0;
		}

		.chart {
			height: 140px;
		}
	}
</style>
