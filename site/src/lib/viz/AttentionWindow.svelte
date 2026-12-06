<!--
  Attention deep inside a longer text (§8.1): real weights for a window of tokens in the middle of a paragraph.
  Columns: the text's first token · everything in between (summed) · the most recent tokens. The paragraph is
  shown above with the earlier text present but greyed, so it is clear that a lot of context comes before.
-->
<script lang="ts">
	import { showToken } from './color';

	interface Props {
		tokens: { text: string }[];
		/** rows[k] = attention of token window[0] + k over all keys 0..window[0] + k */
		rows: number[][];
		window: number[];
		/** Rows revealed (0..rows.length). */
		visible?: number;
		recent?: number;
		anchor?: string;
	}
	let { tokens, rows, window: win, visible, recent = 5, anchor }: Props = $props();
	const w0 = $derived(win[0]);
	const w1 = $derived(win[1]);
	const nShown = $derived(visible ?? rows.length);
	const c0 = $derived(w0 - recent); // first explicit recent key column
	const cols = $derived(Array.from({ length: w1 - c0 }, (_, k) => c0 + k));
	const cell = 36;
	const labelW = 150;
	const firstW = 70;
	const gapW = 96;
	const top = 96;
	const xFirst = labelW;
	const xGap = labelW + firstW + 6;
	const xCols = labelW + firstW + gapW + 12;
	const xBar = $derived(xCols + cols.length * cell + 24);
	const W = $derived(xBar + 230);
	const H = $derived(top + rows.length * cell + 10);
	const shade = (w: number) => Math.pow(Math.max(0, Math.min(1, w)), 0.4);
	const gapSum = (r: number[]) => r.slice(1, c0).reduce((a, b) => a + b, 0);
	const avgFirst = $derived(rows.reduce((s, r) => s + r[0], 0) / Math.max(1, rows.length));
</script>

<div class="aw" data-anchor={anchor}>
	<p class="para">
		{#each tokens as t, i (i)}<span
				class:first={i === 0}
				class:win={i >= w0 && i < w1}
				class:before={i > 0 && i < w0}
				class:after={i >= w1}
			>
				{t.text}
			</span>{/each}
	</p>
	<svg
		viewBox="0 0 {W} {H}"
		width="100%"
		role="img"
		aria-label="Attention of {rows.length} tokens in the middle of a paragraph"
	>
		<text class="hd" x={xFirst + firstW / 2} y="30" text-anchor="middle">first token</text>
		<text class="tok" x={xFirst + firstW / 2} y="56" text-anchor="middle">“{showToken(tokens[0].text)}”</text>
		<text class="hd" x={xGap + gapW / 2} y="30" text-anchor="middle">{c0 - 1} tokens</text>
		<text class="sub" x={xGap + gapW / 2} y="56" text-anchor="middle">in between (sum)</text>
		{#each cols as j, k (j)}
			<text class="tok col" transform="translate({xCols + k * cell + cell / 2} {top - 10}) rotate(-50)">
				{showToken(tokens[j].text)}
			</text>
		{/each}
		<text class="hd" x={xBar} y="30">share on the first token</text>

		{#each rows as r, k (k)}
			{@const y = top + k * cell}
			{@const i = w0 + k}
			<g class:hidden={k >= nShown}>
				<text class="tok rl" x={labelW - 10} y={y + cell * 0.64} text-anchor="end">
					{showToken(tokens[i].text)}
				</text>
				<rect
					class="cellr first"
					x={xFirst}
					y={y + 2}
					width={firstW}
					height={cell - 4}
					rx="4"
					style="--a:{shade(r[0])}"
				/>
				<text class="pct" x={xFirst + firstW / 2} y={y + cell * 0.64} text-anchor="middle">
					{(r[0] * 100).toFixed(0)}%
				</text>
				<rect
					class="cellr gapc"
					x={xGap}
					y={y + 2}
					width={gapW}
					height={cell - 4}
					rx="4"
					style="--a:{shade(gapSum(r))}"
				/>
				<text class="pct" x={xGap + gapW / 2} y={y + cell * 0.64} text-anchor="middle">
					{(gapSum(r) * 100).toFixed(0)}%
				</text>
				{#each cols as j, c (j)}
					{#if j <= i}
						<rect
							class="cellr"
							x={xCols + c * cell + 1}
							y={y + 2}
							width={cell - 2}
							height={cell - 4}
							rx="3"
							style="--a:{shade(r[j])}"
						/>
					{:else}
						<rect
							class="masked"
							x={xCols + c * cell + 1}
							y={y + 2}
							width={cell - 2}
							height={cell - 4}
							rx="3"
						/>
					{/if}
				{/each}
				<rect class="bar" x={xBar} y={y + 9} width={r[0] * 190} height={cell - 18} rx="3" />
			</g>
		{/each}
	</svg>
	<p class="hint">
		Grey text: the earlier part of the paragraph. Average share of these {rows.length} tokens on the first token:
		<strong>{(avgFirst * 100).toFixed(0)}%</strong>
	</p>
</div>

<style>
	.aw {
		display: grid;
		gap: 0.5rem;
		min-width: 0;
		overflow-x: auto;
	}
	.para {
		margin: 0;
		font-size: var(--fs-md);
		line-height: 1.7;
	}
	.para span {
		white-space: pre-wrap;
	}
	.para .first {
		padding: 0 0.15em;
		border-radius: 4px;
		background: color-mix(in srgb, var(--c-orange) 25%, var(--surface));
		font-weight: 700;
	}
	.para .before,
	.para .after {
		color: var(--text-faint);
	}
	.para .win {
		background: color-mix(in srgb, var(--c-blue) 14%, var(--surface));
		font-weight: 600;
	}
	svg {
		min-width: 560px;
		max-height: var(--viz-max-h);
	}
	text {
		font-size: 14px;
		fill: var(--text-muted);
	}
	.hd {
		font-weight: 650;
		fill: var(--text);
	}
	.sub {
		font-size: 12px;
	}
	.tok {
		font-family: var(--font-mono);
	}
	.rl {
		fill: var(--text);
	}
	.cellr {
		fill: color-mix(in srgb, var(--c-blue) calc(var(--a) * 100%), var(--surface-2));
	}
	.cellr.first {
		stroke: var(--c-orange);
		stroke-width: 2;
	}
	.cellr.gapc {
		stroke: var(--border-strong);
		stroke-dasharray: 3 3;
	}
	.masked {
		fill: var(--surface);
		stroke: var(--border);
		stroke-dasharray: 2 2;
	}
	.pct {
		font-size: 12.5px;
		font-weight: 600;
		fill: var(--text);
		paint-order: stroke;
		stroke: var(--surface);
		stroke-width: 3px;
	}
	.bar {
		fill: var(--c-orange);
	}
	g {
		transition: opacity 300ms var(--ease);
	}
	g.hidden {
		opacity: 0.08;
	}
	.hint {
		margin: 0;
		font-size: var(--fs-sm);
		color: var(--text-faint);
	}
</style>
