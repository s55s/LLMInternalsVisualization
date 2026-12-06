<!--
  Vector × matrix, laid out as on paper:  x (1 × n)  ·  W (n × n)  =  q (1 × n).
  Phase 1 (slow, element by element): for the first output, each x[i] is paired with W[i,0]; the products
  appear one by one below and add up to q[0].
  Phase 2 (quick): the remaining columns are swept, each producing one more number of q.
  Input values are real (first dimensions of a token embedding); the weight block is illustrative.
-->
<script lang="ts">
	import { divFill } from './color';

	interface Props {
		x: number[];
		out: string;
		mat: string;
		color: string;
		/** 0..1 animation progress. */
		progress: number;
		anchor?: string;
	}
	let { x, out, mat, color, progress, anchor }: Props = $props();

	const n = $derived(x.length);
	// Deterministic illustrative weights (not real model weights).
	const Wm = $derived(
		Array.from({ length: n }, (_, i) =>
			Array.from({ length: n }, (_, j) => Math.sin(i * 1.7 + j * 2.3 + out.length) * 0.9)
		)
	);
	const y = $derived(Array.from({ length: n }, (_, j) => x.reduce((s, xi, i) => s + xi * Wm[i][j], 0)));
	const amaxX = $derived(Math.max(1e-9, ...x.map(Math.abs)));
	const amaxY = $derived(Math.max(1e-9, ...y.map(Math.abs)));

	const SPLIT = 0.6; // share of the animation spent on the element-by-element first column
	const slow = $derived(progress < SPLIT);
	/** Term index within the first column during phase 1 (0..n; n = sum shown). */
	const term = $derived(slow ? Math.min(n, Math.floor((progress / SPLIT) * (n + 1))) : n);
	const col = $derived(
		slow ? 0 : Math.min(n - 1, 1 + Math.floor(((progress - SPLIT) / (1 - SPLIT)) * (n - 1)))
	);
	const filled = $derived(progress >= 1 ? n : slow ? (term >= n ? 1 : 0) : col);

	const c = 36;
	const gx = 40; // x row start
	const wx = $derived(gx + n * c + 60); // matrix start
	const qx = $derived(wx + n * c + 60); // output start
	const wy = 50;
	const midY = $derived(wy + (n * c) / 2 - c / 2);
	const W = $derived(qx + n * c + 40);
	const H = $derived(wy + n * c + 120);
	const f = (v: number) => (v >= 0 ? '' : '−') + Math.abs(v).toFixed(2);
</script>

<div class="mv" data-anchor={anchor}>
	<svg
		viewBox="0 0 {W} {H}"
		width="100%"
		role="img"
		aria-label="Schematic: row vector x times matrix {mat} gives row vector {out}"
	>
		<!-- labels -->
		<text class="lab" x={gx + (n * c) / 2} y={midY - 18} text-anchor="middle">x (1 × {n})</text>
		<text class="lab" x={wx + (n * c) / 2} y={wy - 16} text-anchor="middle">{mat} ({n} × {n}, learned)</text>
		<text class="lab" x={qx + (n * c) / 2} y={midY - 18} text-anchor="middle" style="fill:{color}">
			{out} (1 × {n})
		</text>
		<text class="op" x={wx - 30} y={midY + c * 0.72} text-anchor="middle">×</text>
		<text class="op" x={qx - 30} y={midY + c * 0.68} text-anchor="middle">=</text>

		<!-- x as a row -->
		{#each x as v, i (i)}
			<rect
				class="cell"
				class:hot={(slow && i === term) || (!slow && progress < 1)}
				x={gx + i * c + 2}
				y={midY}
				width={c - 4}
				height={c - 4}
				rx="5"
				style="fill:{divFill(v, amaxX)}"
			/>
			<text class="idx" x={gx + i * c + c / 2} y={midY + c + 14} text-anchor="middle">{i}</text>
		{/each}

		<!-- W -->
		{#each Wm as row, i (i)}
			<text class="idx" x={wx - 10} y={wy + i * c + c * 0.62} text-anchor="end">{i}</text>
			{#each row as w, j (j)}
				<rect
					class="cellw"
					class:colhot={j === col && progress < 1}
					class:hot={slow && j === 0 && i === term}
					x={wx + j * c + 2}
					y={wy + i * c + 2}
					width={c - 4}
					height={c - 4}
					rx="4"
					style="fill:{divFill(w, 1)}"
				/>
			{/each}
		{/each}

		<!-- pairing connector during the element-by-element phase -->
		{#if slow && term < n}
			<path
				class="conn"
				d="M{gx + term * c + c / 2},{midY - 2} C{gx + term * c + c / 2},{wy - 30} {wx - 40},{wy +
					term * c +
					c / 2} {wx + 2},{wy + term * c + c / 2}"
			/>
		{/if}

		<!-- output row -->
		{#each y as v, j (j)}
			<rect
				class="cello"
				class:hot={j === col && progress < 1 && (!slow || term >= n)}
				x={qx + j * c + 2}
				y={midY}
				width={c - 4}
				height={c - 4}
				rx="5"
				style="fill:{j < filled ? divFill(v, amaxY) : 'var(--surface-2)'}; stroke:{color}"
			/>
		{/each}

		<!-- worked sum for the current output number -->
		<g transform="translate({gx} {wy + n * c + 46})">
			<text class="eq">
				<tspan class="lhs" style="fill:{color}">{out}[{col}]</tspan><tspan> = </tspan>
				{#if slow}
					{@const last = Math.min(term, n - 1)}
					{@const from = Math.max(0, last - 3)}
					{#if from > 0}<tspan class="dim">… + </tspan>{/if}
					{#each Array(last - from + 1) as _, k (k)}<tspan class:cur={from + k === term}>
							{k > 0 ? ' + ' : ''}{f(x[from + k])}·{f(Wm[from + k][0])}
						</tspan>{/each}
					<tspan class="res">
						{term >= n
							? ` = ${f(y[0])}`
							: `   (so far ${f(x.slice(0, last + 1).reduce((s2, xi, i) => s2 + xi * Wm[i][0], 0))})`}
					</tspan>
				{:else}
					<tspan>x[0]·{mat}[0,{col}] + … + x[{n - 1}]·{mat}[{n - 1},{col}]</tspan><tspan class="res">
						= {f(y[col])}
					</tspan>
				{/if}
			</text>
		</g>
	</svg>
	<p class="hint">
		Schematic: 8 of 2,048 numbers shown. The input values are real; the weight block is illustrative.
	</p>
</div>

<style>
	.mv {
		display: grid;
		gap: 0.3rem;
		min-width: 0;
		overflow-x: auto;
	}
	svg {
		max-width: 940px;
		min-width: 620px;
		/* scale down to the height left above the caption on short screens */
		max-height: var(--viz-max-h);
	}
	text {
		fill: var(--text-muted);
		font-size: 15px;
	}
	.lab {
		font-weight: 650;
		fill: var(--text);
	}
	.idx {
		font-size: 12px;
		fill: var(--text-faint);
		font-family: var(--font-mono);
	}
	.op {
		font-size: 34px;
		fill: var(--text-faint);
	}
	.cell,
	.cello {
		stroke: var(--border-strong);
		stroke-width: 1;
		transition: fill 250ms var(--ease);
	}
	.cello {
		stroke-width: 2;
	}
	.cellw {
		opacity: 0.5;
		transition: opacity 150ms linear;
	}
	.cellw.colhot {
		opacity: 0.95;
	}
	.hot {
		stroke: var(--text);
		stroke-width: 2.5;
		opacity: 1;
	}
	.conn {
		fill: none;
		stroke: var(--text);
		stroke-width: 1.5;
		stroke-dasharray: 4 3;
	}
	.eq {
		font-family: var(--font-mono);
		font-size: 15px;
		fill: var(--text);
	}
	.eq .cur {
		font-weight: 700;
	}
	.eq .res {
		font-weight: 700;
	}
	.eq .dim {
		fill: var(--text-faint);
	}
	.eq .lhs {
		font-weight: 700;
	}
	.hint {
		margin: 0;
		font-size: var(--fs-sm);
		color: var(--text-faint);
	}
</style>
