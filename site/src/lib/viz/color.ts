/** Diverging fill for signed values: blue (negative) – neutral – orange (positive), via CSS tokens. */
export function divFill(v: number, absmax: number): string {
	const t = Math.max(-1, Math.min(1, v / (absmax || 1)));
	const pct = Math.round(Math.pow(Math.abs(t), 0.7) * 100);
	return `color-mix(in srgb, ${t < 0 ? 'var(--div-neg)' : 'var(--div-pos)'} ${pct}%, var(--div-mid))`;
}

export function absmaxOf(rows: number[][] | number[]): number {
	const flat = (rows as (number | number[])[]).flat() as number[];
	return Math.max(1e-9, ...flat.map(Math.abs));
}

/** Robust color range: the q-quantile of |values|, so a few outlier dimensions do not wash out the rest. */
export function robustMax(rows: number[][] | number[], q = 0.98): number {
	const flat = ((rows as (number | number[])[]).flat() as number[]).map(Math.abs).sort((a, b) => a - b);
	if (!flat.length) return 1;
	return Math.max(1e-9, flat[Math.min(flat.length - 1, Math.floor(q * (flat.length - 1)))]);
}

export function showToken(t: string): string {
	return t.startsWith(' ') ? '·' + t.slice(1) : t.replace(/\n/g, '⏎');
}
