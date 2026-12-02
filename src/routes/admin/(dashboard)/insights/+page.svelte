<script lang="ts">
	import { site } from '#lib/content.ts';
	import { countOf, pairsOf, summarize, type Day, type Row } from '#lib/insights.ts';
	import { goto, replaceState } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import TopBar from '../TopBar.svelte';
	import { ICONS } from '../menu.ts';
	import DailyChart from './DailyChart.svelte';
	import RankList from './RankList.svelte';
	import { change, country, dayName, fmt, monthName, percent } from './format.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// The section shown comes from the dashboard's left menu (?view=…).
	const VIEWS = [
		{ id: 'overview', label: 'Overview' },
		{ id: 'music', label: 'Music' },
		{ id: 'audience', label: 'Audience' },
		{ id: 'contact', label: 'Contact & shop' }
	] as const;
	type View = (typeof VIEWS)[number]['id'];

	const params = page.url.searchParams;
	const RANGES = [7, 30, 90];
	const view = $derived.by<View>(() => {
		const v = page.url.searchParams.get('view');
		return VIEWS.some((x) => x.id === v) ? (v as View) : 'overview';
	});
	let range = $state(RANGES.includes(Number(params.get('days'))) ? Number(params.get('days')) : 30);
	let day = $state<string | null>(null);
	let metric = $state('visitors');

	const month = $derived(data.ready ? data.month : null);
	const loading = $derived(!!navigating.to);

	/** This page's address with the current choices (and ?demo while trying it locally). */
	function address(next: { view?: View; days?: number; month?: string | null } = {}) {
		const q = new URLSearchParams();
		const v = next.view ?? view;
		if (v !== 'overview') q.set('view', v);
		const m = next.month === undefined ? month : next.month;
		if (m) q.set('month', m);
		else q.set('days', String(next.days ?? range));
		let query = `?${q}`;
		if (data.demo) query += '&demo';
		return query;
	}

	function show(next: View) {
		goto(address({ view: next }));
	}

	function pickRange(days: number) {
		day = null;
		if (month) {
			goto(address({ days, month: null })); // back from a month: load the recent days
			return;
		}
		range = days;
		replaceState(address(), {});
	}

	// ---- Numbers ----------------------------------------------------------------------------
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
	const rangeLabel = $derived(month ? monthName(month) : `Last ${range} days`);
	const stats = $derived(data.ready ? summarize(current) : null);
	const hasData = $derived(all.some((d) => d.visitors || Object.keys(d.fields).length));
	const prevVisitors = $derived(previous.reduce((n, d) => n + d.visitors, 0));

	const eventCount = (name: string) => stats?.events.find((e) => e.label === name)?.count ?? 0;
	const detail = (key: string): Row[] => stats?.details[key] ?? [];
	const valueOf = (d: Day, key: string) => (key === 'visitors' ? d.visitors : (d.fields[key] ?? 0));

	const METRICS: Record<string, { label: string; unit: string }> = {
		visitors: { label: 'Visitors', unit: 'visitors' },
		pv: { label: 'Page views', unit: 'page views' },
		'e:Listen': { label: 'Listen clicks', unit: 'listen clicks' },
		'e:Video play': { label: 'Video plays', unit: 'video plays' },
		'e:Enquiry': { label: 'Enquiries', unit: 'enquiries' }
	};

	const kpis = $derived(
		stats
			? [
					{ key: 'visitors', value: stats.visitors, before: prevVisitors },
					{ key: 'pv', value: stats.pageviews, before: countOf(previous, 'pv') },
					{ key: 'e:Listen', value: eventCount('Listen'), before: countOf(previous, 'e:Listen') },
					{ key: 'e:Video play', value: eventCount('Video play'), before: countOf(previous, 'e:Video play') },
					{ key: 'e:Enquiry', value: eventCount('Enquiry'), before: countOf(previous, 'e:Enquiry') }
				].map((k) => ({ ...k, ...METRICS[k.key], spark: period.map((d) => valueOf(d, k.key)) }))
			: []
	);

	const chartPoints = $derived(period.map((d) => ({ date: d.date, value: valueOf(d, metric) })));
	// Visitors with no other site recorded came straight in (typed, bookmarked, or an app that hides it).
	const direct = $derived(stats ? Math.max(0, stats.visitors - stats.referrers.reduce((n, r) => n + r.count, 0)) : 0);

	const lists = $derived.by(() => {
		if (!stats) return null;
		return {
			releases: detail('Listen:release'),
			platforms: detail('Listen:platform'),
			videos: detail('Video play:video'),
			pages: stats.pages.map((r) => ({ ...r, label: r.label === '/' ? 'Home' : r.label })),
			sources: [...stats.referrers, ...(direct ? [{ label: 'Direct / unknown', count: direct }] : [])],
			countries: stats.countries.map((r) => ({ ...r, label: country(r.label) })),
			devices: stats.devices,
			enquiries: detail('Enquiry:subject'),
			actions: [
				{ label: 'Phone number tapped', count: eventCount('Call click'), key: 'e:Call click' },
				{ label: 'Shop launch sign-up', count: eventCount('Launch sign-up'), key: 'e:Launch sign-up' }
			]
				.filter((r) => r.count)
				.sort((a, b) => b.count - a.count),
			socials: detail('Social click:platform'),
			merch: detail('Merch click:item')
		};
	});

	// ---- Tabs: on every page they pick what the list (and on sections, the chart) shows ----
	type Tab = {
		id: string;
		label: string;
		chart: string;
		unit: string;
		keys: readonly string[];
		list: string;
		hint: string;
		empty: string;
		rows: Row[];
		pairTitle?: string;
		more?: View;
	};
	const TABS = $derived.by<Record<View, Tab[]>>(() => {
		const l = lists;
		const none: Row[] = [];
		return {
			overview: [
				{ id: 'releases', label: 'Releases', chart: 'Listen clicks', unit: 'listen clicks', keys: ['e:Listen'], list: 'Top releases', hint: 'Listen clicks', empty: 'No listen clicks yet.', rows: l?.releases ?? none, pairTitle: 'Platforms chosen', more: 'music' },
				{ id: 'sources', label: 'Traffic sources', chart: 'Visitors', unit: 'visitors', keys: ['visitors'], list: 'Traffic sources', hint: 'Where visitors came from', empty: 'No visits yet.', rows: l?.sources ?? none, more: 'audience' },
				{ id: 'countries', label: 'Countries', chart: 'Page views', unit: 'page views', keys: ['pv'], list: 'Countries', hint: 'Page views', empty: 'No visits yet.', rows: l?.countries ?? none, more: 'audience' },
				{ id: 'enquiries', label: 'Enquiries', chart: 'Enquiries', unit: 'enquiries', keys: ['e:Enquiry'], list: 'Enquiries', hint: 'By subject', empty: 'No enquiries yet.', rows: l?.enquiries ?? none, more: 'contact' }
			],
			music: [
				{ id: 'releases', label: 'Releases', chart: 'Listen clicks', unit: 'listen clicks', keys: ['e:Listen'], list: 'By release', hint: 'Clicks on a release’s listen links', empty: 'Shows when someone opens a release and picks where to listen.', rows: l?.releases ?? none, pairTitle: 'Platforms chosen' },
				{ id: 'platforms', label: 'Platforms', chart: 'Listen clicks', unit: 'listen clicks', keys: ['e:Listen'], list: 'By platform', hint: 'Where listeners went', empty: 'Spotify, Apple Music and the others, as listeners choose them.', rows: l?.platforms ?? none, pairTitle: 'Releases that led here' },
				{ id: 'videos', label: 'Videos', chart: 'Video plays', unit: 'video plays', keys: ['e:Video play'], list: 'By video', hint: 'Plays on the site', empty: 'Shows when someone plays a video on the site.', rows: l?.videos ?? none }
			],
			audience: [
				{ id: 'sources', label: 'Traffic sources', chart: 'Visitors', unit: 'visitors', keys: ['visitors'], list: 'By source', hint: 'Sites and apps that sent people here', empty: 'Instagram, Google, WhatsApp… as people arrive from them.', rows: l?.sources ?? none },
				{ id: 'pages', label: 'Pages', chart: 'Page views', unit: 'page views', keys: ['pv'], list: 'By page', hint: 'Page views', empty: 'Shows once people visit the site.', rows: l?.pages ?? none },
				{ id: 'countries', label: 'Countries', chart: 'Page views', unit: 'page views', keys: ['pv'], list: 'By country', hint: 'Page views', empty: 'Shows once people visit the site.', rows: l?.countries ?? none },
				{ id: 'devices', label: 'Devices', chart: 'Page views', unit: 'page views', keys: ['pv'], list: 'By device', hint: 'Page views', empty: 'Mobile, tablet or desktop.', rows: l?.devices ?? none }
			],
			contact: [
				{ id: 'enquiries', label: 'Enquiries', chart: 'Enquiries', unit: 'enquiries', keys: ['e:Enquiry'], list: 'By subject', hint: 'Contact form messages sent', empty: 'Shows when someone sends the contact form.', rows: l?.enquiries ?? none },
				{ id: 'actions', label: 'Calls & shop', chart: 'Calls & shop', unit: 'actions', keys: ['e:Call click', 'e:Launch sign-up'], list: 'By action', hint: 'Phone number taps and shop sign-ups', empty: 'Shows when someone taps the phone number or signs up for the shop launch.', rows: l?.actions ?? none },
				{ id: 'socials', label: 'Social links', chart: 'Social link clicks', unit: 'social clicks', keys: ['e:Social click'], list: 'By platform', hint: 'Clicks on the social links in the footer', empty: 'Shows when someone opens a social link in the footer.', rows: l?.socials ?? none },
				{ id: 'merch', label: 'Merch', chart: 'Merch clicks', unit: 'merch clicks', keys: ['e:Merch click'], list: 'By item', hint: 'Clicks on “Buy”', empty: 'Shows when someone clicks “Buy” on an item.', rows: l?.merch ?? none }
			]
		};
	});
	/** The tab chosen on each page (kept while switching pages). */
	let picked = $state<Partial<Record<View, string>>>({});
	const tabs = $derived(TABS[view]);
	const tab = $derived(tabs.find((t) => t.id === picked[view]) ?? tabs[0]);
	const sumOf = (d: Day, keys: readonly string[]) => keys.reduce((n, k) => n + valueOf(d, k), 0);
	const sectionPoints = $derived(period.map((d) => ({ date: d.date, value: sumOf(d, tab.keys) })));

	// "At a glance": the period in a few plain sentences.
	const highlights = $derived.by(() => {
		if (!stats || !lists) return [];
		const out: { icon: string; strong: string; text: string }[] = [];
		const v = change(stats.visitors, prevVisitors);
		out.push({
			icon: ICONS.audience,
			strong: `${fmt(stats.visitors)} visitors`,
			text: v && v.text !== 'new' ? `${v.up ? 'up' : 'down'} ${v.text.replace(/[▲▼] /, '')} ${compareLabel}` : day ? 'on this day' : 'in this period'
		});
		const song = lists.releases[0];
		if (song) {
			const top = pairsOf(current, song.key!)[0];
			out.push({ icon: ICONS.music, strong: song.label, text: `is the most listened release (${fmt(song.count)} clicks${top ? `, mostly ${top.label}` : ''})` });
		}
		const src = stats.referrers[0];
		if (src) out.push({ icon: ICONS.link, strong: src.label, text: `sends the most visitors (${percent(src.count, stats.visitors)})` });
		if (!day && chartPoints.length > 1) {
			const best = chartPoints.reduce((a, b) => (b.value > a.value ? b : a), chartPoints[0]);
			if (best.value) out.push({ icon: ICONS.calendar, strong: dayName(best.date), text: `was the busiest day (${fmt(best.value)} ${METRICS[metric].unit})` });
		}
		const enq = eventCount('Enquiry');
		const subject = lists.enquiries[0];
		if (enq) out.push({ icon: ICONS.contact, strong: `${fmt(enq)} ${enq === 1 ? 'enquiry' : 'enquiries'}`, text: subject ? `mostly about ${subject.label}` : 'sent' });
		return out;
	});

	const viewTitle = $derived(VIEWS.find((v) => v.id === view)!.label);
	const sub = $derived(
		day ? `${dayName(day)} only` : month ? monthName(month) : period.length ? `${dayName(period[0].date)} – today` : ''
	);
	const common = $derived({ period, current, previous, compareLabel, rangeLabel, day });
</script>

<svelte:head>
	<title>{viewTitle} · Insights — {site.name}</title>
</svelte:head>

{#snippet icon(d: string)}
	<svg viewBox="0 0 24 24" aria-hidden="true"><path {d} /></svg>
{/snippet}

{#snippet subline()}
	{#if loading}Loading…{:else}{sub}{/if}
	{#if day}<button type="button" class="clear" onclick={() => (day = null)}>Show {month ? monthName(month) : `all ${range} days`} ×</button>{/if}
{/snippet}

{#snippet tabBar()}
	<div class="tabs" role="group" aria-label="Show">
		{#each tabs as t (t.id)}
			<button type="button" class="tab" aria-pressed={tab.id === t.id} onclick={() => (picked[view] = t.id)}>
				{t.label}
				<span class="tab-count">{fmt(current.reduce((n, d) => n + sumOf(d, t.keys), 0))}</span>
			</button>
		{/each}
	</div>
{/snippet}

{#snippet controls()}
	<div class="segmented" role="group" aria-label="Period">
		{#each RANGES as d (d)}
			<button type="button" aria-pressed={!month && !day && range === d} onclick={() => pickRange(d)}>{d}d</button>
		{/each}
	</div>
	{#if data.ready && data.months.length}
		<select
			class="month"
			aria-label="Month"
			value={month ?? ''}
			onchange={(e) => {
				day = null;
				goto(address({ month: e.currentTarget.value || null }));
			}}
		>
			<option value="">Month…</option>
			{#each data.months as m (m)}<option value={m}>{monthName(m)}</option>{/each}
		</select>
	{/if}
{/snippet}

<TopBar title={viewTitle} sub={data.ready ? subline : undefined} controls={data.ready ? controls : undefined} />

<main id="main" tabindex="-1" class:loading>
	{#if data.demo}
		<p class="notice">Demo: made-up numbers for trying this dashboard on your computer. The live site shows real visits.</p>
	{/if}

	{#if !data.ready}
		<div class="panel message">
			<h2>Statistics aren’t switched on</h2>
			<p>
				They are kept in the same Upstash Redis database as the team list. Add <code>UPSTASH_REDIS_REST_URL</code> and
				<code>UPSTASH_REDIS_REST_TOKEN</code> to the hosting settings and redeploy.
			</p>
		</div>
	{:else if !hasData}
		<div class="panel message">
			<h2>No visits recorded yet</h2>
			<p>
				The website starts counting as soon as this version is live. Open the site on your phone, play a video or pick a
				platform on a release, then come back: the numbers show within seconds.
			</p>
			<p class="muted">Visits while someone runs the site on their own computer (localhost) are never counted.</p>
		</div>
	{:else if stats && lists}
		{#if view === 'overview'}
			<ul class="kpis" aria-label="Totals. Choose one to chart it.">
				{#each kpis as k (k.key)}
					{@const c = change(k.value, k.before)}
					{@const week = k.spark.slice(-7)}
					{@const top = Math.max(1, ...week)}
					<li>
						<button
							type="button"
							class="kpi"
							aria-pressed={metric === k.key}
							title={c ? `${c.text} ${compareLabel}` : undefined}
							onclick={() => (metric = k.key)}
						>
							<span class="kpi-label">{k.label}</span>
							<span class="kpi-value">{fmt(k.value)}</span>
							<!-- The last 7 days of the period, today on the right. -->
							<svg class="kpi-bars" viewBox="0 0 64 28" aria-hidden="true">
								{#each week as v, i (i)}
									{@const h = Math.max(2, (v / top) * 26)}
									<rect x={i * 9.5} y={28 - h} width="6.5" height={h} rx="1.5" />
								{/each}
							</svg>
							<span class="kpi-delta" class:down={c && !c.up}>{c ? c.text : '–'}</span>
						</button>
					</li>
				{/each}
			</ul>

			<div class="row-2-1">
				<section class="panel" aria-label="{METRICS[metric].label} per day">
					<header class="panel-head">
						<div>
							<h2>{METRICS[metric].label} per day</h2>
							<p class="muted">Pick a total above to chart it · click a day to see just that day</p>
						</div>
					</header>
					<DailyChart points={chartPoints} unit={METRICS[metric].unit} bind:day />
				</section>

				<section class="panel glance" aria-label="At a glance">
					<header class="panel-head"><h2>At a glance</h2></header>
					<ul>
						{#each highlights as h (h.strong)}
							<li>
								<span class="glance-icon">{@render icon(h.icon)}</span>
								<span><b>{h.strong}</b> {h.text}</span>
							</li>
						{/each}
					</ul>
				</section>
			</div>

			{@render tabBar()}
			{#key tab.id}
				<RankList title={tab.list} hint={tab.hint} rows={tab.rows} empty={tab.empty} pairTitle={tab.pairTitle} limit={10} {...common} more={tab.more ? { label: `All ${VIEWS.find((v) => v.id === tab.more)!.label.toLowerCase()}`, onclick: () => show(tab.more!) } : null} />
			{/key}
		{:else}
			{@const total = sectionPoints.reduce((n, p) => n + p.value, 0)}
			{@const before = previous.reduce((n, d) => n + sumOf(d, tab.keys), 0)}
			{@const c = change(day ? (sectionPoints.find((p) => p.date === day)?.value ?? 0) : total, before)}
			{@render tabBar()}
			<section class="panel" aria-label="{tab.chart} per day">
				<header class="panel-head">
					<div>
						<h2>{tab.chart} per day</h2>
						<p class="muted">Click a day to see just that day</p>
					</div>
					<div class="panel-total">
						<span>{fmt(day ? (sectionPoints.find((p) => p.date === day)?.value ?? 0) : total)}</span>
						{#if c}<small class:down={!c.up}>{c.text}</small>{/if}
					</div>
				</header>
				<DailyChart points={sectionPoints} unit={tab.unit} bind:day />
			</section>
		{/if}

		{#if view !== 'overview'}
			{#key tab.id}
				<RankList title={tab.list} hint={tab.hint} rows={tab.rows} empty={tab.empty} pairTitle={tab.pairTitle} limit={10} {...common} />
			{/key}
		{/if}

		<p class="foot muted">
			▲ ▼ show the change {compareLabel}. Counted by the website itself and kept for good: only totals, no names, e-mail
			or IP addresses. Ad blockers don’t affect these numbers.
			{#if data.umami}<a href={data.umami} target="_blank" rel="noopener noreferrer">Compare with Umami</a>.{/if}
		</p>
	{/if}
</main>

<style>
	svg {
		width: 20px;
		height: 20px;
		flex: none;
	}

	svg path {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.kpi:focus-visible,
	.segmented button:focus-visible,
	.clear:focus-visible {
		outline: 2px solid var(--red);
		outline-offset: 2px;
	}

	/* Tabs: what the chart and list show. */
	.tabs {
		display: flex;
		gap: 8px;
		overflow-x: auto;
		padding: 2px;
		scrollbar-width: thin;
	}

	.tab {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		flex: none;
		height: 40px;
		padding: 0 16px;
		border: 1px solid var(--line);
		border-radius: 999px;
		background: var(--panel);
		color: var(--ink);
		font: 600 14px/20px var(--font-heading);
		cursor: pointer;
	}

	.tab:hover {
		border-color: var(--line-strong);
	}

	.tab[aria-pressed='true'] {
		border-color: var(--red);
		background: var(--red);
		color: var(--on-accent);
	}

	.tab-count {
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}

	.tab[aria-pressed='true'] .tab-count {
		color: var(--on-accent);
		opacity: 0.85;
	}

	.tab:focus-visible {
		outline: 2px solid var(--red);
		outline-offset: 2px;
	}

	.clear {
		padding: 0;
		border: 0;
		background: none;
		color: var(--red-text);
		font: 500 14px var(--font-heading);
		cursor: pointer;
	}

	.segmented {
		display: inline-flex;
		padding: 3px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--panel);
	}

	.segmented button {
		min-width: 48px;
		padding: 6px 12px;
		border: 0;
		border-radius: 7px;
		background: none;
		color: var(--muted);
		font: 600 14px/20px var(--font-heading);
		cursor: pointer;
	}

	.segmented button:hover {
		color: var(--ink);
	}

	.segmented button[aria-pressed='true'] {
		background: var(--red);
		color: var(--on-accent);
	}

	.month {
		height: 40px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--panel);
		color: var(--ink);
		font: 500 14px var(--font-heading);
	}

	.panel-total {
		display: grid;
		justify-items: end;
		gap: 2px;
	}

	.panel-total span {
		font: 400 30px/1 var(--font-display);
		font-variant-numeric: tabular-nums;
	}

	.panel-total small {
		white-space: nowrap;
		color: var(--ink);
		font-size: 13px;
		font-weight: 600;
	}

	.panel-total small.down {
		color: var(--muted);
		font-weight: 500;
	}

	/* KPI cards: compact, with the last 7 days as mini bars. Pick one to chart it. */
	.kpis {
		--up: #1d7a3d;
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: 12px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	:global(:root[data-theme='dark']) .kpis {
		--up: #6fd28f;
	}

	.kpis li {
		display: grid;
	}

	.kpi {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: end;
		gap: 4px 12px;
		width: 100%;
		padding: 14px 16px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: var(--panel);
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition:
			background-color 0.15s ease,
			border-color 0.15s ease;
	}

	.kpi:hover {
		border-color: var(--line-strong);
	}

	.kpi[aria-pressed='true'] {
		border-color: var(--red);
		background: var(--red);
		color: var(--on-accent);
	}

	.kpi-label {
		grid-column: 1 / -1;
		color: var(--muted);
		font: 500 13px/18px var(--font-heading);
	}

	.kpi-value {
		font: 600 24px/1.15 var(--font-heading);
		font-variant-numeric: tabular-nums;
	}

	.kpi-bars {
		grid-row: 2 / span 2;
		grid-column: 2;
		width: 64px;
		height: 28px;
	}

	.kpi-bars rect {
		fill: var(--red);
		opacity: 0.35;
	}

	.kpi-bars rect:last-child {
		opacity: 1;
	}

	.kpi-delta {
		color: var(--up);
		font-size: 12px;
		font-weight: 600;
	}

	.kpi-delta.down {
		color: var(--red-text);
	}

	.kpi[aria-pressed='true'] :is(.kpi-label, .kpi-delta) {
		color: var(--on-accent);
		opacity: 0.85;
	}

	.kpi[aria-pressed='true'] .kpi-bars rect {
		fill: var(--on-accent);
		opacity: 0.5;
	}

	.kpi[aria-pressed='true'] .kpi-bars rect:last-child {
		opacity: 1;
	}

	/* Layout rows */
	.row-2-1 {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		gap: 20px;
		align-items: start;
	}

	/* At a glance */
	.glance ul {
		display: grid;
		gap: 14px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.glance li {
		display: flex;
		align-items: flex-start;
		gap: 12px;
		font-size: 14px;
		line-height: 21px;
	}

	.glance b {
		font-weight: 600;
	}

	.glance-icon {
		display: grid;
		place-items: center;
		width: 30px;
		height: 30px;
		flex: none;
		border-radius: 8px;
		background: var(--blush-strong);
		color: var(--red-text);
	}

	.glance-icon svg {
		width: 16px;
		height: 16px;
	}

	.foot a {
		color: var(--red-text);
		text-decoration: underline;
	}

	/* ---- Narrower screens ---- */
	/* Five totals: three on top, two wider ones below, so no gap is left. */
	@media (max-width: 1280px) {
		.kpis {
			grid-template-columns: repeat(6, minmax(0, 1fr));
		}

		.kpis li {
			grid-column: span 2;
		}

		.kpis li:nth-child(n + 4) {
			grid-column: span 3;
		}
	}

	@media (max-width: 1080px) {
		.row-2-1 {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	@media (max-width: 640px) {
		.tabs {
			flex-wrap: wrap;
			overflow: visible;
		}

		.tab {
			height: 36px;
			padding: 0 14px;
		}

		.segmented {
			flex: 1;
		}

		.segmented button {
			flex: 1;
		}

		.kpis {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 10px;
		}

		.kpis li,
		.kpis li:nth-child(n + 4) {
			grid-column: auto;
		}

		.kpis li:last-child:nth-child(odd) {
			grid-column: 1 / -1;
		}

		.kpi {
			padding: 12px 14px;
		}

		.kpi-value {
			font-size: 22px;
		}

		.kpi-bars {
			width: 52px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.kpi {
			transition: none;
		}
	}
</style>
