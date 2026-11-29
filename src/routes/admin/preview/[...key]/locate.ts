// Follow-along scrolling for the CMS live preview: work out which field the editor just changed
// (by comparing two drafts) and find where that field shows on the page, so the preview can
// scroll it into view. Sveltia doesn't tell the preview which field is being edited, so this
// matches by content: a picture by its address, text by a short snippet of what was typed.

type Raw = Record<string, unknown>;
/** The changed value, the names leading to it, and the object holding each of those names. */
type Change = { path: string[]; holders: Raw[]; value: unknown; old: unknown };

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The first field that differs between two drafts (searching nested sections and lists). */
export function changedField(prev: unknown, next: unknown, path: string[] = [], holders: Raw[] = []): Change | null {
	if (isObject(next) || Array.isArray(next)) {
		const before = (prev ?? {}) as Raw;
		const after = next as Raw;
		for (const k of Object.keys(after)) {
			const found = changedField(before[k], after[k], [...path, k], [...holders, after]);
			if (found) return found;
		}
		return null;
	}
	return prev === next ? null : { path, holders, value: next, old: prev };
}

const clean = (s: string) =>
	s
		.replace(/[*_`#>[\]()!]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.toLowerCase();

/** A short, distinctive piece of the edited text: the first line that changed. */
function snippet(value: string, old: unknown): string {
	const lines = value.split(/\r?\n/);
	const oldLines = typeof old === 'string' ? old.split(/\r?\n/) : [];
	const line = lines.find((l, i) => l !== oldLines[i] && clean(l)) ?? lines.find((l) => clean(l)) ?? '';
	return clean(line).slice(0, 40);
}

const visible = (el: Element) => el.getClientRects().length > 0;

/** The smallest visible element whose text contains `text`. */
function findText(root: ParentNode, text: string): Element | null {
	let best: Element | null = null;
	for (const el of root.querySelectorAll('*:not(script):not(style)')) {
		if (!visible(el) || !clean(el.textContent ?? '').includes(text)) continue;
		if (!best || best.contains(el)) best = el; // a deeper match is more precise
	}
	return best;
}

const IMAGE = /\.(avif|gif|jpe?g|png|svg|webp)$|^blob:/i;

/** Where the changed field shows on the page, if it can be found. */
export function locate({ path, holders, value, old }: Change, root: ParentNode = document): Element | null {
	// Photo framing changed (e.g. photoFraming.zoom): find the photo it frames — "photo" next to
	// "photoFraming", or "backgroundImage" next to "backgroundFraming".
	const framing = path.findLastIndex((name) => name.endsWith('Framing'));
	if (framing >= 0) {
		const name = path[framing].replace(/Framing$/, '');
		const holder = holders[framing];
		return findImage(root, holder[name] ?? holder[`${name}Image`]);
	}

	if (typeof value !== 'string' || !value.trim()) return null;
	if (IMAGE.test(value.trim())) return findImage(root, value);

	// Prefer the page itself over the header and footer (e.g. "Shop" is also a menu link).
	const text = snippet(value, old);
	if (text.length < 2) return null;
	const main = root.querySelector('main');
	return (main && findText(main, text)) ?? findText(root, text);
}

function findImage(root: ParentNode, src: unknown): Element | null {
	if (typeof src !== 'string' || !src) return null;
	for (const img of root.querySelectorAll('img')) {
		if (img.getAttribute('src') === src && visible(img)) return img;
	}
	return null;
}

/** Scrolls the element into the middle of the preview, unless it is already in view. */
export function reveal(el: Element) {
	const r = el.getBoundingClientRect();
	if (r.top >= 0 && r.bottom <= innerHeight) return;
	const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
	el.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'auto' });
}
