<!--
  Replay of a recorded batching schedule (§8.5): lanes = batch slots, time → right. Prefill, decode, padding
  (hatched) and idle slots are separated by fill pattern as well as color. A playhead sweeps the real timeline.
-->
<script lang="ts">
	import type { TimelineRequest } from '$lib/data/types';

	interface Props {
		requests: TimelineRequest[];
		technique: string;
		lanes: number;
		makespan: number;
		/** 0..1 playhead position. */
		progress: number;
		anchor?: string;
	}
	let { requests, technique, lanes, makespan, progress, anchor }: Props = $props();
	let width = $state(640);
	const left = 56;
	const laneH = 30;
	const padded = $derived(technique === 'static' || technique === 'dynamic');
	const now = $derived(progress * makespan);
	const X = (t: number) => left + (t / makespan) * (width - left - 8);

	interface Bar {
		r: TimelineRequest;
		lane: number;
		start: number;
		ft: number;
		done: number;
		end: number;
	}
	const bars = $derived.by((): Bar[] => {
		const out: Bar[] = [];
		if (technique === 'continuous') {
			const free = Array(lanes).fill(0);
			for (const r of [...requests]
				.filter((q) => q.first_token != null)
				.sort((a, b) => a.first_token! - b.first_token!)) {
				const start = Math.max(r.dispatch ?? r.arrival, 0);
				let lane = free.findIndex((f) => f <= r.first_token! - 1e-6);
				if (lane < 0) lane = free.indexOf(Math.min(...free));
				free[lane] = r.own_done ?? r.first_token!;
				out.push({
					r,
					lane,
					start,
					ft: r.first_token!,
					done: r.own_done ?? r.first_token!,
					end: r.own_done ?? r.first_token!
				});
			}
		} else {
			// eslint-disable-next-line svelte/prefer-svelte-reactivity -- local to this derived computation
			const byBatch = new Map<number, TimelineRequest[]>();
			for (const r of requests)
				if (r.batch != null) byBatch.set(r.batch, [...(byBatch.get(r.batch) ?? []), r]);
			for (const rs of byBatch.values()) {
				const end = Math.max(
					...rs.map((q) => q.delivered ?? q.own_done ?? 0),
					...rs.map((q) => q.own_done ?? 0)
				);
				rs.forEach((r, i) =>
					out.push({
						r,
						lane: i % lanes,
						start: r.dispatch ?? r.arrival,
						ft: r.first_token ?? r.dispatch ?? 0,
						done: r.own_done ?? end,
						end
					})
				);
			}
		}
		return out;
	});
	const queued = $derived(requests.filter((r) => r.arrival <= now && (r.dispatch ?? Infinity) > now).length);
	const active = $derived(bars.filter((b) => b.start <= now && b.end > now).length);
</script>

<div class="gantt" bind:clientWidth={width} data-anchor={anchor}>
	<div class="hud">
		<span>t = <strong>{now.toFixed(1)} s</strong> / {makespan.toFixed(1)} s</span>
		<span>waiting in queue: <strong>{queued}</strong></span>
		<span>slots busy: <strong>{active}</strong> / {lanes}</span>
	</div>
	<svg
		{width}
		height={lanes * laneH + 34}
		role="img"
		aria-label="Schedule of {requests.length} requests over {lanes} slots using {technique} batching"
	>
		<defs>
			<pattern
				id="hatch-pad"
				width="6"
				height="6"
				patternUnits="userSpaceOnUse"
				patternTransform="rotate(45)"
			>
				<rect width="6" height="6" fill="color-mix(in srgb, var(--waste) 25%, var(--surface))" /><line
					x1="0"
					y1="0"
					x2="0"
					y2="6"
					stroke="var(--waste)"
					stroke-width="2.4"
				/>
			</pattern>
			<pattern
				id="hatch-idle"
				width="6"
				height="6"
				patternUnits="userSpaceOnUse"
				patternTransform="rotate(45)"
			>
				<rect width="6" height="6" fill="var(--surface-2)" /><line
					x1="0"
					y1="0"
					x2="0"
					y2="6"
					stroke="var(--border-strong)"
					stroke-width="1.5"
				/>
			</pattern>
		</defs>
		{#each Array(lanes) as _, l (l)}
			<text x={left - 8} y={l * laneH + laneH * 0.7} text-anchor="end">slot {l + 1}</text>
			<line class="lane" x1={left} x2={width - 8} y1={(l + 1) * laneH} y2={(l + 1) * laneH} />
		{/each}
		{#each bars as b (b.r.i)}
			{#if b.start <= now}
				{@const y = b.lane * laneH + 3}
				{@const h = laneH - 6}
				{@const clip = (t: number) => Math.min(t, now)}
				<rect class="pre" x={X(b.start)} {y} width={Math.max(0, X(clip(b.ft)) - X(b.start))} height={h} />
				{#if now > b.ft}<rect
						class="dec"
						x={X(b.ft)}
						{y}
						width={Math.max(0, X(clip(b.done)) - X(b.ft))}
						height={h}
					/>{/if}
				{#if now > b.done && b.end > b.done + 1e-3}
					<rect
						x={X(b.done)}
						{y}
						width={Math.max(0, X(clip(b.end)) - X(b.done))}
						height={h}
						fill={padded ? 'url(#hatch-pad)' : 'url(#hatch-idle)'}
					/>
				{/if}
			{/if}
		{/each}
		{#each requests.filter((r) => r.arrival <= now) as r (r.i)}
			<path class="arr" d="M{X(r.arrival)},{lanes * laneH + 6} l-3,6 h6 z" />
		{/each}
		<line class="playhead" x1={X(now)} x2={X(now)} y1="0" y2={lanes * laneH + 14} />
		<text x={left} y={lanes * laneH + 28} class="ax">▲ request arrives</text>
	</svg>
	<ul class="legend">
		<li><span class="sw pre"></span>Prefill (prompt)</li>
		<li><span class="sw dec"></span>Decode (useful tokens)</li>
		{#if padded}<li><span class="sw pad"></span>Padding: computed but useless</li>{/if}
		{#if technique === 'ragged'}<li><span class="sw idle"></span>Slot idle until the batch ends</li>{/if}
	</ul>
</div>

<style>
	.gantt {
		display: grid;
		gap: 0.3rem;
		min-width: 0;
	}
	.hud {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem 1.2rem;
		font-size: var(--fs-xs);
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
	}
	svg {
		display: block;
	}
	text {
		font-size: 12px;
		fill: var(--text-faint);
	}
	.lane {
		stroke: var(--border);
	}
	.pre {
		fill: var(--c-orange);
	}
	.dec {
		fill: var(--c-blue);
	}
	.arr {
		fill: var(--text-muted);
	}
	.playhead {
		stroke: var(--text);
		stroke-width: 1.5;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem 1rem;
		margin: 0;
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
	.sw {
		width: 14px;
		height: 10px;
		border-radius: 2px;
	}
	.sw.pre {
		background: var(--c-orange);
	}
	.sw.dec {
		background: var(--c-blue);
	}
	.sw.pad {
		background: repeating-linear-gradient(
			45deg,
			var(--waste) 0 2px,
			color-mix(in srgb, var(--waste) 25%, var(--surface)) 2px 5px
		);
	}
	.sw.idle {
		background: repeating-linear-gradient(45deg, var(--border-strong) 0 1.5px, var(--surface-2) 1.5px 5px);
	}
</style>
