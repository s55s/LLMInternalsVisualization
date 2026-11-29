<!--
  Responsive SVG line chart with provenance styling (§3): Measured = solid + filled markers,
  Computed = thin solid + diamonds, Inferred = dashed + hollow markers. IQR shown as a band.
-->
<script lang="ts">
	import { scaleLinear, scaleLog } from 'd3-scale';
	import { line as d3line, area as d3area } from 'd3-shape';
	import type { ChartSeries } from './types';

	interface Props {
		series: ChartSeries[];
		xLabel: string;
		yLabel: string;
		xLog?: boolean;
		yLog?: boolean;
		xFormat?: (v: number) => string;
		yFormat?: (v: number) => string;
		height?: number;
		yMin?: number;
		yMax?: number;
		xTicks?: number[];
		anchor?: string;
		/** Highlight a single x position (e.g. current slider value). */
		highlightX?: number | null;
		/** Log axis tick base: 2 for bytes (KiB/MiB/GiB), 10 otherwise. */
		yBase?: 2 | 10;
		ariaLabel: string;
	}
	let {
		series,
		xLabel,
		yLabel,
		xLog = false,
		yLog = false,
		xFormat = (v) => String(v),
		yFormat = (v) => String(v),
		height = 260,
		yMin,
		yMax,
		xTicks,
		anchor,
		highlightX = null,
		yBase = 10,
		ariaLabel
	}: Props = $props();

	let width = $state(560);
	const m = { top: 14, right: 16, bottom: 44, left: 72 };

	const allPts = $derived(series.flatMap((s) => s.points));
	const xs = $derived(allPts.map((p) => p.x));
	const ys = $derived(
		allPts
			.flatMap((p) => [p.y, p.hi ?? null, p.lo ?? null])
			.filter((v): v is number => v != null && Number.isFinite(v))
	);

	const xDomain = $derived<[number, number]>(
		xs.length
			? Math.min(...xs) === Math.max(...xs)
				? [Math.min(...xs) / 2, Math.max(...xs) * 2]
				: [Math.min(...xs), Math.max(...xs)]
			: [1, 2]
	);
	const yDomain = $derived<[number, number]>([
		yMin ?? (yLog ? Math.max(1e-9, Math.min(...ys)) * 0.8 : 0),
		yMax ?? (ys.length ? Math.max(...ys) * 1.08 : 1)
	]);

	const x = $derived(
		(xLog ? scaleLog().base(2) : scaleLinear())
			.domain(xDomain)
			.range([m.left, Math.max(m.left + 10, width - m.right)])
	);
	const y = $derived(
		(yLog ? scaleLog() : scaleLinear())
			.domain(yDomain)
			.nice()
			.range([height - m.bottom, m.top])
	);

	const xt = $derived(xTicks ?? (xLog ? pow2Ticks(xDomain) : x.ticks(6)));
	const yt = $derived(yLog ? logTicks(y.domain() as [number, number]) : y.ticks(5));

	/** At most ~6 ticks on a log axis: powers of 10, or powers of 2 spaced evenly when the range is narrow. */
	function logTicks([a, b]: [number, number]): number[] {
		const p10: number[] = [];
		for (let e = Math.ceil(Math.log10(a)); e <= Math.floor(Math.log10(b)); e++) p10.push(10 ** e);
		if (yBase === 10 && p10.length >= 3) return p10.length > 6 ? p10.filter((_, i) => i % 2 === 0) : p10;
		const p2: number[] = [];
		for (let e = Math.ceil(Math.log2(a)); e <= Math.floor(Math.log2(b)); e++) p2.push(2 ** e);
		const step = Math.max(1, Math.ceil(p2.length / 6));
		return p2.filter((_, i) => i % step === 0);
	}

	function pow2Ticks([a, b]: [number, number]): number[] {
		const out: number[] = [];
		for (let v = 2 ** Math.floor(Math.log2(a)); v <= b * 1.0001; v *= 2) if (v >= a * 0.999) out.push(v);
		return out.length > 8 ? out.filter((_, i) => i % 2 === 0) : out;
	}

	function pathFor(s: ChartSeries): string {
		const gen = d3line<{ x: number; y: number }>()
			.x((p) => x(p.x))
			.y((p) => y(p.y));
		return gen(s.points.filter((p): p is { x: number; y: number } => p.y != null)) ?? '';
	}
	function bandFor(s: ChartSeries): string {
		const pts = s.points.filter((p) => p.y != null && p.lo != null && p.hi != null) as {
			x: number;
			lo: number;
			hi: number;
		}[];
		if (pts.length < 2) return '';
		return (
			d3area<{ x: number; lo: number; hi: number }>()
				.x((p) => x(p.x))
				.y0((p) => y(p.lo))
				.y1((p) => y(p.hi))(pts) ?? ''
		);
	}
	const markerPath: Record<string, string> = {
		circle: 'M0,-3.6A3.6,3.6 0 1,1 0,3.6A3.6,3.6 0 1,1 0,-3.6Z',
		square: 'M-3.2,-3.2H3.2V3.2H-3.2Z',
		triangle: 'M0,-4L3.8,3H-3.8Z',
		diamond: 'M0,-4.2L4.2,0L0,4.2L-4.2,0Z'
	};
</script>

<div class="chart-wrap" bind:clientWidth={width} data-anchor={anchor}>
	<svg class="chart" {width} {height} role="img" aria-label={ariaLabel}>
		<g class="grid">
			{#each yt as t (t)}
				<line x1={m.left} x2={width - m.right} y1={y(t)} y2={y(t)} />
			{/each}
		</g>
		<g class="axis">
			<line x1={m.left} x2={width - m.right} y1={height - m.bottom} y2={height - m.bottom} />
			{#each xt as t (t)}
				<text x={x(t)} y={height - m.bottom + 16} text-anchor="middle">{xFormat(t)}</text>
			{/each}
			{#each yt as t (t)}
				<text x={m.left - 8} y={y(t) + 4} text-anchor="end">{yFormat(t)}</text>
			{/each}
			<text class="label" x={(m.left + width - m.right) / 2} y={height - 6} text-anchor="middle">
				{xLabel}
			</text>
			<text
				class="label"
				transform="translate(11 {(m.top + height - m.bottom) / 2}) rotate(-90)"
				text-anchor="middle"
			>
				{yLabel}
			</text>
		</g>
		{#if highlightX != null}
			<line class="hl" x1={x(highlightX)} x2={x(highlightX)} y1={m.top} y2={height - m.bottom} />
		{/if}
		{#each series as s (s.id)}
			<g class="series {s.provenance}" class:muted={s.muted} style="--c:{s.color}">
				{#if s.provenance === 'measured'}<path class="band" d={bandFor(s)} />{/if}
				<path class="line" d={pathFor(s)} pathLength={s.provenance === 'inferred' ? undefined : 1} />
				{#each s.points as p, i (i)}
					{#if p.y != null}
						<path
							class="mk"
							d={markerPath[s.marker ?? (s.provenance === 'computed' ? 'diamond' : 'circle')]}
							transform="translate({x(p.x)} {y(p.y)})"
						/>
					{:else if p.status}
						<g class="fail" transform="translate({x(p.x)} {m.top + 8})">
							<path d="M-4,-4L4,4M4,-4L-4,4" />
							<text y="16" text-anchor="middle">{p.status === 'oom' ? 'did not fit' : p.status}</text>
						</g>
					{/if}
				{/each}
			</g>
		{/each}
	</svg>
</div>

<style>
	.chart-wrap {
		width: 100%;
		min-width: 0;
	}
	svg {
		display: block;
		overflow: visible;
	}
	.label {
		fill: var(--text-muted);
		font-size: 12px;
		font-weight: 550;
	}
	.hl {
		stroke: var(--text-faint);
		stroke-dasharray: 3 3;
	}
	.series .line {
		fill: none;
		stroke: var(--c);
		stroke-width: 2.2;
		stroke-linejoin: round;
		stroke-linecap: round;
		stroke-dasharray: 1;
		stroke-dashoffset: 0;
		animation: draw 700ms var(--ease);
	}
	.series .band {
		fill: var(--c);
		opacity: 0.14;
	}
	.series .mk {
		fill: var(--c);
		stroke: var(--surface);
		stroke-width: 1.2;
	}
	.series.computed .line {
		stroke-width: 1.4;
	}
	.series.inferred .line {
		stroke-dasharray: 6 4;
		animation: none;
	}
	.series.inferred .mk {
		fill: var(--surface);
		stroke: var(--c);
		stroke-width: 1.6;
	}
	.series.muted {
		opacity: 0.35;
	}
	.fail path {
		stroke: var(--c);
		stroke-width: 2;
	}
	.fail text {
		font-size: 10px;
		fill: var(--text-muted);
	}
	@keyframes draw {
		from {
			stroke-dashoffset: 1;
		}
	}
</style>
