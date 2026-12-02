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
	/** Each section's own chart, above its lists. */
	const SECTION_METRIC: Record<string, string> = { music: 'e:Listen', audience: 'visitors' };

	// Contact & shop: tabs pick what the chart and the list below it show.
	const CONTACT_TABS = [
		{ id: 'enquiries', label: 'Enquiries', unit: 'enquiries', keys: ['e:Enquiry'], list: 'By subject', hint: 'Contact form messages sent', empty: 'Shows when someone sends the contact form.' },
		{ id: 'actions', label: 'Calls & shop', unit: 'actions', keys: ['e:Call click', 'e:Launch sign-up'], list: 'By action', hint: 'Phone number taps and shop sign-ups', empty: 'Shows when someone taps the phone number or signs up for the shop launch.' },
		{ id: 'socials', label: 'Social links', unit: 'social clicks', keys: ['e:Social click'], list: 'By platform', hint: 'Clicks on the social links in the footer', empty: 'Shows when someone opens a social link in the footer.' },
		{ id: 'merch', label: 'Merch', unit: 'merch clicks', keys: ['e:Merch click'], list: 'By item', hint: 'Clicks on “Buy”', empty: 'Shows when someone clicks “Buy” on an item.' }
	] as const;
	type ContactTab = (typeof CONTACT_TABS)[number]['id'];
	let contactTab = $state<ContactTab>('enquiries');
	const tab = $derived(CONTACT_TABS.find((t) => t.id === contactTab)!);
	const sumOf = (d: Day, keys: readonly string[]) => keys.reduce((n, k) => n + valueOf(d, k), 0);

	/** What a section's chart shows: one total, or for Contact & shop the chosen tab. */
	const section = $derived.by(() => {
		if (view === 'contact') return { label: tab.label, unit: tab.unit, keys: tab.keys as readonly string[] };
		const key = SECTION_METRIC[view] ?? 'visitors';
		return { label: METRICS[key].label, unit: METRICS[key].unit, keys: [key] as readonly string[] };
	});
	const sectionPoints = $derived(period.map((d) => ({ date: d.date, value: sumOf(d, section.keys) })));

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
					{@const top = Math.max(1, ...k.spark)}
					<li>
						<button type="button" class="kpi" aria-pressed={metric === k.key} onclick={() => (metric = k.key)}>
							<span class="kpi-label">{k.label}</span>
							<span class="kpi-value">{fmt(k.value)}</span>
							<span class="kpi-delta" class:down={c && !c.up}>{c ? c.text : '–'} <span>{compareLabel}</span></span>
							<svg class="kpi-spark" viewBox="0 0 {Math.max(1, k.spark.length - 1)} 20" preserveAspectRatio="none" aria-hidden="true">
								<polyline points={k.spark.map((v, i) => `${i},${20 - (v / top) * 18 - 1}`).join(' ')} />
							</svg>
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

			<div class="grid-4">
				<RankList title="Top releases" hint="Listen clicks" rows={lists.releases} empty="No listen clicks yet." pairTitle="Platforms chosen" {...common} more={{ label: 'All music', onclick: () => show('music') }} />
				<RankList title="Traffic sources" hint="Where visitors came from" rows={lists.sources} empty="No visits yet." {...common} more={{ label: 'All audience', onclick: () => show('audience') }} />
				<RankList title="Countries" hint="Page views" rows={lists.countries} empty="No visits yet." {...common} more={{ label: 'All audience', onclick: () => show('audience') }} />
				<RankList title="Enquiries" hint="By subject" rows={lists.enquiries} empty="No enquiries yet." {...common} more={{ label: 'Contact & shop', onclick: () => show('contact') }} />
			</div>
		{:else}
			{@const total = sectionPoints.reduce((n, p) => n + p.value, 0)}
			{@const before = previous.reduce((n, d) => n + sumOf(d, section.keys), 0)}
			{@const c = change(day ? (sectionPoints.find((p) => p.date === day)?.value ?? 0) : total, before)}
			{#if view === 'contact'}
				<div class="tabs" role="group" aria-label="Show">
					{#each CONTACT_TABS as t (t.id)}
						<button type="button" class="tab" aria-pressed={contactTab === t.id} onclick={() => (contactTab = t.id)}>
							{t.label}
							<span class="tab-count">{fmt(current.reduce((n, d) => n + sumOf(d, t.keys), 0))}</span>
						</button>
					{/each}
				</div>
			{/if}
			<section class="panel" aria-label="{section.label} per day">
				<header class="panel-head">
					<div>
						<h2>{section.label} per day</h2>
						<p class="muted">{view === 'contact' ? `${tab.hint} · click a day to see just that day` : 'Click a day to see just that day'}</p>
					</div>
					<div class="panel-total">
						<span>{fmt(day ? (sectionPoints.find((p) => p.date === day)?.value ?? 0) : total)}</span>
						{#if c}<small class:down={!c.up}>{c.text}</small>{/if}
					</div>
				</header>
				<DailyChart points={sectionPoints} unit={section.unit} bind:day />
			</section>
		{/if}

		{#if view === 'music'}
			<div class="grid-3">
				<RankList title="Most listened releases" hint="Clicks on a release’s listen links" rows={lists.releases} empty="Shows when someone opens a release and picks where to listen." pairTitle="Platforms chosen" limit={10} {...common} />
				<RankList title="Streaming platforms" hint="Where listeners went" rows={lists.platforms} empty="Spotify, Apple Music and the others, as listeners choose them." pairTitle="Releases that led here" limit={10} {...common} />
				<RankList title="Most played videos" hint="Plays on the site" rows={lists.videos} empty="Shows when someone plays a video on the site." limit={10} {...common} />
			</div>
		{:else if view === 'audience'}
			<div class="grid-2">
				<RankList title="Top pages" hint="Page views" rows={lists.pages} empty="Shows once people visit the site." limit={10} {...common} />
				<RankList title="Traffic sources" hint="Sites and apps that sent people here" rows={lists.sources} empty="Instagram, Google, WhatsApp… as people arrive from them." limit={10} {...common} />
				<RankList title="Countries" hint="Page views" rows={lists.countries} empty="Shows once people visit the site." limit={10} {...common} />
				<RankList title="Devices" hint="Page views" rows={lists.devices} empty="Mobile, tablet or desktop." {...common} />
			</div>
		{:else if view === 'contact'}
			{@const rows = { enquiries: lists.enquiries, actions: lists.actions, socials: lists.socials, merch: lists.merch }[contactTab]}
			{#key contactTab}
				<RankList title={tab.list} hint="{tab.label} · {rangeLabel.toLowerCase()}" {rows} empty={tab.empty} limit={10} {...common} />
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

	/* Contact & shop: what the chart and list show. */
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

	/* KPI cards: pick one to chart it. */
	.kpis {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: 16px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.kpis li {
		display: grid;
	}

	.kpi {
		position: relative;
		display: grid;
		align-content: start;
		gap: 2px;
		width: 100%;
		padding: 18px 18px 0;
		overflow: hidden;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--panel);
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition:
			border-color 0.15s ease,
			box-shadow 0.15s ease;
	}

	.kpi:hover {
		box-shadow: 0 6px 20px rgb(0 0 0 / 0.06);
	}

	.kpi[aria-pressed='true'] {
		border-color: var(--red);
		box-shadow: inset 0 3px 0 var(--red);
	}

	.kpi-label {
		color: var(--muted);
		font: 500 14px/20px var(--font-heading);
	}

	.kpi-value {
		font: 400 36px/1.15 var(--font-display);
		letter-spacing: 0.01em;
		font-variant-numeric: tabular-nums;
	}

	.kpi-delta {
		color: var(--ink);
		font-size: 13px;
		font-weight: 600;
	}

	.kpi-delta.down {
		color: var(--muted);
	}

	.kpi-delta span {
		color: var(--muted);
		font-weight: 400;
	}

	.kpi-spark {
		display: block;
		width: calc(100% + 36px);
		height: 34px;
		margin: 10px -18px 0;
		overflow: visible;
	}

	.kpi-spark polyline {
		fill: none;
		stroke: var(--red);
		stroke-width: 1.5;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
		opacity: 0.5;
	}

	.kpi[aria-pressed='true'] .kpi-spark polyline {
		opacity: 1;
	}

	/* Layout rows */
	.row-2-1 {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		gap: 20px;
		align-items: start;
	}

	.grid-4,
	.grid-3,
	.grid-2 {
		display: grid;
		gap: 20px;
		align-items: start;
	}

	.grid-4 {
		grid-template-columns: repeat(4, minmax(0, 1fr));
	}

	.grid-3 {
		grid-template-columns: repeat(3, minmax(0, 1fr));
	}

	.grid-2 {
		grid-template-columns: repeat(2, minmax(0, 1fr));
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

		.grid-4,
		.grid-3 {
			grid-template-columns: repeat(2, minmax(0, 1fr));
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
			gap: 12px;
		}

		.kpis li,
		.kpis li:nth-child(n + 4) {
			grid-column: auto;
		}

		.kpis li:last-child:nth-child(odd) {
			grid-column: 1 / -1;
		}

		.kpi {
			padding: 14px 14px 0;
		}

		.kpi-value {
			font-size: 28px;
		}

		.kpi-delta span {
			display: none;
		}

		.kpi-spark {
			width: calc(100% + 28px);
			height: 26px;
			margin-inline: -14px;
		}

		.grid-4,
		.grid-3,
		.grid-2 {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.kpi {
			transition: none;
		}
	}
</style>
