<script lang="ts">
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import { site } from '#lib/content.ts';
	import { countOf, pairsOf, summarize, type Day, type Row } from '#lib/insights.ts';
	import { goto, replaceState } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import DailyChart from './DailyChart.svelte';
	import RankList from './RankList.svelte';
	import { change, country, dayName, fmt, monthName, percent } from './format.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// ---- Sections (left menu) -------------------------------------------------------------
	const VIEWS = [
		{ id: 'overview', label: 'Overview', icon: 'M3 13h8V3H3v10Zm0 8h8v-6H3v6Zm10 0h8V11h-8v10Zm0-18v6h8V3h-8Z' },
		{ id: 'music', label: 'Music', icon: 'M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm12-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z' },
		{ id: 'audience', label: 'Audience', icon: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0m1-9a3 3 0 1 0 0-6m2 15a6 6 0 0 0-3.5-5.4' },
		{ id: 'contact', label: 'Contact & shop', icon: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm18 2-10 7L2 6' }
	] as const;
	type View = (typeof VIEWS)[number]['id'];

	const ICON = {
		link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
		calendar: 'M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
		edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z',
		team: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0m1-9a3 3 0 1 0 0-6m2 15a6 6 0 0 0-3.5-5.4',
		out: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
		menu: 'M3 6h18M3 12h18M3 18h18',
		close: 'M6 6l12 12M18 6 6 18',
		web: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20'
	};

	const params = page.url.searchParams;
	const RANGES = [7, 30, 90];
	let view = $state<View>(VIEWS.some((v) => v.id === params.get('view')) ? (params.get('view') as View) : 'overview');
	let range = $state(RANGES.includes(Number(params.get('days'))) ? Number(params.get('days')) : 30);
	let day = $state<string | null>(null);
	let metric = $state('visitors');
	let menuOpen = $state(false);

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
		if (data.ready && data.demo) query += '&demo';
		return query;
	}

	function show(next: View) {
		view = next;
		menuOpen = false;
		replaceState(address(), {});
		window.scrollTo({ top: 0 });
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
	const SECTION_METRIC: Record<string, string> = { music: 'e:Listen', audience: 'visitors', contact: 'e:Enquiry' };
	const sectionKey = $derived(SECTION_METRIC[view] ?? 'visitors');
	const sectionPoints = $derived(period.map((d) => ({ date: d.date, value: valueOf(d, sectionKey) })));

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
				{ label: 'Merch “Buy” clicked', count: eventCount('Merch click'), key: 'e:Merch click' },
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
			icon: VIEWS[2].icon,
			strong: `${fmt(stats.visitors)} visitors`,
			text: v && v.text !== 'new' ? `${v.up ? 'up' : 'down'} ${v.text.replace(/[▲▼] /, '')} ${compareLabel}` : day ? 'on this day' : 'in this period'
		});
		const song = lists.releases[0];
		if (song) {
			const top = pairsOf(current, song.key!)[0];
			out.push({ icon: VIEWS[1].icon, strong: song.label, text: `is the most listened release (${fmt(song.count)} clicks${top ? `, mostly ${top.label}` : ''})` });
		}
		const src = stats.referrers[0];
		if (src) out.push({ icon: ICON.link, strong: src.label, text: `sends the most visitors (${percent(src.count, stats.visitors)})` });
		if (!day && chartPoints.length > 1) {
			const best = chartPoints.reduce((a, b) => (b.value > a.value ? b : a), chartPoints[0]);
			if (best.value) out.push({ icon: ICON.calendar, strong: dayName(best.date), text: `was the busiest day (${fmt(best.value)} ${METRICS[metric].unit})` });
		}
		const enq = eventCount('Enquiry');
		const subject = lists.enquiries[0];
		if (enq) out.push({ icon: VIEWS[3].icon, strong: `${fmt(enq)} ${enq === 1 ? 'enquiry' : 'enquiries'}`, text: subject ? `mostly about ${subject.label}` : 'sent' });
		return out;
	});

	const viewTitle = $derived(VIEWS.find((v) => v.id === view)!.label);
	const sub = $derived(
		day ? `${dayName(day)} only` : month ? monthName(month) : period.length ? `${dayName(period[0].date)} – today` : ''
	);
	const common = $derived({ period, current, previous, compareLabel, rangeLabel, day });
	const words = site.name.split(/\s+/);
</script>

<svelte:head>
	<title>{viewTitle} · Insights — {site.name}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

{#snippet icon(d: string)}
	<svg viewBox="0 0 24 24" aria-hidden="true"><path {d} /></svg>
{/snippet}

<div class="dash" class:menu-open={menuOpen}>
	<a class="skip" href="#main">Skip to content</a>

	<!-- Left menu: sections, then the other admin screens. A drawer on phones. -->
	<aside class="side" aria-label="Insights menu">
		<div class="brand">
			<a href="/" class="mark" aria-label="{site.name}, website"><img src={site.logo} alt="" width="36" height="36" /></a>
			<div>
				<p class="brand-name">{words.slice(0, 2).join(' ')}</p>
				<p class="brand-sub">Insights</p>
			</div>
			<button type="button" class="icon-btn close" aria-label="Close menu" onclick={() => (menuOpen = false)}>
				{@render icon(ICON.close)}
			</button>
		</div>

		<nav aria-label="Sections">
			<p class="nav-label">Statistics</p>
			{#each VIEWS as v (v.id)}
				<button type="button" class="nav-item" aria-current={view === v.id ? 'page' : undefined} onclick={() => show(v.id)}>
					{@render icon(v.icon)}<span>{v.label}</span>
				</button>
			{/each}

			<p class="nav-label">Admin</p>
			<a class="nav-item" href="/admin">{@render icon(ICON.edit)}<span>Content manager</span></a>
			<a class="nav-item" href="/admin/team">{@render icon(ICON.team)}<span>Team</span></a>
			<a class="nav-item" href="/" target="_blank" rel="noopener noreferrer">{@render icon(ICON.web)}<span>View website</span></a>
		</nav>

		<div class="side-foot">
			<div class="me">
				<span class="avatar" aria-hidden="true">{data.me.name.charAt(0).toUpperCase()}</span>
				<span class="me-name">{data.me.name}</span>
				<ThemeToggle />
			</div>
			{#if !(data.ready && data.demo)}
				<a class="nav-item" href="/admin/logout">{@render icon(ICON.out)}<span>Sign out</span></a>
			{/if}
		</div>
	</aside>
	<button type="button" class="scrim" aria-label="Close menu" tabindex="-1" onclick={() => (menuOpen = false)}></button>

	<div class="content">
		<header class="top">
			<button type="button" class="icon-btn burger" aria-label="Open menu" onclick={() => (menuOpen = true)}>
				{@render icon(ICON.menu)}
			</button>
			<div class="title">
				<h1>{viewTitle}</h1>
				{#if data.ready}
					<p>
						{#if loading}Loading…{:else}{sub}{/if}
						{#if day}<button type="button" class="clear" onclick={() => (day = null)}>Show {month ? monthName(month) : `all ${range} days`} ×</button>{/if}
					</p>
				{/if}
			</div>
			{#if data.ready}
				<div class="controls">
					<div class="segmented" role="group" aria-label="Period">
						{#each RANGES as d (d)}
							<button type="button" aria-pressed={!month && !day && range === d} onclick={() => pickRange(d)}>{d}d</button>
						{/each}
					</div>
					{#if data.months.length}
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
				</div>
			{/if}
		</header>

		<main id="main" tabindex="-1" class:loading>
			{#if data.ready && data.demo}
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
					{@const before = previous.reduce((n, d) => n + valueOf(d, sectionKey), 0)}
					{@const c = change(day ? (sectionPoints.find((p) => p.date === day)?.value ?? 0) : total, before)}
					<section class="panel" aria-label="{METRICS[sectionKey].label} per day">
						<header class="panel-head">
							<div>
								<h2>{METRICS[sectionKey].label} per day</h2>
								<p class="muted">Click a day to see just that day</p>
							</div>
							<div class="panel-total">
								<span>{fmt(day ? (sectionPoints.find((p) => p.date === day)?.value ?? 0) : total)}</span>
								{#if c}<small class:down={!c.up}>{c.text}</small>{/if}
							</div>
						</header>
						<DailyChart points={sectionPoints} unit={METRICS[sectionKey].unit} bind:day />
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
					<div class="grid-2">
						<RankList title="Enquiries by subject" hint="Contact form messages sent" rows={lists.enquiries} empty="Shows when someone sends the contact form." limit={10} {...common} />
						<RankList title="Other actions" hint="Calls and shop" rows={lists.actions} empty="Phone number taps, merch clicks and shop sign-ups." {...common} />
						<RankList title="Social links" hint="Clicks in the footer" rows={lists.socials} empty="Shows when someone opens a social link in the footer." {...common} />
						<RankList title="Merch" hint="Clicks on “Buy”" rows={lists.merch} empty="Shows when someone clicks “Buy” on an item." limit={10} {...common} />
					</div>
				{/if}

				<p class="foot muted">
					▲ ▼ show the change {compareLabel}. Counted by the website itself and kept for good: only totals, no names, e-mail
					or IP addresses. Ad blockers don’t affect these numbers.
					{#if data.umami}<a href={data.umami} target="_blank" rel="noopener noreferrer">Compare with Umami</a>.{/if}
				</p>
			{/if}
		</main>
	</div>
</div>

<style>
	/* Dashboard surfaces: a soft canvas with white panels (dark: panels a step lighter). */
	.dash {
		--canvas: #f6f6f7;
		--panel: #ffffff;
		--side: #ffffff;
		--side-w: 248px;
		display: grid;
		grid-template-columns: var(--side-w) minmax(0, 1fr);
		min-height: 100vh;
		min-height: 100dvh;
		/* The menu's column is white all the way down, however long the page. */
		background: linear-gradient(to right, var(--side) var(--side-w), var(--line) var(--side-w) calc(var(--side-w) + 1px), var(--canvas) 0);
		color: var(--ink);
	}

	:global(:root[data-theme='dark']) .dash {
		--canvas: #121212;
		--panel: #1b1b1c;
		--side: #161617;
	}

	.skip {
		position: absolute;
		left: 16px;
		top: -60px;
		z-index: 100;
		padding: 8px 16px;
		border-radius: var(--radius);
		background: var(--red);
		color: var(--on-accent);
	}

	.skip:focus {
		top: 16px;
	}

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

	/* ---- Left menu ---- */
	.side {
		position: sticky;
		top: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
		height: 100vh;
		height: 100dvh;
		padding: 20px 14px;
		overflow-y: auto;
	}

	.brand {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 0 8px 16px;
	}

	.mark img {
		display: block;
		border-radius: 50%;
	}

	.brand p {
		margin: 0;
	}

	.brand-name {
		font: 600 15px/20px var(--font-heading);
	}

	.brand-sub {
		color: var(--red-text);
		font: 600 12px/16px var(--font-heading);
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	nav {
		display: grid;
		gap: 2px;
	}

	.nav-label {
		margin: 16px 12px 6px;
		color: var(--muted);
		font: 600 11px/16px var(--font-heading);
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.nav-item {
		display: flex;
		align-items: center;
		gap: 12px;
		width: 100%;
		padding: 9px 12px;
		border: 0;
		border-radius: 8px;
		background: none;
		color: var(--ink);
		font: 500 15px/22px var(--font-heading);
		text-align: left;
		cursor: pointer;
	}

	.nav-item svg {
		color: var(--muted);
	}

	.nav-item:hover {
		background: var(--canvas);
	}

	.nav-item[aria-current='page'] {
		background: var(--blush-strong);
		color: var(--red-text);
	}

	.nav-item[aria-current='page'] svg {
		color: var(--red-text);
	}

	.nav-item:focus-visible,
	.icon-btn:focus-visible,
	.kpi:focus-visible,
	.segmented button:focus-visible {
		outline: 2px solid var(--red);
		outline-offset: 2px;
	}

	.side-foot {
		display: grid;
		gap: 4px;
		margin-top: auto;
		padding-top: 12px;
		border-top: 1px solid var(--line);
	}

	.me {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 6px 4px 6px 12px;
	}

	.avatar {
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		flex: none;
		border-radius: 50%;
		background: var(--red);
		color: var(--on-accent);
		font: 600 14px var(--font-heading);
	}

	.me-name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		font: 500 14px var(--font-heading);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.icon-btn {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		padding: 0;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--panel);
		color: var(--ink);
		cursor: pointer;
	}

	.close,
	.burger,
	.scrim {
		display: none;
	}

	/* ---- Top bar ---- */
	.content {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.top {
		position: sticky;
		top: 0;
		z-index: 10;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px 20px;
		padding: 18px 32px;
		border-bottom: 1px solid var(--line);
		background: var(--canvas);
	}

	.title {
		flex: 1;
		min-width: 0;
	}

	h1 {
		margin: 0;
		font: 600 24px/32px var(--font-heading);
		letter-spacing: 0.01em;
	}

	.title p {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 12px;
		margin: 0;
		color: var(--muted);
		font-size: 14px;
		line-height: 20px;
	}

	.clear {
		padding: 0;
		border: 0;
		background: none;
		color: var(--red-text);
		font: 500 14px var(--font-heading);
		cursor: pointer;
	}

	.controls {
		display: flex;
		align-items: center;
		gap: 10px;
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

	/* ---- Content ---- */
	main {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: 20px;
		width: 100%;
		max-width: 1400px;
		padding: 24px 32px 40px;
		transition: opacity 0.15s ease;
	}

	main:focus {
		outline: none;
	}

	main.loading {
		opacity: 0.5;
		pointer-events: none;
	}

	.notice {
		margin: 0;
		padding: 10px 14px;
		border-radius: 10px;
		background: var(--blush-strong);
		font-size: 14px;
	}

	.panel {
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

	.panel-head {
		display: flex;
		justify-content: space-between;
		gap: 12px;
	}

	.panel h2 {
		margin: 0;
		font: 600 16px/24px var(--font-heading);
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
		color: var(--ink);
		font-size: 13px;
		font-weight: 600;
	}

	.panel-total small.down {
		color: var(--muted);
		font-weight: 500;
	}

	.muted {
		margin: 0;
		color: var(--muted);
		font-size: 13px;
		line-height: 18px;
	}

	.message {
		max-width: 720px;
		padding: 28px;
	}

	.message h2 {
		font-size: 20px;
	}

	.message p {
		margin: 0;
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
	@media (max-width: 1280px) {
		.kpis {
			grid-template-columns: repeat(3, minmax(0, 1fr));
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

	/* Tablets and phones: the menu becomes a drawer opened from the top bar. */
	@media (max-width: 900px) {
		.dash {
			grid-template-columns: minmax(0, 1fr);
		}

		.dash {
			background: var(--canvas);
		}

		.side {
			position: fixed;
			inset: 0 auto 0 0;
			z-index: 40;
			background: var(--side);
			width: min(300px, 85vw);
			translate: -100% 0;
			transition: translate 0.2s ease;
		}

		.menu-open .side {
			translate: 0 0;
			box-shadow: 0 0 40px rgb(0 0 0 / 0.25);
		}

		.scrim {
			position: fixed;
			inset: 0;
			z-index: 30;
			display: block;
			border: 0;
			background: rgb(0 0 0 / 0.35);
			opacity: 0;
			pointer-events: none;
			transition: opacity 0.2s ease;
		}

		.menu-open .scrim {
			opacity: 1;
			pointer-events: auto;
		}

		.close,
		.burger {
			display: grid;
		}

		.close {
			margin-left: auto;
		}

		.top {
			padding: 12px 16px;
		}

		main {
			padding: 16px 16px 32px;
		}
	}

	@media (max-width: 640px) {
		.top {
			gap: 10px 12px;
		}

		h1 {
			font-size: 20px;
			line-height: 28px;
		}

		.controls {
			width: 100%;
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
		main,
		.side,
		.scrim,
		.kpi {
			transition: none;
		}
	}
</style>
