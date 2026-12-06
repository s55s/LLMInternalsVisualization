<!--
  Latency vs. memory trade-off panel (§8.0): x = memory, y = latency. Each series is a path through labelled
  configurations; the selected point is emphasized. Provenance styling as in LineChart.
-->
<script lang="ts">
	import { fmtBytes } from '$lib/data/helpers';
	import type { Provenance } from '$lib/player/types';
	import { scaleLinear, scaleLog } from 'd3-scale';

	export interface TradeoffPoint {
		id: string;
		label: string;
		memory: number;
		latency: number;
		lo?: number | null;
		hi?: number | null;
		/** Third channel (e.g. quality) shown as marker size AND in the label. */
		size?: number;
	}
	export interface TradeoffSeries {
		id: string;
		label: string;
		color: string;
		provenance: Provenance;
		points: TradeoffPoint[];
		connect?: boolean;
	}
	interface Props {
		series: TradeoffSeries[];
		latencyLabel: string;
		latencyFormat: (v: number) => string;
		selected?: string | null;
		logX?: boolean;
		logY?: boolean;
		height?: number;
		anchor?: string;
		ariaLabel: string;
		onSelect?: (id: string) => void;
	}
	let {
		series,
		latencyLabel,
		latencyFormat,
		selected = null,
		logX = false,
		logY = false,
		height = 340,
		anchor,
		ariaLabel,
		onSelect
	}: Props = $props();

	let width = $state(560);
	const m = { top: 16, right: 20, bottom: 46, left: 64 };
	const pts = $derived(series.flatMap((s) => s.points));
	const xmax = $derived(Math.max(...pts.map((p) => p.memory), 1) * 1.1);
	const xmin = $derived(logX ? Math.min(...pts.map((p) => p.memory)) * 0.8 : 0);
	const ymax = $derived(Math.max(...pts.map((p) => p.hi ?? p.latency), 1e-6) * 1.12);
	const ymin = $derived(logY ? Math.min(...pts.map((p) => p.lo ?? p.latency)) * 0.8 : 0);
	const x = $derived(
		(logX ? scaleLog() : scaleLinear())
			.domain([xmin, xmax])
			.range([m.left, Math.max(m.left + 10, width - m.right)])
	);
	const y = $derived(
		(logY ? scaleLog() : scaleLinear())
			.domain([ymin, ymax])
			.nice()
			.range([height - m.bottom, m.top])
	);
	const sizes = $derived(pts.map((p) => p.size).filter((v): v is number => v != null));
	const r = (p: TradeoffPoint) =>
		p.size == null || !sizes.length
			? 5
			: 4 + 6 * ((p.size - Math.min(...sizes)) / Math.max(1e-9, Math.max(...sizes) - Math.min(...sizes)));
</script>

<div class="wrap" bind:clientWidth={width} data-anchor={anchor}>
	<svg class="chart" {width} {height} role="img" aria-label={ariaLabel}>
		<g class="grid">
			{#each y.ticks(5) as t (t)}<line x1={m.left} x2={width - m.right} y1={y(t)} y2={y(t)} />{/each}
		</g>
		<g class="axis">
			<line x1={m.left} x2={width - m.right} y1={height - m.bottom} y2={height - m.bottom} />
			{#each x.ticks(5) as t (t)}<text x={x(t)} y={height - m.bottom + 16} text-anchor="middle">
					{fmtBytes(t, 1)}
				</text>{/each}
			{#each y.ticks(5) as t (t)}<text x={m.left - 8} y={y(t) + 4} text-anchor="end">
					{latencyFormat(t)}
				</text>{/each}
			<text class="label" x={(m.left + width - m.right) / 2} y={height - 6} text-anchor="middle">
				Memory →
			</text>
			<text
				class="label"
				transform="translate(14 {(m.top + height - m.bottom) / 2}) rotate(-90)"
				text-anchor="middle"
			>
				{latencyLabel} →
			</text>
		</g>
		<text class="better" x={m.left + 8} y={height - m.bottom - 8}>↙ better on both</text>
		{#each series as s (s.id)}
			<g class="s {s.provenance}" style="--c:{s.color}">
				{#if s.connect !== false && s.points.length > 1}
					<path class="ln" d={'M' + s.points.map((p) => `${x(p.memory)},${y(p.latency)}`).join('L')} />
				{/if}
				{#each s.points as p (p.id)}
					{@const sel = selected === p.id}
					{#if p.lo != null && p.hi != null}
						<line class="err" x1={x(p.memory)} x2={x(p.memory)} y1={y(p.lo)} y2={y(p.hi)} />
					{/if}
					{@const label = `${s.label} ${p.label}: ${fmtBytes(p.memory)}, ${latencyFormat(p.latency)}`}
					{#if onSelect}
						<g
							class="pt"
							class:sel
							transform="translate({x(p.memory)} {y(p.latency)})"
							role="button"
							tabindex="0"
							aria-label={label}
							onclick={() => onSelect(p.id)}
							onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect(p.id)}
						>
							<circle r={r(p) + (sel ? 2 : 0)} />
							<text x={r(p) + 5} y="4">{p.label}</text>
						</g>
					{:else}
						<g class="pt" class:sel transform="translate({x(p.memory)} {y(p.latency)})" aria-label={label}>
							<circle r={r(p) + (sel ? 2 : 0)} />
							<text x={r(p) + 5} y="4">{p.label}</text>
						</g>
					{/if}
				{/each}
			</g>
		{/each}
	</svg>
</div>

<style>
	.wrap {
		width: 100%;
		min-width: 0;
	}
	svg {
		display: block;
		overflow: visible;
	}
	.label {
		fill: var(--text-muted);
		font-size: 14px;
		font-weight: 550;
	}
	.better {
		font-size: 13px;
		fill: var(--text-faint);
	}
	.ln {
		fill: none;
		stroke: var(--c);
		stroke-width: 1.6;
		opacity: 0.6;
	}
	.inferred .ln {
		stroke-dasharray: 6 4;
	}
	.err {
		stroke: var(--c);
		opacity: 0.5;
	}
	.pt circle {
		fill: var(--c);
		stroke: var(--surface);
		stroke-width: 1.5;
		transition: r var(--dur) var(--ease);
	}
	.inferred .pt circle {
		fill: var(--surface);
		stroke: var(--c);
		stroke-width: 2;
	}
	.pt text {
		font-size: 13.5px;
		fill: var(--text-muted);
	}
	.pt.sel circle {
		stroke: var(--text);
		stroke-width: 2;
	}
	.pt.sel text {
		fill: var(--text);
		font-weight: 650;
	}
	.pt[role='button'] {
		cursor: pointer;
	}
	.pt:focus-visible {
		outline: none;
	}
	.pt:focus-visible circle {
		stroke: var(--focus-ring);
		stroke-width: 3;
	}
</style>
