<!--
  Vector × matrix, laid out as on paper (Falk's scheme): W (n × n) at the top right, x (1 × n) as a row at the
  bottom left, and the result q (1 × n) in the junction: below W and on x's row, so q[j] sits under column j.
  Phase 1 (slow, element by element): for the first output, each x[i] is paired with W[i,0]; the products are
  listed to the right and add up to q[0].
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
	const wx = $derived(gx + n * c + 64); // matrix (and result row) start
	const wy = 50; // matrix top
	const qy = $derived(wy + n * c + 26); // x and result row
	const ex = $derived(wx + n * c + 56); // worked sum, to the right of the matrix
	const W = $derived(ex + 250);
	const H = $derived(qy + c + 52);
	const f = (v: number) => (v >= 0 ? '' : '−') + Math.abs(v).toFixed(2);
	/** Lines of the worked sum for the current output number, written top to bottom as on paper. */
	const sumLines = $derived.by(() => {
		if (slow) {
			const shown = Math.min(term + 1, n);
			const lines = Array.from({ length: shown }, (_, i) => ({
				text: `${i > 0 ? '+ ' : '  '}${f(x[i])} · ${f(Wm[i][0])}`,
				cur: i === term
			}));
			const sofar = x.slice(0, shown).reduce((s2, xi, i) => s2 + xi * Wm[i][0], 0);
			return { lines, result: term >= n ? `= ${f(y[0])}` : `(so far ${f(sofar)})`, done: term >= n };
		}
		return {
			lines: [
				{ text: `  x[0]·${mat}[0,${col}]`, cur: false },
				{ text: '+ …', cur: false },
				{ text: `+ x[${n - 1}]·${mat}[${n - 1},${col}]`, cur: false }
			],
			result: `= ${f(y[col])}`,
			done: true
		};
	});
</script>

<div class="mv" data-anchor={anchor}>
	<svg
		viewBox="0 0 {W} {H}"
		width="100%"
		role="img"
		aria-label="Schematic: row vector x times matrix {mat} gives row vector {out}, laid out as on paper"
	>
		<!-- the formula, and labels -->
		<text class="lab" x={gx} y={wy - 16}>
			x · {mat} = <tspan style="fill:{color}">{out}</tspan>
		</text>
		<text class="lab" x={wx + (n * c) / 2} y={wy - 16} text-anchor="middle">{mat} ({n} × {n}, learned)</text>
		<text class="lab" x={gx + (n * c) / 2} y={qy + c + 38} text-anchor="middle">x (1 × {n})</text>
		<text class="lab" x={wx + (n * c) / 2} y={qy + c + 38} text-anchor="middle" style="fill:{color}">
			{out} (1 × {n})
		</text>

		<!-- the junction: x's row and the current column of W meet at the output number being computed -->
		{#if progress < 1}
			<rect
				class="band"
				x={wx + col * c - 1}
				y={wy - 3}
				width={c + 2}
				height={qy + c + 3 - (wy - 3)}
				rx="7"
			/>
			<rect
				class="band"
				x={gx - 3}
				y={qy - 3}
				width={wx + (col + 1) * c + 3 - (gx - 3)}
				height={c + 6}
				rx="7"
			/>
		{/if}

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

		<!-- pairing connector during the element-by-element phase: x[i] goes with row i of W -->
		{#if slow && term < n}
			{@const sx = gx + term * c + c / 2}
			{@const ty = wy + term * c + c / 2}
			<path class="conn" d="M{sx},{qy - 4} Q{sx},{ty} {wx - 26},{ty}" />
		{/if}

		<!-- x as a row -->
		{#each x as v, i (i)}
			<rect
				class="cell"
				class:hot={(slow && i === term) || (!slow && progress < 1)}
				x={gx + i * c + 2}
				y={qy + 2}
				width={c - 4}
				height={c - 4}
				rx="5"
				style="fill:{divFill(v, amaxX)}"
			/>
			<text class="idx" x={gx + i * c + c / 2} y={qy + c + 14} text-anchor="middle">{i}</text>
		{/each}

		<!-- output row, in the junction below W -->
		{#each y as v, j (j)}
			<rect
				class="cello"
				class:hot={j === col && progress < 1 && (!slow || term >= n)}
				x={wx + j * c + 2}
				y={qy + 2}
				width={c - 4}
				height={c - 4}
				rx="5"
				style="fill:{j < filled ? divFill(v, amaxY) : 'var(--surface-2)'}; stroke:{color}"
			/>
			<text class="idx" x={wx + j * c + c / 2} y={qy + c + 14} text-anchor="middle">{j}</text>
		{/each}

		<!-- worked sum for the current output number, one term per line -->
		<g class="eq" transform="translate({ex} {wy + 6})">
			<text y="0"><tspan class="lhs" style="fill:{color}">{out}[{col}]</tspan> =</text>
			{#each sumLines.lines as l, k (k)}
				<text y={26 + k * 24} class:cur={l.cur} xml:space="preserve">{l.text}</text>
			{/each}
			<text y={26 + sumLines.lines.length * 24 + 6} class="res" class:dim={!sumLines.done}>
				{sumLines.result}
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
	.band {
		fill: color-mix(in srgb, var(--text) 7%, transparent);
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
	.eq text {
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
		font-weight: 400;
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
