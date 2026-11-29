<!--
  Causal attention heatmap: rows = query token, columns = key token, real softmax weights.
  `rows` limits how many query rows are revealed (decode-style growth); hover/focus a row to inspect it.
-->
<script lang="ts">
	interface Props {
		tokens: string[];
		weights: number[][];
		rows?: number;
		anchor?: string;
		cell?: number;
	}
	let { tokens, weights, rows, anchor, cell = 22 }: Props = $props();
	let hover = $state<number | null>(null);
	const n = $derived(tokens.length);
	const shownRows = $derived(rows ?? n);
	const labelW = 120;
	const W = $derived(labelW + n * cell + 4);
	const H = $derived(70 + n * cell + 4);

	function show(t: string): string {
		const s = t.replace(/\n/g, '⏎');
		return s.startsWith(' ') ? '·' + s.slice(1) : s;
	}
	// Power scale (display only): attention is very peaked, so small weights would be invisible on a linear scale.
	const shade = (w: number) => Math.pow(Math.max(0, Math.min(1, w)), 0.4);
</script>

<div class="am" data-anchor={anchor}>
	<svg
		viewBox="0 0 {W} {H}"
		width="100%"
		role="img"
		aria-label="Attention weights between {n} tokens; each row shows which earlier tokens a token attends to."
	>
		<g transform="translate({labelW} 66)">
			{#each tokens as t, j (j)}
				<text
					class="col"
					class:hl={hover !== null && weights[hover]?.[j] > 0.15}
					transform="translate({j * cell + cell / 2} -6) rotate(-55)"
				>
					{show(t)}
				</text>
			{/each}
			{#each weights as row, i (i)}
				<g
					class="row"
					class:dim={i >= shownRows}
					class:hov={hover === i}
					role="button"
					tabindex={i < shownRows ? 0 : -1}
					aria-label="Row {i + 1}: {show(tokens[i])}"
					onmouseenter={() => (hover = i)}
					onmouseleave={() => (hover = null)}
					onfocus={() => (hover = i)}
					onblur={() => (hover = null)}
				>
					<text class="rl" x="-8" y={i * cell + cell * 0.68} text-anchor="end">{show(tokens[i])}</text>
					{#each row as w, j (j)}
						{#if j <= i}
							<rect
								x={j * cell + 1}
								y={i * cell + 1}
								width={cell - 2}
								height={cell - 2}
								rx="3"
								style="--a:{shade(w)}"
							/>
						{:else}
							<rect
								class="masked"
								x={j * cell + 1}
								y={i * cell + 1}
								width={cell - 2}
								height={cell - 2}
								rx="3"
							/>
						{/if}
					{/each}
				</g>
			{/each}
		</g>
	</svg>
	{#if hover !== null}
		{@const top = weights[hover]
			.map((w, j) => ({ w, j }))
			.filter((d) => d.j <= hover!)
			.sort((a, b) => b.w - a.w)
			.slice(0, 3)}
		<p class="readout">
			<strong>“{show(tokens[hover])}”</strong> attends most to
			{#each top as d, k (d.j)}<span class="pill">“{show(tokens[d.j])}” {(d.w * 100).toFixed(0)}%</span>{k <
				top.length - 1
					? ' '
					: ''}{/each}
		</p>
	{:else}
		<p class="readout hint">
			Hover or focus a row to see which earlier tokens it attends to. Hatched cells are hidden by the causal
			mask.
		</p>
	{/if}
</div>

<style>
	.am {
		display: grid;
		gap: 0.4rem;
		min-width: 0;
		overflow-x: auto;
	}
	svg {
		max-width: 640px;
		min-width: 380px;
	}
	text {
		font-family: var(--font-mono);
		font-size: 10px;
		fill: var(--text-muted);
	}
	.col.hl {
		fill: var(--text);
		font-weight: 700;
	}
	rect {
		fill: color-mix(in srgb, var(--c-blue) calc(var(--a) * 100%), var(--surface-2));
		transition: opacity var(--dur) var(--ease);
	}
	rect.masked {
		fill: var(--surface);
		stroke: var(--border);
		stroke-dasharray: 2 2;
	}
	.row.dim rect,
	.row.dim text {
		opacity: 0.12;
	}
	.row.hov .rl {
		fill: var(--text);
		font-weight: 700;
	}
	.row.hov rect:not(.masked) {
		stroke: var(--text);
		stroke-width: 0.6;
	}
	.row:focus-visible {
		outline: none;
	}
	.row:focus-visible .rl {
		fill: var(--focus-ring);
	}
	.readout {
		margin: 0;
		font-size: var(--fs-sm);
		min-height: 2.6em;
	}
	.readout.hint {
		color: var(--text-faint);
	}
	.pill {
		display: inline-block;
		padding: 0 0.4em;
		margin: 0 0.15em;
		border-radius: 999px;
		background: var(--surface-2);
		font-family: var(--font-mono);
		font-size: 0.85em;
	}
</style>
