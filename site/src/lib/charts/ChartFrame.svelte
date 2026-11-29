<!-- Chart container: title, legend (line style + marker + label, never color alone), badges and a data table toggle. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ChartSeries } from './types';

	interface Props {
		title: string;
		series: ChartSeries[];
		xLabel: string;
		yLabel: string;
		xFormat?: (v: number) => string;
		yFormat?: (v: number) => string;
		badges?: Snippet;
		children: Snippet;
		caption?: string;
	}
	let {
		title,
		series,
		xLabel,
		yLabel,
		xFormat = String,
		yFormat = String,
		badges,
		children,
		caption
	}: Props = $props();
	let showTable = $state(false);
	const xsAll = $derived([...new Set(series.flatMap((s) => s.points.map((p) => p.x)))].sort((a, b) => a - b));
</script>

<figure class="frame">
	<figcaption class="head">
		<span class="title">{title}</span>
		<span class="badges">{@render badges?.()}</span>
	</figcaption>
	<ul class="legend">
		{#each series as s (s.id)}
			<li class:muted={s.muted}>
				<svg width="26" height="12" aria-hidden="true">
					<line
						x1="1"
						x2="25"
						y1="6"
						y2="6"
						stroke={s.color}
						stroke-width={s.provenance === 'computed' ? 1.4 : 2.2}
						stroke-dasharray={s.provenance === 'inferred' ? '5 3' : undefined}
					/>
					<circle
						cx="13"
						cy="6"
						r="3"
						fill={s.provenance === 'inferred' ? 'var(--surface)' : s.color}
						stroke={s.color}
					/>
				</svg>
				{s.label}
			</li>
		{/each}
	</ul>
	{#if showTable}
		<div class="table-wrap">
			<table>
				<thead>
					<tr>
						<th scope="col">{xLabel}</th>{#each series as s (s.id)}<th scope="col">{s.label}</th>{/each}
					</tr>
				</thead>
				<tbody>
					{#each xsAll as xv (xv)}
						<tr>
							<th scope="row">{xFormat(xv)}</th>
							{#each series as s (s.id)}
								{@const p = s.points.find((q) => q.x === xv)}
								<td>{p ? (p.y != null ? yFormat(p.y) : (p.status ?? '–')) : '–'}</td>
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
			<p class="unit">Values: {yLabel}. Median of repeated runs.</p>
		</div>
	{:else}
		{@render children()}
	{/if}
	<div class="foot">
		{#if caption}<span class="caption">{caption}</span>{/if}
		<button
			class="btn ghost small"
			type="button"
			aria-pressed={showTable}
			onclick={() => (showTable = !showTable)}
		>
			{showTable ? 'Show chart' : 'View data as table'}
		</button>
	</div>
</figure>

<style>
	.frame {
		margin: 0;
		padding: 0.85rem 0.9rem 0.5rem;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
		min-width: 0;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.4rem;
		margin-bottom: 0.25rem;
	}
	.title {
		font-weight: 600;
		font-size: var(--fs-sm);
	}
	.badges {
		display: inline-flex;
		gap: 0.3rem;
		flex-wrap: wrap;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.9rem;
		margin: 0 0 0.35rem;
		padding: 0;
		list-style: none;
		font-size: var(--fs-xs);
		color: var(--text-muted);
	}
	.legend li {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
	}
	.legend li.muted {
		opacity: 0.5;
	}
	.foot {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
		margin-top: 0.15rem;
	}
	.caption {
		font-size: var(--fs-xs);
		color: var(--text-faint);
	}
	.small {
		min-height: 28px;
		padding: 0.1em 0.5em;
		font-size: var(--fs-xs);
		margin-left: auto;
	}
	.table-wrap {
		overflow-x: auto;
		max-height: 320px;
	}
	table {
		border-collapse: collapse;
		font-size: var(--fs-xs);
		width: 100%;
	}
	th,
	td {
		padding: 0.3rem 0.5rem;
		border-bottom: 1px solid var(--border);
		text-align: right;
		white-space: nowrap;
	}
	thead th {
		position: sticky;
		top: 0;
		background: var(--surface);
	}
	.unit {
		font-size: var(--fs-xs);
		color: var(--text-faint);
		margin: 0.4rem 0 0;
	}
</style>
