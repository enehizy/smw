// Word-by-word comparison of two short texts, for showing an edit like tracked changes:
// the words kept, added and removed, in reading order. Longest common subsequence over words
// (texts here are a sentence or an excerpt of a few hundred characters, so this stays small).

export type Piece = { text: string; type: 'same' | 'add' | 'del' };

const words = (text: string) => text.split(/(\s+)/).filter(Boolean);

export function diffWords(before: string, after: string): Piece[] {
	const a = words(before);
	const b = words(after);
	// lcs[i][j] = length of the longest common subsequence of a[i:] and b[j:].
	const lcs = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
	for (let i = a.length - 1; i >= 0; i--) {
		for (let j = b.length - 1; j >= 0; j--) {
			lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
		}
	}
	const out: Piece[] = [];
	const push = (text: string, type: Piece['type']) => {
		const last = out.at(-1);
		if (last?.type === type) last.text += text;
		else out.push({ text, type });
	};
	let i = 0;
	let j = 0;
	while (i < a.length && j < b.length) {
		if (a[i] === b[j]) push(a[i++], (j++, 'same'));
		else if (lcs[i + 1][j] >= lcs[i][j + 1]) push(a[i++], 'del');
		else push(b[j++], 'add');
	}
	while (i < a.length) push(a[i++], 'del');
	while (j < b.length) push(b[j++], 'add');
	return tidy(out);
}

/**
 * Changes separated only by spaces read better as one removed part then one added part:
 * "the same year" → "that year and toured" instead of word-by-word swaps.
 */
function tidy(pieces: Piece[]): Piece[] {
	const out: Piece[] = [];
	let del = '';
	let add = '';
	let gap = '';
	const flush = () => {
		if (del) out.push({ text: del, type: 'del' });
		if (add) out.push({ text: add, type: 'add' });
		if (gap) out.push({ text: gap, type: 'same' });
		del = add = gap = '';
	};
	for (const p of pieces) {
		if (p.type === 'same' && !/^\s+$/.test(p.text)) {
			flush();
			out.push(p);
		} else if (p.type === 'same') {
			// Whitespace: part of the change if more changes follow, else plain text.
			if (del || add) gap += p.text;
			else out.push(p);
		} else {
			if (gap) {
				if (del) del += gap;
				if (add) add += gap;
				gap = '';
			}
			if (p.type === 'del') del += p.text;
			else add += p.text;
		}
	}
	flush();
	return out;
}
