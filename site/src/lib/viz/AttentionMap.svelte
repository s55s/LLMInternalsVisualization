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
	function show(t: string): string {
		const s = t.replace(/\n/g, '⏎');
		return s.startsWith(' ') ? '·' + s.slice(1) : s;
	}

	/** Smallest label size on screen, in px, and the label size range in figure units. */
	const MIN_PX = 13;
	const FS_MIN = 16;
	const FS_MAX = 28; // rows are `cell` (30) apart, so the labels still fit
	const SVG_MAX_W = 980; // keep in sync with the CSS below
	const longest = $derived(Math.max(1, ...tokens.map((t) => show(t).length)));
	/** Geometry for label size `fs`: label column, column header (labels rotated by 55°) and tooltip. */
	function geometry(fs: number) {
		const text = longest * 0.62 * fs; // monospace: about 0.6 em per character
		const labelW = Math.max(150, Math.ceil(text + 14));
		const head = Math.max(116, Math.ceil(text * Math.sin((55 * Math.PI) / 180) + fs + 10));
		const tip = fs / FS_MIN; // the tooltip grows with the labels
		const W = labelW + n * cell + 16 + 300 * tip;
		const H = head + n * cell + 4;
		return { fs, labelW, head, tip, W, H };
	}
	// The room the figure gets: its width and the CSS height cap (resolved to px).
	let boxW = $state(0);
	let maxH = $state(Infinity);
	let svgEl = $state<SVGSVGElement>();
	$effect(() => {
		const el = svgEl;
		if (!el) return;
		const measure = () => {
			const m = parseFloat(getComputedStyle(el).maxHeight);
			maxH = Number.isFinite(m) && m > 0 ? m : Infinity;
		};
		measure();
		const ro = new ResizeObserver(measure);
		ro.observe(el.parentElement ?? el);
		return () => ro.disconnect();
	});
	const g = $derived.by(() => {
		let geo = geometry(FS_MIN);
		if (boxW <= 0) return geo;
		// a few rounds: larger labels make the figure larger, which shrinks it a little more on screen
		for (let i = 0; i < 4; i++) {
			const k = Math.min(Math.min(boxW, SVG_MAX_W) / geo.W, maxH / geo.H);
			const fs = Math.min(FS_MAX, Math.max(FS_MIN, MIN_PX / k));
			if (Math.abs(fs - geo.fs) < 0.25) break;
			geo = geometry(fs);
		}
		return geo;
	});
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

<div class="am" data-anchor={anchor} bind:clientWidth={boxW}>
	<svg
		bind:this={svgEl}
		viewBox="0 0 {g.W} {g.H}"
		style:--label-fs="{g.fs}px"
		width="100%"
		role="img"
		aria-label="Attention weights between {n} tokens; each row shows which earlier tokens a token attends to."
		onmouseleave={() => (hover = null)}
	>
		<g transform="translate({g.labelW} {g.head - 4})">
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
					<rect class="hit" x={-g.labelW} y={i * cell} width={g.labelW + n * cell} height={cell} />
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
				{@const ty = Math.min(hover * cell - 6, n * cell - 116 * g.tip)}
				<g class="tip" transform="translate({n * cell + 16} {ty})">
					<line x1="-14" x2="-2" y1={hover * cell - ty + cell / 2} y2={hover * cell - ty + cell / 2} />
					<g transform="scale({g.tip})">
						<rect width="292" height="116" rx="8" />
						<text x="14" y="28" class="th">“{show(tokens[hover])}” looks at:</text>
						{#each top3 as d, k (d.j)}
							<text x="14" y={56 + k * 24}>
								{show(tokens[d.j])}<tspan class="pct" dx="8">{(d.w * 100).toFixed(0)}%</tspan>
							</text>
						{/each}
					</g>
				</g>
			{/if}
		</g>
	</svg>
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
		font-size: var(--label-fs, 16px);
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
</style>
