<!--
  How a quantized weight block is used in a dot product (§8.3 beat 4), row by row:
    stored 4-bit integer → × block scale → weight → × activation → added to the running sum.
  Integers and scale are the real Q4_0 values of one block; the activations are example values.
-->
<script lang="ts">
	interface Props {
		ints: number[];
		scale: number;
		activations: number[];
		/** Rows shown (first k of the block). */
		rows?: number;
		/** 0..1 */
		progress: number;
		anchor?: string;
	}
	let { ints, scale, activations, rows = 8, progress, anchor }: Props = $props();
	const k = $derived(Math.min(rows, ints.length, activations.length));
	const done = $derived(Math.min(k, Math.floor(progress * (k + 1))));
	const products = $derived(Array.from({ length: k }, (_, i) => ints[i] * scale * activations[i]));
	const partial = $derived(products.slice(0, done).reduce((a, b) => a + b, 0));
	const fmt = (v: number) => (Math.abs(v) < 1e-3 && v !== 0 ? v.toExponential(2) : v.toFixed(4));
</script>

<div class="dq" data-anchor={anchor}>
	<div class="hdr">
		<span>stored int4</span><span></span><span>scale</span><span></span><span>weight</span><span></span><span>
			activation
		</span><span></span><span>product</span>
	</div>
	{#each Array(k) as _, i (i)}
		<div class="r" class:on={i < done} class:cur={i === done - 1}>
			<span class="int">{ints[i]}</span><span class="op">×</span>
			<span class="sc">{scale.toExponential(2)}</span><span class="op">=</span>
			<span class="w">{fmt(ints[i] * scale)}</span><span class="op">×</span>
			<span class="a">{activations[i].toFixed(3)}</span><span class="op">=</span>
			<span class="p">{fmt(products[i])}</span>
		</div>
	{/each}
	<div class="sum">
		<span>running sum (first {done} of {ints.length} weights in this block)</span>
		<strong>{fmt(partial)}</strong>
	</div>
</div>

<style>
	.dq {
		display: grid;
		gap: 4px;
		font-variant-numeric: tabular-nums;
		overflow-x: auto;
	}
	.hdr,
	.r {
		display: grid;
		grid-template-columns: 5rem 1.5rem 6.5rem 1.5rem 6.5rem 1.5rem 6rem 1.5rem 7rem;
		align-items: center;
		gap: 0.2rem;
		min-width: 620px;
	}
	.hdr {
		font-size: var(--fs-sm);
		color: var(--text-faint);
		font-weight: 600;
	}
	.r {
		padding: 0.3rem 0.4rem;
		border-radius: 8px;
		font-family: var(--font-mono);
		font-size: 1.05rem;
		opacity: 0.25;
		transition:
			opacity 250ms var(--ease),
			background-color 250ms var(--ease);
	}
	.r.on {
		opacity: 1;
	}
	.r.cur {
		background: color-mix(in srgb, var(--c-blue) 12%, var(--surface));
	}
	.int {
		padding: 0.1rem 0.4rem;
		border-radius: 6px;
		background: var(--c-green);
		color: var(--bg);
		text-align: center;
		font-weight: 700;
	}
	.sc {
		color: var(--c-orange);
		font-weight: 600;
	}
	.op {
		color: var(--text-faint);
		text-align: center;
	}
	.p {
		font-weight: 600;
	}
	.sum {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 1rem;
		margin-top: 0.4rem;
		padding: 0.6rem 0.8rem;
		border-radius: 8px;
		background: var(--surface-2);
		min-width: 620px;
	}
	.sum strong {
		font-size: 1.4rem;
		font-family: var(--font-mono);
	}
</style>
