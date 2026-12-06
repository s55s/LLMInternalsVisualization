<!--
  mode 'proj':  x → (· W_Q, · W_K, · W_V) → q, k, v  (one token, three projections; no head details)
  mode 'heads': q splits into query heads, k and v into fewer key/value heads; pairs of query heads share one
                key/value head (grouped-query attention). `progress` drives the split animation.
-->
<script lang="ts">
	interface Props {
		mode: 'proj' | 'heads';
		heads: number;
		kvHeads: number;
		headDim: number;
		hidden: number;
		progress?: number;
		anchor?: string;
	}
	let { mode, heads, kvHeads, headDim, hidden, progress = 1, anchor }: Props = $props();

	const W = 900;
	const COLORS = { q: 'var(--query)', k: 'var(--key)', v: 'var(--value)' };
	// proj layout
	const rowY = [70, 175, 280];
	const xBox = { x: 30, y: 152, w: 150, h: 46 };
	// heads layout
	const segW = 34;
	const qx = 230;
	const gapMax = 6;
	const gap = $derived(gapMax * progress);
	const group = $derived(heads / kvHeads);
	const segX = (i: number) => qx + i * (segW + gap);
	const kvX = (i: number) => qx + i * group * (segW + gap) + ((group - 1) * (segW + gap)) / 2;
</script>

<div class="qkv" data-anchor={anchor}>
	{#if mode === 'proj'}
		<svg
			viewBox="0 0 {W} 340"
			width="100%"
			role="img"
			aria-label="One token vector x is multiplied by three learned matrices to give a query, a key and a value vector."
		>
			<defs>
				<marker
					id="qkv-arrow"
					viewBox="0 0 10 10"
					refX="8"
					refY="5"
					markerWidth="7"
					markerHeight="7"
					orient="auto"
				>
					<path d="M0,0 L10,5 L0,10 z" fill="var(--text-muted)" />
				</marker>
			</defs>
			<rect class="xbox" x={xBox.x} y={xBox.y} width={xBox.w} height={xBox.h} rx="8" />
			<text class="xl" x={xBox.x + xBox.w / 2} y={xBox.y + 31} text-anchor="middle">x</text>
			<text class="sub" x={xBox.x + xBox.w / 2} y={xBox.y + xBox.h + 22} text-anchor="middle">
				token vector
			</text>
			<text class="sub" x={xBox.x + xBox.w / 2} y={xBox.y + xBox.h + 40} text-anchor="middle">
				{hidden.toLocaleString('en-US')} numbers
			</text>
			{#each [['q', 'W', 'Q', 'Query', 'What am I looking for?'], ['k', 'W', 'K', 'Key', 'What do I contain?'], ['v', 'W', 'V', 'Value', 'What do I pass on?']] as [name, , sub, word, meaning], i (name)}
				{@const y = rowY[i]}
				<g class="row" style="--d:{300 + i * 500}ms">
					<path
						class="link"
						d="M{xBox.x + xBox.w},{xBox.y + xBox.h / 2} C{xBox.x + xBox.w + 60},{xBox.y +
							xBox.h / 2} {250},{y + 23} {300},{y + 23}"
						marker-end="url(#qkv-arrow)"
					/>
					<rect class="mat" x="306" {y} width="120" height="46" rx="8" style="stroke:{COLORS[name as 'q']}" />
					<text class="ml" x="366" y={y + 30} text-anchor="middle">
						· W<tspan baseline-shift="sub" font-size="12">{sub}</tspan>
					</text>
					<line class="link" x1="430" y1={y + 23} x2="476" y2={y + 23} marker-end="url(#qkv-arrow)" />
					<rect
						class="vec"
						x="482"
						y={y + 8}
						width="230"
						height="30"
						rx="6"
						style="fill:{COLORS[name as 'q']}"
					/>
					<text class="vl" x="597" y={y + 29} text-anchor="middle">{name}</text>
					<text class="word" x="728" y={y + 21}>{word}</text>
					<text class="sub" x="728" y={y + 40}>“{meaning}”</text>
				</g>
			{/each}
		</svg>
	{:else}
		{@const qLen = heads * segW + (heads - 1) * gap}
		<svg
			viewBox="0 0 {W + 120} 310"
			width="100%"
			role="img"
			aria-label="{heads} query heads; pairs of them share one of {kvHeads} key and value heads."
		>
			<text class="sub" x={qx} y="30">each head = {headDim} numbers</text>
			<text class="hl" x={qx - 18} y="71" text-anchor="end">q · {heads} query heads</text>
			{#each Array(heads) as _, i (i)}
				<rect
					class="seg"
					x={segX(i)}
					y="48"
					width={segW}
					height="34"
					rx="4"
					style="fill:var(--query); opacity:{0.65 + 0.35 * (i % 2)}"
				/>
			{/each}
			{#each Array(kvHeads) as _, i (i)}
				{@const cx = kvX(i) + segW / 2}
				{#each Array(group) as _, g (g)}
					<line
						class="share"
						x1={segX(i * group + g) + segW / 2}
						y1="84"
						x2={cx}
						y2="148"
						style="opacity:{progress}"
					/>
				{/each}
			{/each}
			<text class="hl" x={qx - 18} y="173" text-anchor="end">k · {kvHeads} key heads</text>
			{#each Array(kvHeads) as _, i (i)}
				<rect class="seg" x={kvX(i)} y="150" width={segW} height="34" rx="4" style="fill:var(--key)" />
			{/each}
			<text class="hl" x={qx - 18} y="279" text-anchor="end">v · {kvHeads} value heads</text>
			{#each Array(kvHeads) as _, i (i)}
				<rect class="seg" x={kvX(i)} y="256" width={segW} height="34" rx="4" style="fill:var(--value)" />
			{/each}
			<text class="sub" x={qx + qLen + 20} y="70">each head: its own</text>
			<text class="sub" x={qx + qLen + 20} y="88">small attention</text>
			<text class="sub" x={qx + qLen + 20} y="166">{group} query heads share</text>
			<text class="sub" x={qx + qLen + 20} y="184">one key/value head</text>
		</svg>
	{/if}
</div>

<style>
	.qkv {
		min-width: 0;
		overflow-x: auto;
	}
	svg {
		display: block;
		min-width: 600px;
		max-height: var(--viz-max-h);
		margin: 0 auto;
	}
	text {
		fill: var(--text-muted);
		font-size: 15px;
	}
	.xbox {
		fill: var(--surface-2);
		stroke: var(--border-strong);
	}
	.xl {
		font-family: var(--font-mono);
		font-size: 24px;
		font-weight: 700;
		fill: var(--text);
	}
	.sub {
		font-size: 13.5px;
	}
	.mat {
		fill: var(--surface);
		stroke-width: 2.5;
	}
	.ml {
		font-family: var(--font-mono);
		font-size: 18px;
		font-weight: 700;
		fill: var(--text);
	}
	.vec {
		opacity: 0.9;
	}
	.vl {
		font-family: var(--font-mono);
		font-size: 18px;
		font-weight: 700;
		fill: var(--bg);
	}
	.word {
		font-weight: 650;
		fill: var(--text);
	}
	.link {
		fill: none;
		stroke: var(--text-muted);
		stroke-width: 2;
	}
	.row {
		animation: rise 500ms var(--ease) both;
		animation-delay: var(--d);
	}
	.hl {
		font-weight: 650;
		fill: var(--text);
	}
	.seg {
		transition: x 200ms linear;
	}
	.share {
		stroke: var(--text-faint);
		stroke-width: 1.5;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateX(-10px);
		}
	}
</style>
