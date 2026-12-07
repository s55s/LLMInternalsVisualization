/** Tiny inline-markdown parser for notes (§9.1): **bold**, *italic*, `code`, [[term]] / [[term|label]], $math$. */

export type Inline =
	| { t: 'text'; v: string }
	| { t: 'b'; v: string }
	| { t: 'i'; v: string }
	| { t: 'code'; v: string }
	| { t: 'term'; id: string; v: string }
	| { t: 'math'; v: string };

const RE = /\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`|\[\[([^\]|]+)(?:\|([^\]]+))?\]\]|\$([^$]+)\$/g;

export function parseInline(src: string): Inline[] {
	const out: Inline[] = [];
	let last = 0;
	for (const m of src.matchAll(RE)) {
		const i = m.index ?? 0;
		if (i > last) out.push({ t: 'text', v: src.slice(last, i) });
		if (m[1] !== undefined) out.push({ t: 'b', v: m[1] });
		else if (m[2] !== undefined) out.push({ t: 'i', v: m[2] });
		else if (m[3] !== undefined) out.push({ t: 'code', v: m[3] });
		else if (m[4] !== undefined) {
			const id = m[4].trim();
			out.push({ t: 'term', id, v: (m[5] ?? m[4]).trim() });
		} else if (m[6] !== undefined) out.push({ t: 'math', v: m[6].trim() });
		last = i + m[0].length;
	}
	if (last < src.length) out.push({ t: 'text', v: src.slice(last) });
	return out;
}

/** Plain-text rendering (aria labels, tests). Bold and italic text may hold other markup, e.g. a term. */
export function toPlain(src: string): string {
	return parseInline(src)
		.map((n) => (n.t === 'b' || n.t === 'i' ? toPlain(n.v) : n.v))
		.join('');
}
