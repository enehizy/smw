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
	/** An address on this page, keeping ?demo while trying it locally. */
	const here = (query: string) => (data.ready && data.demo ? `${query}&demo` : query);

	function pick(days: number) {
		day = null;
		opened = null;
		hover = null;
		if (month) {
			goto(here(`?days=${days}`)); // back from a month: load the last 90 days
			return;
		}
		range = days;
		replaceState(here(`?days=${days}`), {}); // keep the choice in the address, without reloading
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

	// Daily chart: always the whole period, with the chosen day highlighted. It shows whichever
	// tile is selected above it (visitors by default).
	const METRICS: Record<string, { label: string; unit: string }> = {
		visitors: { label: 'Visitors', unit: 'visitors' },
		pv: { label: 'Page views', unit: 'page views' },
		'e:Listen': { label: 'Listen clicks', unit: 'listen clicks' },
		'e:Video play': { label: 'Video plays', unit: 'video plays' },
		'e:Enquiry': { label: 'Enquiries', unit: 'enquiries' }
	};
	let metric = $state('visitors');
	const valueOf = (d: Day, key: string) => (key === 'visitors' ? d.visitors : (d.fields[key] ?? 0));
	const chart = $derived(period.map((d) => ({ date: d.date, value: valueOf(d, metric) })));
	const peak = $derived(Math.max(1, ...chart.map((d) => d.value)));
	/** A round top for the scale (e.g. 37 → 40) so the gridline labels read cleanly. */
	const scale = $derived.by(() => {
		const step = 10 ** Math.floor(Math.log10(peak));
		return Math.max(1, Math.ceil(peak / step) * step);
	});
	const average = $derived(chart.length ? chart.reduce((n, d) => n + d.value, 0) / chart.length : 0);
	const shownIndex = $derived(hover ?? (day ? chart.findIndex((d) => d.date === day) : -1));
	const shown = $derived(shownIndex >= 0 ? chart[shownIndex] : null);
	const labelEvery = $derived(Math.max(1, Math.ceil(chart.length / 6)));

	const eventCount = (name: string) => stats?.events.find((e) => e.label === name)?.count ?? 0;
	const detail = (key: string): Row[] => stats?.details[key] ?? [];
	// Visitors with no other site recorded came straight in (typed, bookmarked, or an app that hides it).
	const direct = $derived(stats ? Math.max(0, stats.visitors - stats.referrers.reduce((n, r) => n + r.count, 0)) : 0);

	const tiles = $derived(
		stats
			? [
					{ key: 'visitors', value: stats.visitors, before: prevVisitors },
					{ key: 'pv', value: stats.pageviews, before: countOf(previous, 'pv') },
					{ key: 'e:Listen', value: eventCount('Listen'), before: countOf(previous, 'e:Listen') },
					{ key: 'e:Video play', value: eventCount('Video play'), before: countOf(previous, 'e:Video play') },
					{ key: 'e:Enquiry', value: eventCount('Enquiry'), before: countOf(previous, 'e:Enquiry') }
				].map((t) => ({ ...t, label: METRICS[t.key].label, spark: period.map((d) => valueOf(d, t.key)) }))
			: []
	);

	// "At a glance": the period in a few plain sentences, so the main points don't need digging.
	const highlights = $derived.by(() => {
		if (!stats) return [];
		const out: { icon: string; text: string; strong: string }[] = [];
		const v = change(stats.visitors, prevVisitors);
		out.push({
			icon: 'people',
			strong: `${fmt(stats.visitors)} visitors`,
			text: v && v.text !== 'new' ? `${v.up ? 'up' : 'down'} ${v.text.replace(/[▲▼] /, '')} ${compareLabel}` : day ? 'on this day' : 'in this period'
		});
		const song = detail('Listen:release')[0];
		if (song) {
			const top = pairsOf(current, song.key!)[0];
			out.push({
				icon: 'music',
				strong: song.label,
				text: `is the most listened release (${fmt(song.count)} clicks${top ? `, most on ${top.label}` : ''})`
			});
		}
		const known = stats.referrers[0];
		if (known) out.push({ icon: 'link', strong: known.label, text: `sends the most visitors (${percent(known.count, stats.visitors)} of visits)` });
		if (!day && chart.length > 1) {
			const best = chart.reduce((a, b) => (b.value > a.value ? b : a), chart[0]);
			if (best.value) out.push({ icon: 'calendar', strong: dayName(best.date), text: `was the busiest day (${fmt(best.value)} ${METRICS[metric].unit})` });
		}
		const enq = eventCount('Enquiry');
		const subject = detail('Enquiry:subject')[0];
		if (enq) out.push({ icon: 'mail', strong: `${fmt(enq)} ${enq === 1 ? 'enquiry' : 'enquiries'}`, text: subject ? `mostly about ${subject.label}` : 'sent' });
		return out.slice(0, 5);
	});

	const ICONS: Record<string, string> = {
		people: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0m1-9a3 3 0 1 0 0-6m2 15a6 6 0 0 0-3.5-5.4',
		music: 'M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm12-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
		link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
		calendar: 'M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
		mail: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm18 2-10 7L2 6'
	};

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
								hint: 'Calls and shop',
								rows: [
									{ label: 'Phone number tapped', count: eventCount('Call click'), key: 'e:Call click' },
									{ label: 'Merch “Buy” clicked', count: eventCount('Merch click'), key: 'e:Merch click' },
									{ label: 'Shop launch sign-up', count: eventCount('Launch sign-up'), key: 'e:Launch sign-up' }
								]
									.filter((r) => r.count)
									.sort((a, b) => b.count - a.count),
								empty: 'Phone number taps, merch clicks and shop sign-ups.'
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
		{#if data.demo}
			<p class="status demo" role="note">Demo: made-up numbers for trying this page on your computer. The live site shows real visits.</p>
		{/if}

		<div class="toolbar">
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
							goto(here(v ? `?month=${v}` : `?days=${range}`));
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
			{#if !loading}<span class="card-text compare">▲ ▼ show the change {compareLabel}</span>{/if}
		</div>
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
			<ul class="tiles" aria-label="Totals. Choose one to chart it by day.">
				{#each tiles as t (t.key)}
					{@const c = change(t.value, t.before)}
					{@const top = Math.max(1, ...t.spark)}
					<li>
						<button type="button" class="tile" aria-pressed={metric === t.key} onclick={() => (metric = t.key)}>
							<span class="tile-label">{t.label}</span>
							<span class="tile-value">{fmt(t.value)}</span>
							<span class="tile-note">
								{#if c}<span class="delta" class:down={!c.up}>{c.text}</span> <span class="vs">{compareLabel}</span>{:else}<span class="vs">none {compareLabel.replace('vs ', 'in ')} either</span>{/if}
							</span>
							<svg class="tile-spark" viewBox="0 0 {Math.max(1, t.spark.length - 1)} 20" preserveAspectRatio="none" aria-hidden="true">
								<polyline points={t.spark.map((v, i) => `${i},${20 - (v / top) * 18 - 1}`).join(' ')} />
							</svg>
						</button>
					</li>
				{/each}
			</ul>

			{#if highlights.length}
				<div class="card glance">
					<h3 class="card-title">At a glance</h3>
					<ul>
						{#each highlights as h (h.icon)}
							<li>
								<span class="glance-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d={ICONS[h.icon]} /></svg></span>
								<span><b>{h.strong}</b> {h.text}</span>
							</li>
						{/each}
					</ul>
				</div>
			{/if}

			<div class="card">
				<div class="card-head">
					<h3 class="card-title">{METRICS[metric].label} per day</h3>
					<p class="card-text readout">
						{#if day}Click the day again to go back{:else}Click a day to see just that day{/if}
					</p>
				</div>
				<div class="plot">
					<div class="grid" aria-hidden="true">
						<span style="bottom: 100%"><i>{fmt(scale)}</i></span>
						<span style="bottom: 50%"><i>{fmt(scale / 2)}</i></span>
						<span style="bottom: 0"><i>0</i></span>
						{#if average}
							<span class="avg" style="bottom: {(average / scale) * 100}%"><i>avg {fmt(Math.round(average))}</i></span>
						{/if}
					</div>
					<div class="chart" role="group" aria-label="{METRICS[metric].label} per day" onmouseleave={() => (hover = null)}>
						{#each chart as d, i (d.date)}
							<button
								type="button"
								class="col"
								class:active={hover === i}
								class:picked={day === d.date}
								aria-pressed={day === d.date}
								aria-label="{dayName(d.date)}: {d.value} {METRICS[metric].unit}"
								onmouseenter={() => (hover = i)}
								onfocus={() => (hover = i)}
								onblur={() => (hover = null)}
								onclick={() => {
									day = day === d.date ? null : d.date;
									opened = null;
								}}
							>
								<span class="bar" style="height: {(d.value / scale) * 100}%"></span>
							</button>
						{/each}
					</div>
					{#if shown}
						{@const x = ((shownIndex + 0.5) / chart.length) * 100}
						<div class="tip" style="left: clamp(70px, {x}%, calc(100% - 70px)); bottom: calc({(shown.value / scale) * 100}% + 12px)" aria-live="polite">
							<b>{fmt(shown.value)}</b> {METRICS[metric].unit}<br /><span>{dayName(shown.date)}</span>
						</div>
					{/if}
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
					<div class="lists" style="--cols: {g.cards.length === 4 ? 2 : 3}">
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
															<span class="row-delta" class:down={delta && !delta.up} title={delta ? `${delta.text} ${compareLabel}` : undefined}>{delta?.text.replace(' ', '') ?? ''}</span>
														</span>
														<span class="row-track"><span class="row-bar" style="width: {(r.count / max) * 100}%"></span></span>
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
		grid-template-columns: minmax(0, 1fr);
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
		min-height: 24px;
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
		grid-template-columns: minmax(0, 1fr); /* never wider than the screen */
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

	/* Tiles are buttons: the chosen one is charted below, outlined in red. */
	.tiles li {
		display: grid;
	}

	.tile {
		display: grid;
		align-content: start;
		gap: 4px;
		width: 100%;
		padding: 24px 24px 0;
		overflow: hidden;
		border: 1px solid transparent;
		border-radius: var(--radius);
		background: var(--blush);
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition:
			box-shadow 0.15s ease,
			border-color 0.15s ease;
	}

	.tile:hover {
		box-shadow: 0 8px 24px rgb(148 21 37 / 0.12);
	}

	.tile[aria-pressed='true'] {
		border-color: var(--red);
		box-shadow: inset 0 -3px 0 var(--red);
	}

	.tile:focus-visible {
		outline: 2px solid var(--red);
		outline-offset: 2px;
	}

	.tile-spark {
		display: block;
		width: calc(100% + 48px);
		height: 36px;
		margin: 8px -24px 0;
		overflow: visible;
	}

	.tile-spark polyline {
		fill: none;
		stroke: var(--red);
		stroke-width: 1.5;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
		opacity: 0.55;
	}

	.tile[aria-pressed='true'] .tile-spark polyline {
		opacity: 1;
	}

	/* At a glance: a few plain sentences with icons. */
	.glance {
		gap: 12px;
	}

	.glance ul {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
		gap: 12px 24px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.glance li {
		display: flex;
		gap: 12px;
		align-items: flex-start;
		line-height: 24px;
	}

	.glance b {
		font-weight: 600;
	}

	.glance-icon {
		flex: none;
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border-radius: 50%;
		background: var(--blush-strong);
		color: var(--red-text);
	}

	.glance-icon svg {
		width: 18px;
		height: 18px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	/* Demo notice, and the period bar, which stays in view while scrolling on bigger screens
	   (just under the site header, which also stays in view). */
	@media (min-width: 700px) {
		.toolbar {
			position: sticky;
			top: 76px;
		}
	}

	.demo {
		padding: 10px 16px;
		border-radius: var(--radius);
		background: var(--blush-strong);
		color: var(--ink);
		font-size: 15px;
	}

	.toolbar {
		position: relative;
		z-index: 5;
		display: grid;
		gap: 8px;
		margin-block: -8px; /* keep the page's centring (margin-inline: auto) */
		padding-block: 8px;
		background: rgb(var(--bg-rgb) / 0.92);
		backdrop-filter: blur(8px);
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


	/* Daily bars: thin, rounded at the top, 2px gaps; the hit area is the whole column.
	   Gridlines with values sit behind them (left gutter), plus a dashed average line. */
	.plot {
		position: relative;
		height: 200px;
		margin: 16px 0 0 40px;
	}

	.grid span {
		position: absolute;
		left: -40px;
		right: 0;
		border-top: 1px solid var(--line);
	}

	.grid i {
		position: absolute;
		left: 0;
		top: -9px;
		width: 34px;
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

	.chart {
		position: relative;
		display: flex;
		align-items: stretch;
		gap: 2px;
		height: 100%;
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

	.tip span {
		opacity: 0.8;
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
		margin-left: 40px;
		padding-top: 6px;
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
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
		min-width: 0;
	}

	.group-title {
		margin: 16px 0 0;
	}

	/* Rows without leftovers: three cards across, or two by two for groups of four. Cards keep
	   their own height, so opening a row doesn't stretch its neighbours. */
	.lists {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-items: start;
		gap: 24px;
	}

	@media (min-width: 700px) {
		.lists {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (min-width: 1100px) {
		.lists {
			grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
		}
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
		grid-template-columns: minmax(0, 1fr); /* long labels shorten with "…" instead of widening */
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
	.delta {
		font-size: 13px;
		font-weight: 600;
		color: var(--ink);
	}

	.delta.down {
		font-weight: 500;
		color: var(--muted);
	}

	.row-delta {
		min-width: 3.6em;
		font-size: 12px;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		text-align: right;
		color: var(--ink);
		white-space: nowrap;
	}

	.row-delta.down {
		font-weight: 500;
		color: var(--muted);
	}

	.compare {
		font-size: 14px;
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
		min-width: 2.6em;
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

		.rows li {
			margin-inline: 0;
		}

		.detail {
			padding-left: 8px;
		}

		/* Phones: tiles two across, compact. */
		.tiles {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 12px;
		}

		.tile {
			padding: 14px 14px 0;
		}

		.tile-value {
			font-size: 30px;
		}

		.tile-note {
			font-size: 12px;
		}

		.tile-note .vs {
			display: none; /* the toolbar already says what the change compares with */
		}

		.tiles li:last-child:nth-child(odd) {
			grid-column: 1 / -1;
		}

		.tile-spark {
			width: calc(100% + 28px);
			height: 28px;
			margin-inline: -14px;
		}

		.month {
			margin-left: 0;
		}

		.plot {
			height: 160px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.results,
		.list,
		.chev,
		.tile {
			transition: none;
		}
	}
</style>
