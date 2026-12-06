<!--
  Diverging heatmap for real vectors (embeddings, Q/K/V): blue = negative, neutral = 0, orange = positive.
  Color is not the only cue: hovering a cell shows its value, and the table view in the parent lists numbers.
-->
<script lang="ts">
	import { robustMax } from './color';
	interface Props {
		rows: number[][];
		labels?: string[];
		absmax?: number;
		cell?: number;
		cellH?: number;
		anchor?: string;
		/** Rows to emphasize (others dimmed). */
		focusRows?: number[];
		/** Number of rows visible (progressive reveal). */
		visible?: number;
		ariaLabel: string;
		labelWidth?: number;
	}
	let {
		rows,
		labels = [],
		absmax,
		cell = 7,
		cellH = 16,
		anchor,
		focusRows,
		visible,
		ariaLabel,
		labelWidth = 96
	}: Props = $props();
	const amax = $derived(absmax ?? robustMax(rows));
	const cols = $derived(rows[0]?.length ?? 0);
	const n = $derived(visible ?? rows.length);
	let tip = $state<{ r: number; c: number; v: number } | null>(null);

	function fill(v: number): string {
		const t = Math.max(-1, Math.min(1, v / amax));
		const pct = Math.round(Math.pow(Math.abs(t), 0.7) * 100);
		return `color-mix(in srgb, ${t < 0 ? 'var(--div-neg)' : 'var(--div-pos)'} ${pct}%, var(--div-mid))`;
	}
	function show(t: string): string {
		return t.startsWith(' ') ? '·' + t.slice(1) : t.replace(/\n/g, '⏎');
	}
</script>

<div class="hm" data-anchor={anchor}>
	<svg
		viewBox="0 0 {labelWidth + cols * cell + 2} {rows.length * cellH + 2}"
		width="100%"
		role="img"
		aria-label={ariaLabel}
	>
		{#each rows as row, r (r)}
			<g
				class="row"
				class:dim={(focusRows && !focusRows.includes(r)) || r >= n}
				transform="translate(0 {r * cellH})"
			>
				{#if labels[r] !== undefined}<text x={labelWidth - 6} y={cellH * 0.7} text-anchor="end">
						{show(labels[r])}
					</text>{/if}
				{#each row as v, c (c)}
					<rect
						x={labelWidth + c * cell}
						y="1"
						width={cell - 0.6}
						height={cellH - 2}
						style="fill:{fill(v)}"
						role="presentation"
						onmouseenter={() => (tip = { r, c, v })}
						onmouseleave={() => (tip = null)}
					/>
				{/each}
			</g>
		{/each}
	</svg>
	<p class="tip">
		{#if tip}{labels[tip.r] !== undefined ? `“${show(labels[tip.r])}”, ` : ''}dimension {tip.c}:
			<strong>{tip.v.toFixed(4)}</strong>{:else}<span class="scale">
				<span class="neg">negative</span><span class="bar"></span><span class="pos">positive</span>
			</span>{/if}
	</p>
</div>

<style>
	.hm {
		display: grid;
		gap: 0.3rem;
		min-width: 0;
	}
	svg {
		display: block;
		max-width: 900px;
	}
	text {
		font-family: var(--font-mono);
		font-size: 12px;
		fill: var(--text-muted);
	}
	.row {
		transition: opacity var(--dur) var(--ease);
	}
	.row.dim {
		opacity: 0.18;
	}
	.tip {
		margin: 0;
		min-height: 1.4em;
		font-size: var(--fs-xs);
		color: var(--text-muted);
	}
	.scale {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
	}
	.scale .bar {
		width: 90px;
		height: 8px;
		border-radius: 4px;
		background: linear-gradient(90deg, var(--div-neg), var(--div-mid), var(--div-pos));
	}
</style>
