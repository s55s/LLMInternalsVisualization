<!--
  Causal attention heatmap: rows = query token, columns = key token, real softmax weights.
  `rows` limits how many query rows are revealed (decode-style growth). Hovering a row shows, right next to
  it inside the figure, which earlier tokens that row looks at most. Nothing outside the figure changes.
-->
<script lang="ts">
	interface Props {
		tokens: string[];
		weights: number[][];
		rows?: number;
		anchor?: string;
		cell?: number;
	}
	let { tokens, weights, rows, anchor, cell = 30 }: Props = $props();
	let hover = $state<number | null>(null);
	const n = $derived(tokens.length);
	const shownRows = $derived(rows ?? n);
	const labelW = 150;
	const tipW = 300;
	const W = $derived(labelW + n * cell + 16 + tipW);
	const H = $derived(116 + n * cell + 4);

	function show(t: string): string {
		const s = t.replace(/\n/g, '⏎');
		return s.startsWith(' ') ? '·' + s.slice(1) : s;
	}
	// Power scale (display only): attention is very peaked, so small weights would be invisible on a linear scale.
	const shade = (w: number) => Math.pow(Math.max(0, Math.min(1, w)), 0.4);
	const top3 = $derived(
		hover === null
			? []
			: weights[hover]
					.map((w, j) => ({ w, j }))
					.filter((d) => d.j <= hover!)
					.sort((a, b) => b.w - a.w)
					.slice(0, 3)
	);
</script>

<div class="am" data-anchor={anchor}>
	<svg
		viewBox="0 0 {W} {H}"
		width="100%"
		role="img"
		aria-label="Attention weights between {n} tokens; each row shows which earlier tokens a token attends to."
		onmouseleave={() => (hover = null)}
	>
		<g transform="translate({labelW} 112)">
			{#each tokens as t, j (j)}
				<text
					class="col"
					class:hl={hover !== null && top3.some((d) => d.j === j)}
					transform="translate({j * cell + cell / 2} -6) rotate(-55)"
				>
					{show(t)}
				</text>
			{/each}
			{#each weights as row, i (i)}
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<g
					class="row"
					class:dim={i >= shownRows}
					class:hov={hover === i}
					onmouseenter={() => i < shownRows && (hover = i)}
				>
					<rect class="hit" x={-labelW} y={i * cell} width={labelW + n * cell} height={cell} />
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
			{#if hover !== null}
				{@const ty = Math.min(hover * cell - 6, n * cell - 116)}
				<g class="tip" transform="translate({n * cell + 16} {ty})">
					<line x1="-14" x2="-2" y1={hover * cell - ty + cell / 2} y2={hover * cell - ty + cell / 2} />
					<rect width={tipW - 8} height="116" rx="8" />
					<text x="14" y="28" class="th">“{show(tokens[hover])}” looks at:</text>
					{#each top3 as d, k (d.j)}
						<text x="14" y={56 + k * 24}>
							{show(tokens[d.j])}<tspan class="pct" dx="8">{(d.w * 100).toFixed(0)}%</tspan>
						</text>
					{/each}
				</g>
			{/if}
		</g>
	</svg>
	<p class="hint">
		Hover over a row to see which earlier tokens it looks at most. Hatched cells: hidden by the causal mask.
	</p>
</div>

<style>
	.am {
		display: grid;
		gap: 0.4rem;
		min-width: 0;
		overflow-x: auto;
	}
	svg {
		max-width: 980px;
		min-width: 420px;
		/* a tall figure: allowed more height than other visuals, text sized to stay readable when scaled */
		max-height: var(--viz-tall-max-h, max(380px, calc(100dvh - 330px)));
	}
	text {
		font-family: var(--font-mono);
		font-size: 16px;
		fill: var(--text-muted);
	}
	.col.hl {
		fill: var(--text);
		font-weight: 700;
	}
	.hit {
		fill: transparent;
	}
	.row rect:not(.hit):not(.masked) {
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
	.row.hov rect:not(.masked):not(.hit) {
		stroke: var(--text);
		stroke-width: 0.8;
	}
	.tip rect {
		fill: var(--surface);
		stroke: var(--border-strong);
	}
	.tip line {
		stroke: var(--text-faint);
		stroke-width: 1.5;
	}
	.tip text {
		font-size: 19px;
		fill: var(--text);
	}
	.tip .th {
		font-family: var(--font-sans);
		font-weight: 650;
	}
	.tip .pct {
		fill: var(--text-muted);
		font-family: var(--font-sans);
	}
	.hint {
		margin: 0;
		font-size: var(--fs-sm);
		color: var(--text-faint);
	}
</style>
