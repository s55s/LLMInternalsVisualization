<!--
  Attention for one query, step by step (§8.2 beat 4), with real vectors:
    phase 'scores'  – the query is compared with each key in turn; a score bar grows per key (q·k)
    phase 'softmax' – the score bars morph into softmax weights that sum to 100%
    phase 'mix'     – each value vector is scaled by its weight and added into the output, row by row
  Long contexts are shown as the first token, a collapsed middle and the most recent tokens, so the panel
  fits on one screen. `progress` (0..1) comes from the scene's GSAP timeline and follows playback speed.
-->
<script lang="ts">
	import { divFill, robustMax, showToken } from './color';

	interface Props {
		tokens: string[];
		q: number[];
		keys: number[][];
		values: number[][];
		weights: number[];
		phase: 'scores' | 'softmax' | 'mix';
		progress: number;
		maxRows?: number;
		anchor?: string;
	}
	let { tokens, q, keys, values, weights, phase, progress, maxRows = 11, anchor }: Props = $props();

	type Item = { kind: 'tok'; i: number } | { kind: 'gap'; idx: number[] };
	const n = $derived(weights.length);
	const items = $derived.by((): Item[] => {
		if (n <= maxRows) return weights.map((_, i) => ({ kind: 'tok', i }));
		const tail = maxRows - 1;
		const hidden = Array.from({ length: n - tail - 1 }, (_, k) => k + 1);
		return [
			{ kind: 'tok', i: 0 },
			{ kind: 'gap', idx: hidden },
			...Array.from({ length: tail }, (_, k): Item => ({ kind: 'tok', i: n - tail + k }))
		];
	});

	const dims = $derived(q.length);
	const cell = 7;
	const rowH = 30;
	const W = 900;
	const colTok = 150;
	const colKey = colTok + 12;
	const colBar = $derived(colKey + dims * cell + 28);
	const barW = 210;
	const colVal = $derived(colBar + barW + 80);
	const top = 74;
	const m = $derived(items.length);
	const H = $derived(top + m * rowH + (phase === 'mix' ? 96 : 30));

	const amaxK = $derived(robustMax([q, ...keys]));
	const amaxV = $derived(robustMax(values));
	// Softmax is shift-invariant, so score = ln(weight) + const reproduces the real scores up to a shift.
	const scores = $derived(weights.map((w) => Math.log(Math.max(w, 1e-9))));
	const sMin = $derived(Math.min(...scores));
	const sMax = $derived(Math.max(...scores));
	const wOf = (it: Item) => (it.kind === 'tok' ? weights[it.i] : it.idx.reduce((s, i) => s + weights[i], 0));
	const wMax = $derived(Math.max(...items.map(wOf)));

	const stepAt = $derived(Math.min(m, progress * m));
	const done = $derived(phase === 'scores' ? stepAt : m);
	const current = $derived(phase === 'softmax' || progress >= 1 ? -1 : Math.min(m - 1, Math.floor(stepAt)));
	const morph = $derived(phase === 'softmax' ? progress : phase === 'mix' ? 1 : 0);
	const mixed = $derived(phase === 'mix' ? stepAt : 0);

	function barLen(it: Item): number {
		if (it.kind === 'gap') return barW * morph * (wOf(it) / (wMax || 1));
		const s = (scores[it.i] - sMin) / (sMax - sMin || 1);
		const w = weights[it.i] / (wMax || 1);
		return barW * ((1 - morph) * s + morph * w);
	}
	const output = $derived.by(() => {
		const out = new Array(values[0]?.length ?? 0).fill(0);
		items.slice(0, Math.floor(mixed)).forEach((it) => {
			for (const i of it.kind === 'tok' ? [it.i] : it.idx)
				for (let d = 0; d < out.length; d++) out[d] += weights[i] * values[i][d];
		});
		return out;
	});
	const added = $derived(
		items.slice(0, Math.floor(mixed)).reduce((s, it) => s + (it.kind === 'tok' ? 1 : it.idx.length), 0)
	);
</script>

<div class="as" data-anchor={anchor}>
	<svg
		viewBox="0 0 {W} {H}"
		width="100%"
		role="img"
		aria-label="Attention of the newest token over {n} tokens, phase {phase}"
	>
		<text class="hd" x={colTok} y="24" text-anchor="end">query of “{showToken(tokens[n - 1])}”</text>
		{#each q as v, d (d)}<rect
				x={colKey + d * cell}
				y="10"
				width={cell - 1}
				height="22"
				rx="1"
				style="fill:{divFill(v, amaxK)}"
			/>{/each}
		<text class="hd" x={colKey} y="60">keys</text>
		<text class="hd" x={colBar} y="60">{morph < 0.5 ? 'score  q · k' : 'weight (softmax)'}</text>
		{#if phase === 'mix'}<text class="hd" x={colVal} y="60">value × weight</text>{/if}

		{#each items as it, r (r)}
			{@const y = top + r * rowH}
			{@const on = r < done}
			<g class="row" class:cur={r === current} class:pending={!on}>
				{#if it.kind === 'gap'}
					<text class="gap" x={colTok} y={y + rowH * 0.62} text-anchor="end">⋮ {it.idx.length} more</text>
					<text class="gap" x={colKey} y={y + rowH * 0.62}>tokens in between (collapsed)</text>
					{#if on && morph > 0}
						<rect
							class="bar gapbar"
							x={colBar}
							y={y + 7}
							width={Math.max(1.5, barLen(it))}
							height={rowH - 14}
							rx="3"
						/>
						<text class="val" x={colBar + Math.max(1.5, barLen(it)) + 6} y={y + rowH * 0.62}>
							{(wOf(it) * 100).toFixed(1)}% together
						</text>
					{/if}
				{:else}
					<text class="tk" x={colTok} y={y + rowH * 0.64} text-anchor="end">{showToken(tokens[it.i])}</text>
					{#each keys[it.i] as v, d (d)}<rect
							x={colKey + d * cell}
							y={y + 5}
							width={cell - 1}
							height={rowH - 10}
							rx="1"
							style="fill:{divFill(v, amaxK)}"
						/>{/each}
					{#if on}
						<rect
							class="bar"
							x={colBar}
							y={y + 7}
							width={Math.max(1.5, barLen(it))}
							height={rowH - 14}
							rx="3"
						/>
						<text class="val" x={colBar + Math.max(1.5, barLen(it)) + 6} y={y + rowH * 0.62}>
							{morph < 0.5 ? (scores[it.i] - sMax).toFixed(1) : `${(weights[it.i] * 100).toFixed(1)}%`}
						</text>
					{/if}
					{#if phase === 'mix' && r < mixed}
						{#each values[it.i] as v, d (d)}
							<rect
								x={colVal + d * cell * 0.75}
								y={y + 5}
								width={cell * 0.75 - 1}
								height={rowH - 10}
								style="fill:{divFill(v, amaxV)}; opacity:{0.12 + 0.88 * Math.sqrt(weights[it.i] / wMax)}"
							/>
						{/each}
					{/if}
				{/if}
			</g>
		{/each}
		{#if phase === 'scores' && current >= 0}
			<line class="link" x1={colKey - 6} y1="21" x2={colKey - 6} y2={top + current * rowH + rowH / 2} />
		{/if}
		{#if phase !== 'scores' && morph > 0.5}
			<text class="sum" x={colBar} y={top + m * rowH + 20}>
				all weights together = {(weights.reduce((a, b) => a + b, 0) * 100).toFixed(0)}%
			</text>
		{/if}
		{#if phase === 'mix'}
			{@const oy = top + m * rowH + 44}
			<text class="hd" x={colTok} y={oy + 16} text-anchor="end">output</text>
			{#each output as v, d (d)}<rect
					x={colKey + d * cell}
					y={oy}
					width={cell - 1}
					height="24"
					rx="1"
					style="fill:{divFill(v, amaxV)}"
				/>{/each}
			<text class="val big" x={colKey + dims * cell + 14} y={oy + 17}>
				= Σ weight × value ({added} of {n} added)
			</text>
		{/if}
	</svg>
	{#if phase === 'scores'}<p class="hint">
			Scores are shown relative to the largest one: only differences matter to softmax.
		</p>{/if}
	{#if phase === 'softmax'}<p class="hint">
			Softmax makes every weight positive, and all weights add up to 100%.
		</p>{/if}
</div>

<style>
	.as {
		display: grid;
		gap: 0.3rem;
		min-width: 0;
		overflow-x: auto;
	}
	svg {
		min-width: 560px;
		/* scale down to the height left above the caption on short screens */
		max-height: var(--viz-max-h);
	}
	text {
		font-size: 15px;
		fill: var(--text-muted);
	}
	.hd {
		font-weight: 650;
		fill: var(--text);
	}
	.tk {
		font-family: var(--font-mono);
	}
	.gap {
		fill: var(--text-faint);
		font-style: italic;
	}
	.row {
		transition: opacity 200ms var(--ease);
	}
	.row.pending {
		opacity: 0.3;
	}
	.row.cur .tk {
		fill: var(--text);
		font-weight: 700;
	}
	.row.cur rect:not(.bar) {
		stroke: var(--text);
		stroke-width: 0.6;
	}
	.bar {
		fill: var(--c-blue);
	}
	.gapbar {
		fill: color-mix(in srgb, var(--c-blue) 45%, var(--surface));
	}
	.val {
		font-variant-numeric: tabular-nums;
		font-size: 14px;
	}
	.val.big {
		font-size: 15px;
	}
	.link {
		stroke: var(--text);
		stroke-width: 2;
		stroke-dasharray: 4 3;
	}
	.sum {
		font-weight: 600;
	}
	.hint {
		margin: 0;
		font-size: var(--fs-sm);
		color: var(--text-faint);
	}
</style>
