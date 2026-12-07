<script lang="ts">
	import ChartFrame from '$lib/charts/ChartFrame.svelte';
	import LineChart from '$lib/charts/LineChart.svelte';
	import TradeoffChart, { type TradeoffSeries } from '$lib/charts/TradeoffChart.svelte';
	import type { ChartSeries } from '$lib/charts/types';
	import Provenance from '$lib/components/Provenance.svelte';
	import batchData from '$lib/data/batching.json';
	import { backendLabel, fmtBytes, fmtMs, fmtNum, fmtPct, med } from '$lib/data/helpers';
	import { backendsOf } from '$lib/data/select';
	import type { BatchingFile } from '$lib/data/types';
	import { gdur, startAnimation } from '$lib/player/motion';
	import { player } from '$lib/player/player.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import Gantt from '$lib/viz/Gantt.svelte';
	import { gsap } from 'gsap';
	import { fade } from 'svelte/transition';

	const BF = batchData as unknown as BatchingFile;
	const p = $derived(player.params);
	const view = $derived(String(p.view));
	const set = (k: string, v: unknown) => player.userInteracted({ [k]: v });
	const TECH = ['static', 'dynamic', 'ragged', 'continuous'] as const;
	const TCOLOR: Record<string, string> = {
		static: 'var(--c-vermillion)',
		dynamic: 'var(--c-orange)',
		ragged: 'var(--c-purple)',
		continuous: 'var(--c-blue)'
	};

	const be = $derived.by(() => {
		const all = backendsOf(BF);
		if (settings.hardware === 'cpu' && all.includes('cpu')) return 'cpu';
		return all.find((b) => b !== 'cpu') ?? all[0] ?? null;
	});
	const D = $derived(be ? BF.backends[be] : null);

	// ------------------------------------------------------------ why
	const variants = $derived([...new Set((D?.surface ?? []).map((s) => s.variant))]);
	const prompt0 = $derived(Math.min(...(D?.surface ?? []).map((s) => s.prompt)));
	const why = $derived.by((): ChartSeries[] => {
		const rows = (D?.surface ?? [])
			.filter((s) => s.variant === variants[0] && s.prompt === prompt0)
			.sort((a, b) => a.batch - b.batch);
		return [
			{
				id: 'total',
				label: 'Total tokens/s (all sequences)',
				provenance: 'measured',
				color: 'var(--c-blue)',
				points: rows.map((r) => ({ x: r.batch, y: med(r.decode_tps_total) }))
			},
			{
				id: 'per',
				label: 'Tokens/s per sequence',
				provenance: 'measured',
				color: 'var(--c-orange)',
				marker: 'square',
				points: rows.map((r) => ({ x: r.batch, y: med(r.decode_tps_per_seq) }))
			}
		];
	});

	// ------------------------------------------------------------ timelines
	const technique = $derived(String(p.technique));
	const timelines = $derived(D?.timelines ?? []);
	const loads = $derived([...new Set(timelines.map((t) => Number(t.key.load_factor)))].sort((a, b) => a - b));
	const tlLoad = $derived(
		loads.includes(Number(p.load)) ? Number(p.load) : (loads[Math.floor(loads.length / 2)] ?? 0)
	);
	const tl = $derived(
		timelines.find((t) => t.key.technique === technique && Number(t.key.load_factor) === tlLoad)
	);
	const anim = $state({ t: 1 });
	$effect(() => {
		if (view !== 'gantt' && view !== 'stream') return;
		void technique;
		anim.t = view === 'stream' ? 0 : 0;
		const tw = startAnimation(() => gsap.to(anim, { t: 1, duration: gdur(9), ease: 'none' }));
		return () => tw.kill();
	});
	const streamTl = $derived(timelines.find((t) => t.key.technique === 'continuous') ?? timelines[0]);
	const maxOut = $derived(Math.max(1, ...(streamTl?.requests ?? []).map((r) => r.out)));
	const maxPrompt = $derived(Math.max(1, ...(streamTl?.requests ?? []).map((r) => r.prompt)));
	const res = (t: string) =>
		(D?.replay ?? []).find(
			(r) =>
				r.technique === t &&
				r.batch === Number(tl?.key.batch) &&
				Number(r.load_factor) === tlLoad &&
				(t !== 'dynamic' || r.timeout_ms === Number(tl?.key.timeout_ms ?? r.timeout_ms))
		);

	// ------------------------------------------------------------ compare
	const batches = $derived([...new Set((D?.replay ?? []).map((r) => r.batch))].sort((a, b) => a - b));
	const bsel = $derived(batches.includes(Number(p.batch)) ? Number(p.batch) : (batches[0] ?? 0));
	const rloads = $derived(
		[...new Set((D?.replay ?? []).map((r) => Number(r.load_factor)))].sort((a, b) => a - b)
	);
	const lsel = $derived(
		rloads.includes(Number(p.load)) ? Number(p.load) : (rloads[Math.floor(rloads.length / 2)] ?? 0)
	);
	const cmpRows = $derived(
		TECH.flatMap((t) =>
			(D?.replay ?? []).filter((r) => r.technique === t && r.batch === bsel && Number(r.load_factor) === lsel)
		)
	);
	const kvpt = BF.kv_bytes_per_token ?? 0;
	const maxE2e = $derived(Math.max(1e-9, ...cmpRows.map((r) => (p95ms(r.e2e_s) ?? 0) / 1000)));
	const maxTp = $derived(Math.max(1e-9, ...cmpRows.map((r) => r.throughput_tps ?? 0)));

	// ------------------------------------------------------------ trade-off
	const metric = $derived(String(p.metric) === 'ttft' ? 'ttft' : 'e2e');
	const tradeoff = $derived(
		TECH.map((t): TradeoffSeries => ({
			id: t,
			label: t,
			color: TCOLOR[t],
			provenance: 'measured',
			connect: false,
			points: (D?.replay ?? [])
				.filter((r) => r.technique === t && r.batch === bsel && Number(r.load_factor) === lsel)
				.map((r) => {
					const s = metric === 'ttft' ? r.ttft_s : r.e2e_s;
					return {
						id: `${t}-${r.timeout_ms}`,
						label: t + (t === 'dynamic' ? ` ${r.timeout_ms} ms` : ''),
						memory: (r.kv_peak_reserved_tokens ?? 0) * kvpt,
						latency: p95ms(s) ?? 0
					};
				})
		}))
	);
	const runs = BF.runs;
	const cols = $derived(String(p.cols ?? 'latency'));
	/** p95 (falls back to the median) of a Stat in seconds, as milliseconds. */
	function p95ms(st: import('$lib/data/types').Stat): number | null {
		if (!('m' in st)) return null;
		return (st.p95 ?? st.m) * 1000;
	}
</script>

<div class="bt">
	{#if !D}
		<p class="fine">No batching data available.</p>
	{:else if view === 'why'}
		<div class="pane" in:fade data-anchor="chart-batch">
			<ChartFrame
				title="Decode throughput vs. batch size ({be ? backendLabel(be) : ''}, {variants[0]?.toUpperCase()})"
				series={why}
				xLabel="Sequences decoded together"
				yLabel="tokens/s"
				yFormat={(v) => fmtNum(v, 0)}
			>
				{#snippet badges()}<Provenance
						kind="measured"
						method="llama-batched-bench: {prompt0}-token prompts, 128 generated tokens per sequence; median of repetitions."
						{runs}
					/>{/snippet}
				<LineChart
					series={why}
					xLabel="Sequences decoded together (batch size)"
					yLabel="tokens/s"
					xLog
					yFormat={(v) => fmtNum(v, 0)}
					height={250}
					ariaLabel="Total and per-sequence decode throughput versus batch size"
				/>
			</ChartFrame>
		</div>
	{:else if view === 'stream'}
		<div class="pane" in:fade data-anchor="stream">
			{#if streamTl}
				<div class="cap">
					<strong>{streamTl.requests.length} requests replayed against the server</strong><Provenance
						kind="measured"
						method="Seeded synthetic trace: Poisson arrivals, log-uniform prompt and answer lengths, real WikiText tokens; replayed against llama-server."
						{runs}
					/>
				</div>
				<div class="reqs">
					{#each streamTl.requests.filter((r) => r.arrival <= anim.t * streamTl.makespan) as r (r.i)}
						<div class="req" in:fade={{ duration: 150 }}>
							<span class="rp" style="width:{(r.prompt / maxPrompt) * 60}%"></span><span
								class="ro"
								style="width:{(r.out / maxOut) * 40}%"
							></span>
						</div>
					{/each}
				</div>
				<ul class="legend">
					<li><span class="sw o"></span>prompt length</li>
					<li><span class="sw b"></span>answer length</li>
				</ul>
			{/if}
		</div>
	{:else if view === 'gantt'}
		<div class="pane" in:fade>
			{#if tl}
				<div class="cap">
					<strong>
						{technique} batching · batch size {tl.key.batch}{technique === 'dynamic' || technique === 'ragged'
							? ` · timeout ${tl.key.timeout_ms} ms`
							: ''} · load {tlLoad}× capacity
					</strong>
					<Provenance
						kind="measured"
						method="Real request timelines recorded while replaying the trace (time-lapse). Padding is emulated with real filler tokens and forced answer lengths."
						{runs}
					/>
				</div>
				<Gantt
					anchor="gantt"
					requests={tl.requests}
					{technique}
					lanes={Number(tl.key.batch)}
					makespan={tl.makespan}
					progress={anim.t}
				/>
				{@const r = res(technique)}
				{#if r}
					<div class="kpis">
						<span>TTFT p95 <strong>{fmtMs(p95ms(r.ttft_s))}</strong></span>
						<span>End-to-end p95 <strong>{fmtMs(p95ms(r.e2e_s))}</strong></span>
						<span>Throughput <strong>{fmtNum(r.throughput_tps, 0)} tok/s</strong></span>
						<span>Padding waste <strong>{fmtPct(r.waste_fraction)}</strong></span>
					</div>
				{/if}
			{:else}
				<p class="fine">No recorded timeline for this configuration.</p>
			{/if}
		</div>
	{:else if view === 'compare'}
		<div class="pane" in:fade data-anchor="compare">
			<div class="ctrl">
				<div class="seg" role="group" aria-label="Load" class:ghost={player.ghostControl === 'load'}>
					{#each rloads as l (l)}<button
							type="button"
							aria-pressed={lsel === l}
							onclick={() => set('load', l)}
						>
							load {l}×
						</button>{/each}
				</div>
				<div class="seg" role="group" aria-label="Batch size">
					{#each batches as b (b)}<button
							type="button"
							aria-pressed={bsel === b}
							onclick={() => set('batch', b)}
						>
							B = {b}
						</button>{/each}
				</div>
				<Provenance
					kind="measured"
					method="Replay of the same seeded trace for every technique; p95 over all requests; load is relative to the measured single-request capacity."
					{runs}
				/>
			</div>
			{#key cols}
				<table class="cmp" in:fade>
					<thead>
						<tr>
							<th>Technique</th>
							{#if cols === 'latency'}
								<th>Wait for first token (p95)</th><th>Whole answer (p95)</th>
							{:else}
								<th>Throughput</th><th>Padding waste</th><th>Peak KV memory</th>
							{/if}
						</tr>
					</thead>
					<tbody>
						{#each cmpRows as r, i (r.technique + r.timeout_ms)}
							<tr style="--d:{i * 250}ms">
								<th>
									<span class="dot" style="background:{TCOLOR[r.technique]}"
									></span>{r.technique[0].toUpperCase() + r.technique.slice(1)}{r.technique === 'dynamic'
										? ` (${r.timeout_ms} ms)`
										: ''}
								</th>
								{#if cols === 'latency'}
									<td>{fmtMs(p95ms(r.ttft_s))}</td>
									<td>
										<span class="mini">
											<span style="width:{((p95ms(r.e2e_s) ?? 0) / 1000 / maxE2e) * 100}%"></span>
										</span>
										{fmtMs(p95ms(r.e2e_s))}
									</td>
								{:else}
									<td>
										<span class="mini tp">
											<span style="width:{((r.throughput_tps ?? 0) / maxTp) * 100}%"></span>
										</span>
										{fmtNum(r.throughput_tps, 0)} tok/s
									</td>
									<td>{fmtPct(r.waste_fraction)}</td>
									<td>{fmtBytes((r.kv_peak_reserved_tokens ?? 0) * kvpt)}</td>
								{/if}
							</tr>
						{/each}
					</tbody>
				</table>
			{/key}
			<p class="fine">
				Peak KV memory is computed from the measured peak token count × {fmtBytes(kvpt)} per token (16-bit cache)
				<Provenance
					kind="computed"
					compact
					method="2 × layers × KV heads × head_dim × 2 bytes from the model config."
				/>.
			</p>
		</div>
	{:else if view === 'tradeoff'}
		<div class="pane" in:fade>
			<div class="ctrl">
				<div class="seg" role="group" aria-label="Latency metric">
					<button type="button" aria-pressed={metric === 'e2e'} onclick={() => set('metric', 'e2e')}>
						End-to-end p95
					</button>
					<button type="button" aria-pressed={metric === 'ttft'} onclick={() => set('metric', 'ttft')}>
						TTFT p95
					</button>
				</div>
				<span class="fine">load {lsel}× · B = {bsel}</span>
			</div>
			<ChartFrame title="Latency vs. KV memory per batching technique" series={[]} xLabel="" yLabel="">
				{#snippet badges()}<Provenance
						kind="measured"
						method="p95 latency from the replay; memory = peak reserved KV tokens × bytes per token."
						{runs}
					/>{/snippet}
				<TradeoffChart
					anchor="tradeoff"
					series={tradeoff}
					latencyLabel={metric === 'e2e' ? 'end-to-end p95' : 'TTFT p95'}
					latencyFormat={(v) => fmtMs(v)}
					ariaLabel="Latency versus memory for each batching technique"
				/>
			</ChartFrame>
		</div>
	{/if}
</div>

<style>
	.pane {
		display: grid;
		gap: 0.85rem;
		min-width: 0;
	}
	.cap {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 0.4rem;
		font-size: var(--fs-sm);
		text-transform: none;
	}
	.cap strong::first-letter {
		text-transform: uppercase;
	}
	.fine {
		margin: 0;
		font-size: var(--fs-xs);
		color: var(--text-faint);
	}
	.reqs {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(90px, 1fr));
		gap: 4px;
		max-height: 300px;
		overflow: hidden;
	}
	.req {
		display: flex;
		height: 14px;
		gap: 1px;
	}
	.rp {
		background: var(--c-orange);
		border-radius: 3px 0 0 3px;
	}
	.ro {
		background: var(--c-blue);
		border-radius: 0 3px 3px 0;
	}
	.legend {
		display: flex;
		gap: 1rem;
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
	.sw.o {
		background: var(--c-orange);
	}
	.sw.b {
		background: var(--c-blue);
	}
	.kpis {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem 1.4rem;
		font-size: var(--fs-sm);
		color: var(--text-muted);
	}
	.kpis strong {
		color: var(--text);
		font-variant-numeric: tabular-nums;
	}
	.ctrl {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		align-items: center;
	}
	.ghost {
		box-shadow: 0 0 0 3px var(--glow);
		border-radius: var(--radius-sm);
	}
	.cmp {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--fs-lg);
	}
	.cmp tbody tr {
		animation: rowin 450ms var(--ease) both;
		animation-delay: var(--d);
	}
	@keyframes rowin {
		from {
			opacity: 0;
			transform: translateX(-8px);
		}
	}
	.cmp th,
	.cmp td {
		padding: 0.45rem 0.5rem;
		border-bottom: 1px solid var(--border);
		text-align: right;
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	.cmp th:first-child {
		text-align: left;
	}
	.cmp thead th {
		font-size: var(--fs-xs);
		color: var(--text-faint);
	}
	.dot {
		display: inline-block;
		width: 9px;
		height: 9px;
		border-radius: 50%;
		margin-right: 0.4rem;
	}
	.mini {
		display: inline-block;
		width: 90px;
		height: 12px;
		margin-right: 0.4rem;
		border-radius: 3px;
		background: var(--surface-2);
		vertical-align: middle;
	}
	.mini span {
		display: block;
		height: 100%;
		border-radius: 3px;
		background: var(--c-vermillion);
	}
	.mini.tp span {
		background: var(--c-blue);
	}
	@media (max-width: 700px) {
		.cmp {
			display: block;
			overflow-x: auto;
		}
	}
</style>
