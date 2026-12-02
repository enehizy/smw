<script lang="ts">
	import PageHeading from '#lib/components/PageHeading.svelte';
	import { countOf, pairsOf, seriesOf, summarize, type Day, type Row } from '#lib/insights.ts';
	import { goto, replaceState } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const fmt = (n: number) => n.toLocaleString('en-GB');
	const monthName = (key: string) =>
		new Date(`${key}-01T00:00:00Z`).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
	const dayName = (iso: string) =>
		new Date(`${iso}T00:00:00Z`).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
	const shortDay = (iso: string) =>
		new Date(`${iso}T00:00:00Z`).toLocaleString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
	const percent = (n: number, total: number) => (total ? `${Math.round((n / total) * 100)}%` : '');

	/** Change against the period before: "▲ 35%", "▼ 12%", "new", or nothing when both are 0. */
	function change(now: number, before: number) {
		if (!before) return now ? { text: 'new', up: true } : null;
		const pct = Math.round(((now - before) / before) * 100);
		if (!pct) return { text: '±0%', up: true };
		return { text: `${pct > 0 ? '▲' : '▼'} ${Math.abs(pct)}%`, up: pct > 0 };
	}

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

	// Period. 7 / 30 / 90 days are cut from the 90 days already loaded, so switching is instant.
	// Clicking a bar narrows everything to that one day; clicking it again (or a period) goes back.
	const RANGES = [7, 30, 90];
	const initial = Number(page.url.searchParams.get('days'));
	let range = $state(RANGES.includes(initial) ? initial : 30);
	let day = $state<string | null>(null);
	let hover = $state<number | null>(null);
	let expanded = $state<Record<string, boolean>>({});
	/** The row opened for details, as "<card id>|<row key>". */
	let opened = $state<string | null>(null);
	const month = $derived(data.ready ? data.month : null);
	const loading = $derived(!!navigating.to);

	function pick(days: number) {
		day = null;
		opened = null;
		hover = null;
		if (month) {
			goto(`?days=${days}`); // back from a month: load the last 90 days
			return;
		}
		range = days;
		replaceState(`?days=${days}`, {}); // keep the choice in the address, without reloading
	}

	// The days shown, and the same length of time just before them for comparison.
	const all = $derived<Day[]>(data.ready ? data.days : []);
	const period = $derived(month ? all.filter((d) => d.date.startsWith(month)) : all.slice(-range));
	const before = $derived(month ? all.filter((d) => !d.date.startsWith(month)) : all.slice(-2 * range, -range));
	const current = $derived(day ? period.filter((d) => d.date === day) : period);
	const previous = $derived.by(() => {
		if (!day) return before;
		const i = all.findIndex((d) => d.date === day);
		return i > 0 ? [all[i - 1]] : [];
	});
	const compareLabel = $derived(
		day ? 'vs the day before' : month ? `vs ${monthName(before[0]?.date.slice(0, 7) ?? month)}` : `vs previous ${range} days`
	);
	const stats = $derived(data.ready ? summarize(current) : null);
	// Nothing recorded in any loaded day yet: one clear message instead of a page of empty cards.
	const hasData = $derived(all.some((d) => d.visitors || Object.keys(d.fields).length));
	const prevVisitors = $derived(previous.reduce((n, d) => n + d.visitors, 0));

	// Daily chart: always the whole period, with the chosen day highlighted.
	const chart = $derived(period.map((d) => ({ date: d.date, visitors: d.visitors, pageviews: d.fields.pv ?? 0 })));
	const peak = $derived(Math.max(1, ...chart.map((d) => d.visitors)));
	const shown = $derived(hover !== null ? chart[hover] : day ? chart.find((d) => d.date === day) : null);
	const labelEvery = $derived(Math.max(1, Math.ceil(chart.length / 8)));

	const eventCount = (name: string) => stats?.events.find((e) => e.label === name)?.count ?? 0;
	const detail = (key: string): Row[] => stats?.details[key] ?? [];
	// Visitors with no other site recorded came straight in (typed, bookmarked, or an app that hides it).
	const direct = $derived(stats ? Math.max(0, stats.visitors - stats.referrers.reduce((n, r) => n + r.count, 0)) : 0);

	const tiles = $derived(
		stats
			? [
					{ label: 'Visitors', value: stats.visitors, before: prevVisitors },
					{ label: 'Page views', value: stats.pageviews, before: countOf(previous, 'pv') },
					{ label: 'Listen clicks', value: eventCount('Listen'), before: countOf(previous, 'e:Listen') },
					{ label: 'Video plays', value: eventCount('Video play'), before: countOf(previous, 'e:Video play') },
					{ label: 'Enquiries', value: eventCount('Enquiry'), before: countOf(previous, 'e:Enquiry') }
				]
			: []
	);

	type Card = { id: string; title: string; hint: string; rows: Row[]; empty: string };

	const groups = $derived<{ title: string; cards: Card[] }[]>(
		stats
			? [
					{
						title: 'Music',
						cards: [
							{
								id: 'releases',
								title: 'Most listened releases',
								hint: 'Clicks on a release’s listen links',
								rows: detail('Listen:release'),
								empty: 'Shows when someone opens a release and picks where to listen.'
							},
							{
								id: 'platforms',
								title: 'Streaming platforms',
								hint: 'Where listeners went',
								rows: detail('Listen:platform'),
								empty: 'Spotify, Apple Music and the others, as listeners choose them.'
							},
							{
								id: 'videos',
								title: 'Most played videos',
								hint: 'Plays on the site',
								rows: detail('Video play:video'),
								empty: 'Shows when someone plays a video on the site.'
							}
						]
					},
					{
						title: 'Audience',
						cards: [
							{
								id: 'pages',
								title: 'Top pages',
								hint: 'Page views',
								rows: stats.pages.map((r) => ({ ...r, label: r.label === '/' ? 'Home' : r.label })),
								empty: 'Shows once people visit the site.'
							},
							{
								id: 'sources',
								title: 'Where visitors come from',
								hint: 'Sites and apps that sent people here',
								rows: [...stats.referrers, ...(direct ? [{ label: 'Direct / unknown', count: direct }] : [])],
								empty: 'Instagram, Google, WhatsApp… as people arrive from them.'
							},
							{
								id: 'countries',
								title: 'Countries',
								hint: 'Page views',
								rows: stats.countries.map((r) => ({ ...r, label: country(r.label) })),
								empty: 'Shows once people visit the site.'
							},
							{
								id: 'devices',
								title: 'Devices',
								hint: 'Page views',
								rows: stats.devices,
								empty: 'Mobile, tablet or desktop.'
							}
						]
					},
					{
						title: 'Contact & shop',
						cards: [
							{
								id: 'enquiries',
								title: 'Enquiries by subject',
								hint: 'Contact form messages sent',
								rows: detail('Enquiry:subject'),
								empty: 'Shows when someone sends the contact form.'
							},
							{
								id: 'actions',
								title: 'Other actions',
								hint: 'Calls, socials, shop',
								rows: [
									{ label: 'Phone number tapped', count: eventCount('Call click'), key: 'e:Call click' },
									{ label: 'Social link clicked', count: eventCount('Social click'), key: 'e:Social click' },
									{ label: 'Merch “Buy” clicked', count: eventCount('Merch click'), key: 'e:Merch click' },
									{ label: 'Shop launch sign-up', count: eventCount('Launch sign-up'), key: 'e:Launch sign-up' }
								]
									.filter((r) => r.count)
									.sort((a, b) => b.count - a.count),
								empty: 'Phone taps, social links, merch and shop sign-ups.'
							},
							{
								id: 'socials',
								title: 'Social links',
								hint: 'Clicks in the footer',
								rows: detail('Social click:platform'),
								empty: 'Shows when someone opens a social link in the footer.'
							},
							{
								id: 'merch',
								title: 'Merch',
								hint: 'Clicks on “Buy”',
								rows: detail('Merch click:item'),
								empty: 'Shows when someone clicks “Buy” on an item.'
							}
						]
					}
				]
			: []
	);

	const SHOW = 5;

	/** What a row's breakdown is called, by card. */
	const PAIR_TITLE: Record<string, string> = { releases: 'Platforms chosen', platforms: 'Releases that led here' };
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

<!-- A row's details: its trend over the period, best day, and what it splits into. -->
{#snippet rowDetail(cardId: string, r: Row)}
	{@const series = seriesOf(period, r.key!)}
	{@const top = Math.max(1, ...series.map((p) => p.count))}
	{@const best = series.reduce((a, b) => (b.count > a.count ? b : a), series[0])}
	{@const pairs = pairsOf(current, r.key!)}
	{@const pairTotal = pairs.reduce((n, p) => n + p.count, 0)}
	<div class="detail">
		<p class="detail-title">
			{month ? monthName(month) : `Last ${range} days`}, day by day
			{#if best?.count}<span>· best day {dayName(best.date)} ({fmt(best.count)})</span>{/if}
		</p>
		<div class="spark" aria-hidden="true">
			{#each series as p (p.date)}
				<span class:picked={day === p.date} style="height: {(p.count / top) * 100}%" title="{dayName(p.date)}: {p.count}"></span>
			{/each}
		</div>
		{#if pairs.length}
			<p class="detail-title">{PAIR_TITLE[cardId] ?? 'Breakdown'}</p>
			<ul class="pairs">
				{#each pairs as p (p.label)}
					<li><span>{p.label}</span><b>{fmt(p.count)}</b><span class="row-share">{percent(p.count, pairTotal)}</span></li>
				{/each}
			</ul>
		{/if}
		{#if r.key!.startsWith('page:')}
			<a class="more" href={r.key!.slice(5)} target="_blank" rel="noopener noreferrer">Open this page ↗</a>
		{/if}
	</div>
{/snippet}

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
				<button type="button" class="chip" aria-pressed={!month && !day && range === d} onclick={() => pick(d)}>
					{d} days
				</button>
			{/each}
			{#if data.months.length}
				<label class="month">
					<span>Month</span>
					<select
						class="field"
						value={month ?? ''}
						onchange={(e) => {
							const v = e.currentTarget.value;
							day = null;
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

		<div class="range">
			{#if loading}
				<span class="card-text">Loading…</span>
			{:else if day}
				<span class="card-text"><b>{dayName(day)}</b> only</span>
				<button type="button" class="clear" onclick={() => (day = null)}>
					Show {month ? monthName(month) : `all ${range} days`}
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
				</button>
			{:else if month}
				<span class="card-text">{monthName(month)}</span>
			{:else if period.length}
				<span class="card-text">{dayName(period[0].date)} – today</span>
			{/if}
		</div>

		{#if !hasData && !loading}
			<div class="card waiting">
				<h3 class="title-md">No visits recorded yet</h3>
				<p class="body-text">
					The website starts counting as soon as this version is live. Open the site on your phone, play a video or pick
					a platform on a release, then come back here: the numbers show within seconds.
				</p>
				<p class="card-text">
					Visits while someone runs the site on their own computer (localhost) are never counted, so the real numbers
					stay clean.
				</p>
			</div>
		{/if}

		<div class="results" class:loading hidden={!hasData && !loading}>
			<ul class="tiles">
				{#each tiles as t (t.label)}
					<li class="tile">
						<span class="tile-label">{t.label}</span>
						<span class="tile-value">{fmt(t.value)}</span>
						{#if change(t.value, t.before)}
							{@const c = change(t.value, t.before)!}
							<span class="tile-note"><span class="delta" class:down={!c.up}>{c.text}</span> {compareLabel}</span>
						{:else}
							<span class="tile-note">{compareLabel}: none either</span>
						{/if}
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
							Click a day to see just that day
						{/if}
					</p>
				</div>
				<div class="chart" role="group" aria-label="Visitors per day" onmouseleave={() => (hover = null)}>
					{#each chart as d, i (d.date)}
						<button
							type="button"
							class="col"
							class:active={hover === i}
							class:picked={day === d.date}
							aria-pressed={day === d.date}
							aria-label="{dayName(d.date)}: {d.visitors} visitors, {d.pageviews} page views"
							onmouseenter={() => (hover = i)}
							onfocus={() => (hover = i)}
							onblur={() => (hover = null)}
							onclick={() => (day = day === d.date ? null : d.date)}
						>
							<span class="bar" style="height: {(d.visitors / peak) * 100}%"></span>
						</button>
					{/each}
				</div>
				<div class="axis" aria-hidden="true">
					{#each chart as d, i (d.date)}
						<span>{i % labelEvery === 0 ? shortDay(d.date) : ''}</span>
					{/each}
				</div>
			</div>

			{#each groups as g (g.title)}
				<div class="group">
					<h3 class="section-heading group-title">{g.title}</h3>
					<div class="lists">
						{#each g.cards as c (c.id)}
							{@const total = c.rows.reduce((n, r) => n + r.count, 0)}
							{@const max = Math.max(1, ...c.rows.map((r) => r.count))}
							{@const open = expanded[c.id]}
							<article class="card list" class:empty={!c.rows.length}>
								<header class="list-head">
									<h4 class="card-title">{c.title}</h4>
									{#if total}<span class="total">{fmt(total)}</span>{/if}
								</header>
								<p class="card-text hint">{c.hint}</p>
								{#if c.rows.length}
									<ol class="rows">
										{#each open ? c.rows : c.rows.slice(0, SHOW) as r, i (r.label)}
											{@const id = `${c.id}|${r.key}`}
											{@const isOpen = !!r.key && opened === id}
											{@const delta = r.key ? change(r.count, countOf(previous, r.key)) : null}
											<li class:open={isOpen}>
												{#snippet rowBody()}
													<span class="rank" aria-hidden="true">{i + 1}</span>
													<span class="row-main">
														<span class="row-line">
															<span class="row-label" title={r.label}>{r.label}</span>
															<span class="row-count">{fmt(r.count)}</span>
															<span class="row-share">{percent(r.count, total)}</span>
														</span>
														<span class="row-track"><span class="row-bar" style="width: {(r.count / max) * 100}%"></span></span>
														{#if delta}<span class="row-delta" class:down={!delta.up}>{delta.text} {compareLabel}</span>{/if}
													</span>
												{/snippet}
												{#if r.key}
													<button type="button" class="row" aria-expanded={isOpen} onclick={() => (opened = isOpen ? null : id)}>
														{@render rowBody()}
														<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
													</button>
												{:else}
													<div class="row">{@render rowBody()}</div>
												{/if}
												{#if isOpen && r.key}
													{@render rowDetail(c.id, r)}
												{/if}
											</li>
										{/each}
									</ol>
									{#if c.rows.length > SHOW}
										<button
											type="button"
											class="more"
											aria-expanded={!!open}
											onclick={() => (expanded = { ...expanded, [c.id]: !open })}
										>
											{open ? 'Show fewer' : `Show all ${c.rows.length}`}
											<svg viewBox="0 0 24 24" aria-hidden="true"><path d={open ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'} /></svg>
										</button>
									{/if}
								{:else}
									<p class="card-text empty-text">{c.empty}</p>
								{/if}
							</article>
						{/each}
					</div>
				</div>
			{/each}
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

	.open-cms path,
	.clear path,
	.more path {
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

	/* Cards as on the rest of the site (news, team): blush, 10px corners, 24px padding. */
	.card {
		display: grid;
		align-content: start;
		gap: 8px;
		min-width: 0;
		padding: 24px;
		border-radius: var(--radius);
		background: var(--blush);
	}

	.waiting {
		gap: 12px;
	}

	.waiting p {
		max-width: 70ch;
	}

	.results[hidden] {
		display: none;
	}

	.card h3,
	.card h4,
	.card p {
		margin: 0;
	}

	.footnote a {
		color: var(--red-text);
		text-decoration: underline;
	}

	/* Period: chips like the site's filter pills, then a month picker. */
	.periods {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 10px;
	}

	/* Period buttons: the site's outlined button, compact. */
	.chip {
		min-height: 40px;
		padding: 6px 18px;
		border: 1px solid var(--red);
		border-radius: var(--radius);
		background: transparent;
		color: var(--red-text);
		font: 500 16px/24px var(--font-heading);
		cursor: pointer;
		transition: background-color 0.15s ease;
	}

	.chip:hover {
		background: var(--blush);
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
		min-height: 40px;
		padding-block: 4px;
	}

	.range {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 12px;
		min-height: 28px;
		margin-block: -8px 0; /* keep the page's centring (margin-inline: auto) */
	}

	.range b {
		color: var(--ink);
	}

	.clear,
	.more {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 0;
		border: 0;
		background: none;
		color: var(--red-text);
		font: 500 15px var(--font-heading);
		cursor: pointer;
	}

	.clear svg,
	.more svg {
		width: 16px;
		height: 16px;
	}

	.clear:hover,
	.more:hover {
		text-decoration: underline;
		text-underline-offset: 4px;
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
		margin-block: 0;
		padding: 0;
		list-style: none;
	}

	.tile {
		display: grid;
		gap: 4px;
		padding: 24px;
		border-radius: var(--radius);
		background: var(--blush);
	}

	.tile-label {
		font: 500 16px/24px var(--font-heading);
		color: var(--muted);
	}

	/* Big numbers in the site's display face (Anton), as its page titles. */
	.tile-value {
		font: 400 44px/1.1 var(--font-display);
		letter-spacing: 0.01em;
		color: var(--ink);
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
		box-shadow: 0 0 0 2px var(--blush), 0 0 0 3px var(--red);
	}

	.chart:has(.active, .picked) .col:not(.active, .picked) .bar {
		opacity: 0.4;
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

	/* Cards in three groups: Music, Audience, Contact & shop. */
	.group {
		display: grid;
		gap: 12px;
		min-width: 0;
	}

	.group-title {
		margin: 16px 0 0;
	}

	.lists {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
		gap: 24px;
	}

	/* The news cards' hover lift. */
	.list {
		gap: 4px;
		border: 1px solid transparent;
		transition: box-shadow 0.15s ease;
	}

	.list:not(.empty):hover {
		box-shadow: 0 8px 24px rgb(148 21 37 / 0.12);
	}

	/* Nothing yet: a quiet outline instead of a filled card. */
	.list.empty {
		border: 1px dashed var(--line-strong);
		background: transparent;
	}

	.list-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
	}

	.total {
		font: 400 24px/28px var(--font-display);
		color: var(--red-text);
		font-variant-numeric: tabular-nums;
	}

	.hint,
	.empty-text {
		font-size: 14px;
		line-height: 20px;
		color: var(--muted);
	}

	.card .empty-text {
		margin-top: 8px;
	}

	.rows {
		display: grid;
		gap: 4px;
		margin: 12px 0 0;
		padding: 0;
		list-style: none;
	}

	/* Each row: rank, then label · count · share, with a thin bar underneath sized to the count.
	   Rows with details are buttons that open them underneath. */
	.rows li {
		display: grid;
		gap: 8px;
		margin-inline: -8px;
		border-radius: 8px;
	}

	.rows li.open {
		background: var(--bg);
	}

	.row {
		display: flex;
		align-items: flex-start;
		gap: 12px;
		width: 100%;
		padding: 6px 8px;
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
		background: var(--blush-strong);
	}

	.rows li.open button.row:hover {
		background: none;
	}

	button.row:focus-visible {
		outline: 2px solid var(--red);
		outline-offset: 0;
	}

	.chev {
		flex: none;
		width: 18px;
		height: 18px;
		margin-top: 2px;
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

	.rows li.open .chev {
		transform: rotate(180deg);
	}

	/* Change against the period before: rises in ink, falls muted. */
	.row-delta,
	.delta {
		font-size: 13px;
		font-weight: 600;
		color: var(--ink);
	}

	.row-delta.down,
	.delta.down {
		font-weight: 500;
		color: var(--muted);
	}

	.detail {
		display: grid;
		gap: 8px;
		padding: 0 8px 12px 42px;
	}

	.detail-title {
		font: 600 13px var(--font-heading);
		color: var(--ink);
	}

	.detail-title span {
		font-weight: 400;
		color: var(--muted);
	}

	.spark {
		display: flex;
		align-items: flex-end;
		gap: 1px;
		height: 48px;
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
		font-size: 14px;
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

	.rank {
		flex: none;
		width: 22px;
		height: 22px;
		border-radius: 50%;
		background: var(--blush-strong);
		color: var(--red-text);
		font: 600 12px/22px var(--font-heading);
		text-align: center;
	}

	.rows li:first-child .rank {
		background: var(--red);
		color: var(--on-accent);
	}

	.row-main {
		flex: 1;
		display: grid;
		gap: 6px;
		min-width: 0;
	}

	.row-line {
		display: flex;
		align-items: baseline;
		gap: 8px;
		font-size: 15px;
		line-height: 22px;
	}

	.row-label {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.row-count {
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	.row-share {
		min-width: 3.2em;
		color: var(--muted);
		font-size: 13px;
		font-variant-numeric: tabular-nums;
		text-align: right;
	}

	.row-track {
		height: 4px;
		border-radius: 2px;
		background: var(--blush-strong);
	}

	.row-bar {
		display: block;
		height: 100%;
		border-radius: 2px;
		background: var(--red);
	}

	.more {
		justify-self: start;
		margin-top: 8px;
		font-size: 14px;
	}

	.footnote {
		font-size: 14px;
		color: var(--muted);
	}

	@media (max-width: 600px) {
		.card,
		.tile {
			padding: 16px;
		}

		.tile-value {
			font-size: 36px;
		}

		.month {
			margin-left: 0;
		}

		.chart {
			height: 140px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.results,
		.list,
		.chev {
			transition: none;
		}
	}
</style>
