<!-- Stacked memory bar: segments with byte labels; patterns distinguish segments without relying on color. -->
<script lang="ts">
	import { fmtBytes } from '$lib/data/helpers';

	export interface Segment {
		id: string;
		label: string;
		bytes: number;
		color: string;
		pattern?: 'solid' | 'hatch' | 'dots';
		anchor?: string;
	}
	interface Props {
		segments: Segment[];
		/** Scale reference: bytes that correspond to the full width (defaults to the sum). */
		max?: number;
		label?: string;
		height?: number;
	}
	let { segments, max, label, height = 44 }: Props = $props();
	const total = $derived(segments.reduce((s, x) => s + Math.max(0, x.bytes), 0));
	const scale = $derived(max ?? total);
</script>

<div class="mb">
	{#if label}<div class="lbl"><span>{label}</span><span class="tot">{fmtBytes(total)}</span></div>{/if}
	<div
		class="bar"
		style="height:{height}px"
		role="img"
		aria-label={`${label ?? 'Memory'}: ${segments.map((s) => `${s.label} ${fmtBytes(s.bytes)}`).join(', ')}`}
	>
		{#each segments as s (s.id)}
			{#if s.bytes > 0}
				<div
					class="seg {s.pattern ?? 'solid'}"
					data-anchor={s.anchor}
					style="width:{(s.bytes / scale) * 100}%; --c:{s.color}"
					title="{s.label}: {fmtBytes(s.bytes)}"
				></div>
			{/if}
		{/each}
	</div>
	<ul class="keys">
		{#each segments as s (s.id)}
			{#if s.bytes > 0}
				<li>
					<span class="sw {s.pattern ?? 'solid'}" style="--c:{s.color}"></span>{s.label}
					<span class="b">{fmtBytes(s.bytes)}</span>
				</li>
			{/if}
		{/each}
	</ul>
</div>

<style>
	.mb {
		display: grid;
		gap: 0.35rem;
	}
	.lbl {
		display: flex;
		justify-content: space-between;
		font-size: var(--fs-sm);
		font-weight: 600;
	}
	.tot {
		font-variant-numeric: tabular-nums;
		color: var(--text-muted);
		font-weight: 500;
	}
	.bar {
		display: flex;
		width: 100%;
		border-radius: 8px;
		overflow: hidden;
		background: var(--surface-2);
		border: 1px solid var(--border);
	}
	/* the bar clips its segments (rounded ends), so a highlighted one draws its outline just inside its edge */
	.bar .seg:global(.is-focus) {
		outline-offset: -3px;
	}
	.seg {
		height: 100%;
		background: var(--c);
		transition: width 600ms var(--ease);
		border-right: 2px solid var(--surface);
	}
	.seg.hatch,
	.sw.hatch {
		background: repeating-linear-gradient(
			135deg,
			var(--c) 0 5px,
			color-mix(in srgb, var(--c) 45%, var(--surface)) 5px 9px
		);
	}
	.seg.dots,
	.sw.dots {
		background:
			radial-gradient(circle, color-mix(in srgb, var(--surface) 70%, transparent) 1.2px, transparent 1.6px) 0
				0 / 6px 6px,
			var(--c);
	}
	.keys {
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem 0.9rem;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--fs-sm);
		color: var(--text-muted);
	}
	.keys li {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
	}
	.sw {
		width: 12px;
		height: 12px;
		border-radius: 3px;
		background: var(--c);
	}
	.b {
		font-variant-numeric: tabular-nums;
		color: var(--text);
	}
</style>
