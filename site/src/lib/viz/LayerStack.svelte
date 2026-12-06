<!--
  The transformer as a stack of layers, drawn bottom-to-top like the usual diagrams: token vectors enter at the
  bottom, flow up through every layer, and the top produces the next-token prediction. One layer is enlarged to
  show its two blocks (attention, then feed-forward) and where the KV-cache lives.
-->
<script lang="ts">
	interface Props {
		layers: number;
		zoom: number;
		anchor?: string;
	}
	let { layers, zoom, anchor }: Props = $props();

	const W = 760;
	const x0 = 150;
	const bw = 460;
	const thin = 7;
	const gap = 3;
	const big = 150;
	const inputY = 540;
	const H = 590;
	// y (top edge) of each layer, counting from the bottom
	const ys = $derived.by(() => {
		const out: number[] = [];
		let y = inputY - 18;
		for (let i = 0; i < layers; i++) {
			const h = i === zoom ? big : thin;
			y -= h;
			out.push(y);
			y -= i === zoom || i === zoom - 1 ? 14 : gap;
		}
		return out;
	});
	const topY = $derived((ys[layers - 1] ?? 60) - 58);
</script>

<div class="ls" data-anchor={anchor}>
	<svg
		viewBox="0 {topY - 6} {W} {H - topY + 10}"
		width="100%"
		role="img"
		aria-label="A stack of {layers} transformer layers; information flows from the token vectors at the bottom up to the next-token prediction at the top."
	>
		<defs>
			<marker
				id="ls-arrow"
				viewBox="0 0 10 10"
				refX="8"
				refY="5"
				markerWidth="7"
				markerHeight="7"
				orient="auto-start-reverse"
			>
				<path d="M0,0 L10,5 L0,10 z" class="ah" />
			</marker>
		</defs>

		<!-- input and output -->
		<rect class="io" x={x0} y={inputY} width={bw} height="40" rx="8" />
		<text class="iot" x={x0 + bw / 2} y={inputY + 26} text-anchor="middle">
			Token vectors (one per token)
		</text>
		<rect class="io out" x={x0} y={topY} width={bw} height="40" rx="8" />
		<text class="iot" x={x0 + bw / 2} y={topY + 26} text-anchor="middle">Next-token prediction</text>

		<!-- the main flow arrow -->
		<line
			class="flow"
			x1={x0 - 50}
			y1={inputY + 30}
			x2={x0 - 50}
			y2={topY + 10}
			marker-end="url(#ls-arrow)"
		/>
		<text
			class="flowt"
			transform="translate({x0 - 66} {(inputY + topY) / 2}) rotate(-90)"
			text-anchor="middle"
		>
			information flows up through all {layers} layers
		</text>
		<line
			class="link"
			x1={x0 + bw / 2}
			y1={inputY}
			x2={x0 + bw / 2}
			y2={inputY - 16}
			marker-end="url(#ls-arrow)"
		/>
		<line
			class="link"
			x1={x0 + bw / 2}
			y1={(ys[layers - 1] ?? 0) - 2}
			x2={x0 + bw / 2}
			y2={topY + 42}
			marker-end="url(#ls-arrow)"
		/>

		{#each ys as y, i (i)}
			{#if i === zoom}
				<g class="zoom" style="--d:{i * 35}ms">
					<rect class="zb" x={x0} {y} width={bw} height={big} rx="10" />
					<text class="zl" x={x0 + bw + 14} y={y + 20}>layer {i}</text>
					<!-- attention (lower) then feed-forward (upper) -->
					<rect class="blk att" x={x0 + 24} y={y + 84} width={bw - 48} height="52" rx="8" />
					<text class="bt" x={x0 + 40} y={y + 108}>Attention</text>
					<text class="bs" x={x0 + 40} y={y + 127}>
						tokens exchange information · the KV-cache lives here
					</text>
					<rect class="blk ffn" x={x0 + 24} y={y + 14} width={bw - 48} height="44" rx="8" />
					<text class="bt" x={x0 + 40} y={y + 36}>Feed-forward</text>
					<text class="bs" x={x0 + 40} y={y + 52}>each token on its own</text>
					<line
						class="link"
						x1={x0 + bw / 2}
						y1={y + big + 12}
						x2={x0 + bw / 2}
						y2={y + 138}
						marker-end="url(#ls-arrow)"
					/>
					<line
						class="link"
						x1={x0 + bw / 2}
						y1={y + 84}
						x2={x0 + bw / 2}
						y2={y + 60}
						marker-end="url(#ls-arrow)"
					/>
					<line
						class="link"
						x1={x0 + bw / 2}
						y1={y + 14}
						x2={x0 + bw / 2}
						y2={y - 10}
						marker-end="url(#ls-arrow)"
					/>
				</g>
			{:else}
				<rect class="thin" x={x0} {y} width={bw} height={thin} rx="3" style="--d:{i * 35}ms" />
				{#if i === 0 || i === layers - 1}
					<text class="lab" x={x0 + bw + 14} y={y + 9}>layer {i}</text>
				{/if}
			{/if}
		{/each}
	</svg>
</div>

<style>
	.ls {
		min-width: 0;
	}
	svg {
		display: block;
		max-width: 760px;
		max-height: var(--viz-max-h);
		margin: 0 auto;
	}
	text {
		fill: var(--text-muted);
		font-size: 18px;
	}
	.io {
		fill: var(--surface-2);
		stroke: var(--border-strong);
	}
	.io.out {
		fill: color-mix(in srgb, var(--c-green) 14%, var(--surface));
	}
	.iot {
		fill: var(--text);
		font-weight: 600;
	}
	.thin {
		fill: var(--surface-3);
		animation: rise 450ms var(--ease) both;
		animation-delay: var(--d);
	}
	.zoom {
		animation: rise 500ms var(--ease) both;
		animation-delay: var(--d);
	}
	.zb {
		fill: var(--surface);
		stroke: var(--c-blue);
		stroke-width: 2;
	}
	.blk.att {
		fill: color-mix(in srgb, var(--c-blue) 16%, var(--surface));
	}
	.blk.ffn {
		fill: var(--surface-2);
	}
	.bt {
		fill: var(--text);
		font-weight: 650;
		font-size: 19px;
	}
	.bs {
		font-size: 15px;
	}
	.zl,
	.lab {
		font-size: 16px;
		fill: var(--text-faint);
	}
	.zl {
		font-weight: 650;
		fill: var(--text-muted);
	}
	.flow {
		stroke: var(--c-blue);
		stroke-width: 3;
		stroke-dasharray: 1000;
		stroke-dashoffset: 1000;
		animation: draw 1.6s var(--ease) 0.6s forwards;
	}
	.flowt {
		font-size: 16px;
		fill: var(--c-blue);
		font-weight: 600;
	}
	.link {
		stroke: var(--text-muted);
		stroke-width: 2;
	}
	.ah {
		fill: currentColor;
		color: var(--text-muted);
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(10px);
		}
	}
	@keyframes draw {
		to {
			stroke-dashoffset: 0;
		}
	}
</style>
