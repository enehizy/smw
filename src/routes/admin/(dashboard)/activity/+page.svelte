<script lang="ts">
	import { page } from '$app/state';
	import { adminPath, siteOrigin } from '#lib/admin-host.ts';
	import { site } from '#lib/content.ts';
	import { diffWords } from '#lib/word-diff.ts';
	import TopBar from '../TopBar.svelte';
	import { ago, dayKey, dayLabel, full, lastDays, mergeRepeats, plural, ranked, time, tint, whereShown, type Line } from './timeline.ts';
	import type { PageProps } from './$types';

	// Activity: every save in the content manager. At the top, the week at a glance and who has
	// been editing (pick a person). Below, a
	// timeline: one line per item, repeat saves merged, each opening to show the edit highlighted
	// field by field, where it shows on the website and links to it.
	let { data }: PageProps = $props();

	const PAGE = 60;
	const EDITOR_DAYS = 14;

	let person = $state('');
	let area = $state('');
	let query = $state('');
	let limit = $state(PAGE);
	let open = $state<Set<number>>(new Set());

	function toggle(id: number) {
		const next = new Set(open);
		if (!next.delete(id)) next.add(id);
		open = next;
	}

	const lines = $derived(mergeRepeats(data.entries));
	const last = $derived(lines[0]);

	// Filters. The people list follows the others, not itself.
	const matches = (e: Line, skip: 'person' | null = null) => {
		if (skip !== 'person' && person && e.memberId !== person) return false;
		if (area && e.area !== area) return false;
		const q = query.trim().toLowerCase();
		if (q && ![e.item, e.area, e.name, ...e.changes.map((c) => c.field)].some((t) => t.toLowerCase().includes(q))) return false;
		return true;
	};
	const filtered = $derived(lines.filter((e) => matches(e)));
	const shown = $derived(filtered.slice(0, limit));
	const filtering = $derived(!!(person || area || query.trim()));

	function clearFilters() {
		person = area = query = '';
		limit = PAGE;
	}

	// The week at a glance (everyone, unfiltered).
	const week = $derived(lines.filter((e) => Date.now() - Date.parse(e.at) < 7 * 86400_000));
	const weekBars = $derived(lastDays(7).map((d) => week.filter((e) => dayKey(e.at) === d).length));
	const weekTop = $derived(Math.max(1, ...weekBars));
	const weekItems = $derived(new Set(week.map((e) => `${e.area}/${e.item}`)).size);
	const weekAreas = $derived(ranked(week.map((e) => e.area)));
	const weekNew = $derived(week.filter((e) => e.action === 'added').length);

	// Who has been editing over the last two weeks.
	const recent = $derived(lines.filter((e) => Date.now() - Date.parse(e.at) < EDITOR_DAYS * 86400_000));
	const editors = $derived.by(() => {
		const names = new Map(lines.map((e) => [e.memberId, e.name]));
		const counts = ranked(recent.filter((e) => matches(e, 'person')).map((e) => e.memberId));
		const peak = Math.max(1, ...counts.map(([, n]) => n));
		return counts.map(([id, n]) => ({ id, name: names.get(id) ?? id, n, share: n / peak }));
	});
	const areas = $derived(ranked(lines.map((e) => e.area)));

	const days = $derived.by(() => {
		const groups: { key: string; label: string; lines: Line[] }[] = [];
		for (const e of shown) {
			const key = dayKey(e.at);
			if (groups.at(-1)?.key !== key) groups.push({ key, label: dayLabel(key), lines: [] });
			groups.at(-1)!.lines.push(e);
		}
		return groups;
	});
	const perDay = $derived(new Map(ranked(filtered.map((e) => dayKey(e.at)))));

	const VERB = { added: 'added', edited: 'updated', deleted: 'deleted' } as const;
	const TAG = { added: 'New', deleted: 'Deleted' } as const;
	const IMAGE = /^\/images\/.+\.(jpe?g|png|webp|gif|avif|svg)$/i;

	/** Other items saved in the same go. */
	const together = (e: Line) => lines.filter((x) => x.id !== e.id && x.commits.some((c) => e.commits.includes(c)));

	function detail(e: Line) {
		const bits = [e.area];
		if (e.changes.length) bits.push(plural(e.changes.length, 'field'));
		if (e.pictures.length) bits.push(plural(e.pictures.length, 'picture'));
		if (e.saves > 1) bits.push(`${e.saves} saves`);
		return bits.join(' · ');
	}
</script>

<svelte:head>
	<title>Activity · Dashboard — {site.name}</title>
</svelte:head>

{#snippet sub()}Every save in the content manager: who changed what, when, and where it shows.{/snippet}

{#snippet glyph(d: string)}
	<svg viewBox="0 0 24 24" aria-hidden="true"><path {d} /></svg>
{/snippet}

<TopBar title="Activity" {sub} />

<main id="main" tabindex="-1">
	{#if data.demo}
		<p class="notice">Demo: made-up activity for trying this dashboard on your computer.</p>
	{/if}

	{#if !lines.length}
		<section class="panel empty-state">
			<h2>Nothing yet</h2>
			<p class="muted">Every time someone saves in the content manager, it shows up here: who, what, when and exactly what changed.</p>
			<a class="button primary" href={adminPath('/admin/cms', page.url.hostname)} data-sveltekit-reload>Open the content manager</a>
		</section>
	{:else}
		<ul class="tiles" aria-label="This week">
			<li class="panel tile">
				<span class="tile-label">Last edit</span>
				<span class="who-line">
					<span class="avatar" style={tint(last.memberId)} aria-hidden="true">{last.name.charAt(0).toUpperCase()}</span>
					<span class="tile-main">{last.name}</span>
				</span>
				<span class="tile-sub">{VERB[last.action]} {last.item}, {ago(last.at)}</span>
			</li>
			<li class="panel tile">
				<span class="tile-label">Changes this week</span>
				<span class="tile-row">
					<span class="tile-value">{week.length}</span>
					<svg class="bars" viewBox="0 0 64 28" aria-hidden="true">
						{#each weekBars as v, i (i)}
							{@const h = Math.max(2, (v / weekTop) * 26)}
							<rect x={i * 9.5} y={28 - h} width="6.5" height={h} rx="1.5" />
						{/each}
					</svg>
				</span>
				<span class="tile-sub">{weekNew ? `${plural(weekNew, 'new item')} added` : 'Last 7 days, today on the right'}</span>
			</li>
			<li class="panel tile">
				<span class="tile-label">Items touched</span>
				<span class="tile-value">{weekItems}</span>
				<span class="tile-sub">different pages, artists, releases…</span>
			</li>
			<li class="panel tile">
				<span class="tile-label">Most edited</span>
				<span class="tile-main">{weekAreas[0]?.[0] ?? '—'}</span>
				<span class="tile-sub">{weekAreas[0] ? `${plural(weekAreas[0][1], 'change')}${weekAreas[1] ? ` · then ${weekAreas[1][0]}` : ''}` : 'Nothing this week'}</span>
			</li>
		</ul>

		<section class="panel" aria-labelledby="editors">
			<header class="panel-head">
				<div>
					<h2 id="editors">Who’s been editing</h2>
					<p class="muted">Last {EDITOR_DAYS} days · click someone to see only their changes</p>
				</div>
			</header>
			{#if editors.length}
				<ul class="editors">
					{#each editors as p (p.id)}
						<li>
							<button type="button" class="editor" aria-pressed={person === p.id} onclick={() => ((person = person === p.id ? '' : p.id), (limit = PAGE))}>
								<span class="avatar" style={tint(p.id)} aria-hidden="true">{p.name.charAt(0).toUpperCase()}</span>
								<span class="editor-name">{p.name}</span>
								<span class="editor-count">{plural(p.n, 'change')}</span>
								<span class="meter" aria-hidden="true"><span style="width: {p.share * 100}%"></span></span>
							</button>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="muted">No changes in the last {EDITOR_DAYS} days.</p>
			{/if}
		</section>

		<section class="panel" aria-labelledby="timeline-heading">
			<header class="timeline-head">
				<h2 id="timeline-heading">Timeline</h2>
				<label class="search">
					<span class="visually-hidden">Search activity</span>
					{@render glyph('M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm9 2-4-4')}
					<input type="search" placeholder="Search an item, field or person" bind:value={query} oninput={() => (limit = PAGE)} />
				</label>
			</header>

			<div class="areas" role="group" aria-label="Area">
				<button type="button" class="chip" aria-pressed={area === ''} onclick={() => ((area = ''), (limit = PAGE))}>All areas</button>
				{#each areas as [name, n] (name)}
					<button type="button" class="chip" aria-pressed={area === name} onclick={() => ((area = area === name ? '' : name), (limit = PAGE))}>{name} <span class="count">{n}</span></button>
				{/each}
			</div>

			{#if filtering}
				<p class="filtering" role="status">
					Showing {plural(filtered.length, 'change')}
					{#if person}by <b>{editors.find((p) => p.id === person)?.name ?? lines.find((e) => e.memberId === person)?.name}</b>{/if}
					{#if area}in <b>{area}</b>{/if}
					{#if query.trim()}matching “{query.trim()}”{/if}
					· <button type="button" class="link" onclick={clearFilters}>Show everything</button>
				</p>
			{/if}

			{#if !shown.length}
				<p class="muted">Nothing matches. <button type="button" class="link" onclick={clearFilters}>Show everything</button></p>
			{/if}

			{#each days as d (d.key)}
				<h3 class="day">{d.label} <span class="muted-inline">· {plural(perDay.get(d.key) ?? d.lines.length, 'change')}</span></h3>
				<ol class="rail">
					{#each d.lines as e (e.id)}
						<li class="line">
							<span class="mark" style={tint(e.memberId)} aria-hidden="true">{e.name.charAt(0).toUpperCase()}</span>
							<button type="button" class="head" aria-expanded={open.has(e.id)} aria-controls="activity-{e.id}" onclick={() => toggle(e.id)}>
								<time datetime={e.at} title={full(e.at)}>{time(e.at)}</time>
								<span class="text">
									<b class="who">{e.name}</b>
									{VERB[e.action]}
									<b>{e.item}</b>
									{#if e.action !== 'edited'}<span class="tag {e.action}">{TAG[e.action]}</span>{/if}
									<span class="muted-inline">· {detail(e)}</span>
								</span>
								<span class="chevron">{@render glyph('m6 9 6 6 6-6')}</span>
							</button>
							{#if open.has(e.id)}
								<div class="details" id="activity-{e.id}">
									<div class="fields">
										{#each e.changes as c, n (n)}
											<div class="field">
												<p class="label">{c.field}</p>
												{#if c.kind === 'reordered'}
													<p>Same entries, new order</p>
												{:else if c.listAdded || c.listRemoved}
													<p class="chips">
														{#each c.listRemoved ?? [] as x, k (k)}<del>{x}</del>{/each}
														{#each c.listAdded ?? [] as x, k (k)}<ins>{x}</ins>{/each}
														{#if c.before && c.after}<span class="note">{c.before} → {c.after}</span>{/if}
													</p>
												{:else if (c.before && IMAGE.test(c.before)) || (c.after && IMAGE.test(c.after))}
													<p class="swap">
														{#if c.before}<img class="was" src={encodeURI(c.before)} alt="Before: {c.before.split('/').pop()}" loading="lazy" width="56" height="56" />{:else}<span class="none">None</span>{/if}
														<span aria-hidden="true">→</span>
														{#if c.after}<img src={encodeURI(c.after)} alt="After: {c.after.split('/').pop()}" loading="lazy" width="56" height="56" />{:else}<span class="none">Removed</span>{/if}
													</p>
												{:else if c.before && c.after}
													<p>{#each diffWords(c.before, c.after) as piece, k (k)}{#if piece.type === 'add'}<ins>{piece.text}</ins>{:else if piece.type === 'del'}<del>{piece.text}</del>{:else}{piece.text}{/if}{/each}</p>
												{:else if c.after}
													<p><ins>{c.after}</ins></p>
												{:else if c.before}
													<p><del>{c.before}</del></p>
												{:else}
													<p>{c.kind === 'added' ? 'Filled in' : c.kind === 'removed' ? 'Cleared' : 'Changed'}</p>
												{/if}
											</div>
										{/each}

										{#if !e.changes.length && e.snapshot?.length}
											{#each e.snapshot as f, n (n)}
												<div class="field">
													<p class="label">{f.field}</p>
													<p>{#if e.action === 'deleted'}<del>{f.value}</del>{:else}<ins>{f.value}</ins>{/if}</p>
												</div>
											{/each}
										{/if}

										{#if e.pictures.length}
											<div class="field">
												<p class="label">Pictures</p>
												<p class="swap">
													{#each e.pictures as p, n (n)}
														{#if p.change === 'added'}
															<img src="/images/uploads/{encodeURIComponent(p.file)}" alt="Added: {p.file}" loading="lazy" width="56" height="56" />
														{:else}
															<del>{p.file}</del>
														{/if}
													{/each}
												</p>
											</div>
										{/if}

										{#if !e.changes.length && !e.snapshot?.length && !e.pictures.length}
											<p class="none">No field details were recorded for this save.</p>
										{:else}
											<p class="key"><ins>Green</ins> was added, <del>red</del> was removed.</p>
										{/if}
									</div>

									<aside class="side">
										<div><p class="label">When</p><p>{full(e.at)}</p></div>
										<div><p class="label">Who</p><p>{e.name}</p></div>
										{#if whereShown(e)}
											<div><p class="label">{e.action === 'deleted' ? 'Showed on' : 'Shows on'}</p><p>{whereShown(e)}</p></div>
										{/if}
										{#if together(e).length}
											<div><p class="label">Saved with</p><p>{together(e).map((x) => x.item).join(', ')}</p></div>
										{/if}
										{#if e.cms}<a class="button primary" href={adminPath(e.cms, page.url.hostname)} data-sveltekit-reload>Open in CMS</a>{/if}
										{#if e.site}<a class="button" href={siteOrigin(page.url) + e.site} target="_blank" rel="noopener noreferrer">View on site ↗</a>{/if}
									</aside>
								</div>
							{/if}
						</li>
					{/each}
				</ol>
			{/each}
			{#if filtered.length > limit}
				<button type="button" class="more" onclick={() => (limit += PAGE)}>Show older activity</button>
			{/if}
		</section>
	{/if}
</main>

<style>
	/* Top: the week at a glance and who has been editing. */
	.tile-row {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 12px;
	}

	.bars {
		width: 64px;
		height: 28px;
		flex: none;
	}

	.bars rect {
		fill: var(--red);
		opacity: 0.35;
	}

	.bars rect:last-child {
		opacity: 1;
	}

	.who-line {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}

	.avatar {
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		flex: none;
		border-radius: 50%;
		font: 600 13px var(--font-heading);
	}

	.editors {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
		gap: 4px 16px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.editor {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: 4px 10px;
		width: 100%;
		padding: 8px 10px;
		border: 1px solid transparent;
		border-radius: 10px;
		background: none;
		color: var(--ink);
		font: inherit;
		font-size: 14px;
		text-align: left;
		cursor: pointer;
	}

	.editor:hover {
		background: var(--canvas);
	}

	.editor[aria-pressed='true'] {
		border-color: var(--red);
		background: var(--canvas);
	}

	.editor-name {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.editor-count {
		color: var(--muted);
		font-size: 13px;
		font-variant-numeric: tabular-nums;
	}

	.meter {
		grid-column: 2 / -1;
		height: 4px;
		border-radius: 2px;
		background: var(--line);
		overflow: hidden;
	}

	.meter span {
		display: block;
		height: 100%;
		border-radius: 2px;
		background: var(--red);
	}

	/* Timeline header: search and area filter. */
	.timeline-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px 16px;
	}

	.search {
		display: flex;
		align-items: center;
		gap: 8px;
		flex: 0 1 320px;
		height: 40px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--panel);
		color: var(--muted);
	}

	.search:focus-within {
		border-color: var(--red);
	}

	.search input {
		flex: 1;
		min-width: 0;
		border: 0;
		outline: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: 14px;
	}

	.areas {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.count {
		color: var(--muted);
		font-weight: 500;
	}

	.chip[aria-pressed='true'] .count {
		color: inherit;
		opacity: 0.75;
	}

	.filtering {
		margin: 0;
		padding: 8px 12px;
		border-radius: 10px;
		background: var(--canvas);
		font-size: 14px;
	}

	.link {
		padding: 0;
		border: 0;
		background: none;
		color: var(--red-text);
		font: inherit;
		font-weight: 600;
		text-decoration: underline;
		cursor: pointer;
	}

	.day {
		margin: 12px 0 4px;
		font: 600 15px/22px var(--font-heading);
	}

	.empty-state {
		justify-items: start;
		gap: 10px;
		padding: 28px;
	}

	.empty-state .muted {
		max-width: 520px;
		font-size: 15px;
		line-height: 22px;
	}

	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}


	.chip {
		height: 40px;
		padding: 0 14px;
		border: 1px solid var(--line);
		border-radius: 999px;
		background: var(--panel);
		color: var(--ink);
		font: 500 14px var(--font-heading);
		cursor: pointer;
	}

	.chip[aria-pressed='true'] {
		border-color: var(--ink);
		background: var(--ink);
		color: var(--panel);
		font-weight: 600;
	}

	.chip:focus-visible,
	.head:focus-visible,
	.more:focus-visible {
		outline: 2px solid var(--red);
		outline-offset: 2px;
	}

	.tiles {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 16px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.tile {
		gap: 4px;
	}

	.tile-label {
		color: var(--muted);
		font: 500 14px/20px var(--font-heading);
	}

	.tile-value {
		font: 400 34px/1.1 var(--font-display);
		font-variant-numeric: tabular-nums;
	}

	.tile-main {
		font: 600 17px/26px var(--font-heading);
		overflow-wrap: anywhere;
	}

	.tile-sub {
		color: var(--muted);
		font-size: 13px;
		line-height: 18px;
		overflow-wrap: anywhere;
	}

	.tile-sub::first-letter {
		text-transform: uppercase;
	}




	.rail {
		display: grid;
		gap: 4px;
		margin: 0 0 0 14px;
		padding: 0 0 0 28px;
		border-left: 2px solid var(--line);
		list-style: none;
	}

	.line {
		position: relative;
	}

	svg {
		width: 16px;
		height: 16px;
		display: block;
	}

	svg path {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	/* The person's initial on the timeline. */
	.mark {
		position: absolute;
		left: -36px;
		top: 9px;
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border: 1px solid var(--line);
		border-radius: 50%;
		background: var(--canvas);
		color: var(--ink);
		font: 600 13px var(--font-heading);
		box-shadow: 0 0 0 3px var(--panel);
	}

	.tag {
		display: inline-block;
		margin-left: 4px;
		padding: 0 8px;
		border-radius: 999px;
		font-size: 12px;
		font-weight: 600;
		line-height: 20px;
		vertical-align: 1px;
	}

	.tag.added {
		background: rgb(52 199 89 / 0.16);
		color: #17602f;
	}

	.tag.deleted {
		background: var(--blush-strong);
		color: var(--red-text);
	}

	.head {
		display: flex;
		align-items: baseline;
		gap: 12px;
		width: 100%;
		min-height: 44px;
		padding: 8px 10px;
		margin-left: -10px;
		border: 0;
		border-radius: 10px;
		background: none;
		color: var(--ink);
		font: inherit;
		font-size: 15px;
		line-height: 22px;
		text-align: left;
		cursor: pointer;
	}

	.head:hover,
	.head[aria-expanded='true'] {
		background: var(--canvas);
	}

	time {
		flex: none;
		width: 44px;
		color: var(--muted);
		font-size: 13px;
		font-variant-numeric: tabular-nums;
	}

	.text {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.chevron {
		display: grid;
		place-items: center;
		flex: none;
		align-self: center;
		color: var(--muted);
		transition: transform 0.2s ease;
	}

	.head[aria-expanded='true'] .chevron {
		transform: rotate(180deg);
	}

	@media (prefers-reduced-motion: reduce) {
		.chevron {
			transition: none;
		}
	}

	.who {
		font-family: var(--font-heading);
	}

	.muted-inline {
		color: var(--muted);
	}

	/* The opened line: each changed field as a card with the edit highlighted (added words green,
	   removed words red and struck through), and a side panel with when, who, where and links. */
	.details {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 240px;
		align-items: start;
		gap: 16px;
		margin: 6px 0 12px 46px;
		font-size: 14px;
		line-height: 21px;
	}

	.details p {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.fields {
		display: grid;
		gap: 10px;
		min-width: 0;
	}

	.field {
		display: grid;
		gap: 4px;
		padding: 12px 14px;
		border: 1px solid var(--line);
		border-radius: 12px;
	}

	.details .label {
		color: var(--muted);
		font-size: 12px;
		font-weight: 600;
		line-height: 16px;
	}

	ins,
	del {
		padding: 0 2px;
		border-radius: 3px;
		text-decoration: none;
	}

	ins {
		background: #e3f5e8;
		color: #17602f;
	}

	del {
		background: #fde8ea;
		color: var(--red-text);
		text-decoration: line-through;
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}

	.chips ins,
	.chips del {
		padding: 1px 8px;
		border-radius: 999px;
	}

	.swap {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
		color: var(--muted);
	}

	.swap img {
		width: 56px;
		height: 56px;
		border-radius: 8px;
		object-fit: cover;
		background: var(--line);
	}

	.swap img.was {
		opacity: 0.55;
	}

	.note {
		color: var(--muted);
		font-size: 13px;
	}

	.none {
		color: var(--muted);
		font-style: italic;
	}

	.key {
		color: var(--muted);
		font-size: 13px;
	}

	.side {
		display: grid;
		gap: 14px;
		padding: 14px;
		border-radius: 12px;
		background: var(--canvas);
	}

	.button {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 40px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--panel);
		color: var(--ink);
		font: 600 14px var(--font-heading);
		text-decoration: none;
	}

	.button.primary {
		border-color: var(--red);
		background: var(--red);
		color: var(--on-accent);
	}

	.button:focus-visible {
		outline: 2px solid var(--red);
		outline-offset: 2px;
	}

	.more {
		justify-self: center;
		height: 44px;
		margin-top: 12px;
		padding: 0 20px;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: var(--panel);
		color: var(--ink);
		font: 600 14px var(--font-heading);
		cursor: pointer;
	}

	@media (max-width: 1080px) {
		.tiles {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (max-width: 640px) {
		.tiles {
			gap: 10px;
		}

		.details {
			grid-template-columns: minmax(0, 1fr);
			margin-left: 0;
		}
	}
</style>
