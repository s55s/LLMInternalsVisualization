<!--
  Interval transformation (§8.3 beat 2): real weights as dots on a continuous number line; the integer grid
  (level = q × scale) appears and dots snap to their level as `snap` goes 0 → 1. Error ticks show the rounding error.
-->
<script lang="ts">
	interface Props {
		values: number[];
		dequant: number[];
		ints: number[];
		scale: number;
		qmin: number;
		qmax: number;
		/** 0 = original positions, 1 = snapped to the grid. */
		snap: number;
		/** Half-width of the displayed range. */
		range: number;
		/** Optional importance per value (side-quest): scales error tick thickness. */
		importance?: number[];
		anchor?: string;
		height?: number;
		ariaLabel: string;
	}
	let {
		values,
		dequant,
		ints,
		scale,
		qmin,
		qmax,
		snap,
		range,
		importance,
		anchor,
		height = 190,
		ariaLabel
	}: Props = $props();
	let width = $state(640);
	const pad = 24;
	const X = (v: number) => pad + ((v + range) / (2 * range)) * (width - 2 * pad);
	const levels = $derived.by(() => {
		const out: { q: number; x: number }[] = [];
		for (let q = qmin; q <= qmax; q++) {
			const v = q * scale;
			if (Math.abs(v) <= range * 1.0001) out.push({ q, x: X(v) });
		}
		return out;
	});
	const dense = $derived(levels.length > 40);
	const impMax = $derived(importance ? Math.max(...importance, 1e-12) : 1);
	const rowY = (i: number) => 60 + (i % 4) * 22;
</script>

<div class="nl" bind:clientWidth={width} data-anchor={anchor}>
	<svg {width} {height} role="img" aria-label={ariaLabel}>
		<!-- grid levels -->
		<g class="levels" style="opacity:{Math.min(1, snap * 2)}">
			{#each levels as l (l.q)}
				<line
					x1={l.x}
					x2={l.x}
					y1="34"
					y2={height - 30}
					class:major={!dense || l.q % 16 === 0 || l.q === qmin || l.q === qmax}
				/>
				{#if !dense}<text x={l.x} y="26" text-anchor="middle">{l.q}</text>{/if}
			{/each}
			{#if dense}
				{#each levels.filter((l) => l.q % 32 === 0 || l.q === qmin || l.q === qmax) as l (l.q)}
					<text x={l.x} y="26" text-anchor="middle">{l.q}</text>
				{/each}
			{/if}
		</g>
		<!-- axis -->
		<line class="axis" x1={pad} x2={width - pad} y1={height - 30} y2={height - 30} />
		<text class="ax" x={pad} y={height - 12}>{(-range).toFixed(4)}</text>
		<text class="ax" x={X(0)} y={height - 12} text-anchor="middle">0</text>
		<text class="ax" x={width - pad} y={height - 12} text-anchor="end">{range.toFixed(4)}</text>
		<!-- dots and error ticks -->
		{#each values as v, i (i)}
			{@const x = X(v + (dequant[i] - v) * snap)}
			{#if snap > 0.98 && Math.abs(dequant[i] - v) > 1e-9}
				<line
					class="err"
					x1={X(v)}
					x2={X(dequant[i])}
					y1={rowY(i)}
					y2={rowY(i)}
					style="stroke-width:{importance ? 1 + 5 * (importance[i] / impMax) : 2}"
				/>
			{/if}
			<circle cx={x} cy={rowY(i)} r="4.2" class:clip={ints[i] === qmin || ints[i] === qmax} />
		{/each}
	</svg>
	<div class="readout">
		<span>scale = <strong class="mono">{scale.toExponential(3)}</strong></span>
		<span>value ≈ integer × scale</span>
		<span class="leg"><span class="err-sw"></span> rounding error</span>
	</div>
</div>

<style>
	.nl {
		width: 100%;
		min-width: 0;
	}
	svg {
		display: block;
		overflow: visible;
	}
	.levels line {
		stroke: var(--border);
		stroke-width: 1;
	}
	.levels line.major {
		stroke: var(--border-strong);
	}
	.levels text,
	.ax {
		font-size: 12px;
		fill: var(--text-faint);
		font-family: var(--font-mono);
	}
	.axis {
		stroke: var(--text-faint);
	}
	circle {
		r: 6px;
		fill: var(--c-blue);
		stroke: var(--surface);
		stroke-width: 1.2;
	}
	circle.clip {
		fill: var(--c-orange);
	}
	.err {
		stroke: var(--c-vermillion);
		stroke-linecap: round;
	}
	.readout {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem 1.2rem;
		font-size: var(--fs-xs);
		color: var(--text-muted);
	}
	.mono {
		font-family: var(--font-mono);
	}
	.leg {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
	}
	.err-sw {
		width: 16px;
		height: 3px;
		background: var(--c-vermillion);
		border-radius: 2px;
	}
</style>
