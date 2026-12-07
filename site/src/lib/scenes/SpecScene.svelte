<script lang="ts">
	import ChartFrame from '$lib/charts/ChartFrame.svelte';
	import LineChart from '$lib/charts/LineChart.svelte';
	import TradeoffChart, { type TradeoffSeries } from '$lib/charts/TradeoffChart.svelte';
	import type { ChartSeries } from '$lib/charts/types';
	import Provenance from '$lib/components/Provenance.svelte';
	import batchData from '$lib/data/batching.json';
	import { backendLabel, fmtBytes, fmtMs, fmtNum, fmtPct, med } from '$lib/data/helpers';
	import specData from '$lib/data/speculative.json';
	import { backendsOf } from '$lib/data/select';
	import type { BatchingFile, SpeculativeFile } from '$lib/data/types';
	import { player } from '$lib/player/player.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import MemoryBar from '$lib/viz/MemoryBar.svelte';
	import SpecStep from '$lib/viz/SpecStep.svelte';
	import { fade } from 'svelte/transition';

	const S = specData as unknown as SpeculativeFile;
	const B = batchData as unknown as BatchingFile;
	const T = S.traces;
	const p = $derived(player.params);
	const view = $derived(String(p.view));
	const set = (k: string, v: unknown) => player.userInteracted({ [k]: v });

	const hw = $derived.by(() => {
		const all = backendsOf(S);
		const gpu = all.filter((b) => b !== 'cpu');
		if (settings.hardware === 'cpu') return all.includes('cpu') ? ['cpu'] : all.slice(0, 1);
		return gpu.length ? gpu.slice(0, 1) : all.slice(0, 1);
	});
	const be = $derived(hw[0] ?? null);
	const rows = $derived(be ? S.backends[be].rows : []);

	// ------------------------------------------------------------ opportunity: step cost vs batch (from batching)
	const surfBackend = $derived(
		backendsOf(B).find((b) => (settings.hardware === 'cpu' ? b === 'cpu' : b !== 'cpu')) ?? backendsOf(B)[0]
	);
	const surface = $derived(
		(surfBackend ? B.backends[surfBackend].surface : []).filter(
			(r) => r.prompt === Math.min(...B.backends[surfBackend!].surface.map((x) => x.prompt))
		)
	);
	const surfVariant = $derived(surface[0]?.variant);
	const stepRows = $derived(
		surface.filter((r) => r.variant === surfVariant).sort((a, b) => a.batch - b.batch)
	);
	const stepMax = $derived(Math.max(1e-9, ...stepRows.map((r) => med(r.step_ms) ?? 0)));

	// ------------------------------------------------------------ traces
	const scenario = $derived(String(p.scenario));
	const ref = $derived(T?.scenarios[scenario]);
	const trace = $derived(ref ? T!.traces[ref.trace] : null);
	const step = $derived(ref && trace ? trace.steps[ref.step] : null);
	/**
	 * When each step of the trace appears, in seconds into the beat at 1×: the recorded drafts one by one,
	 * then the target's pass, the ✓/✗ decision and the committed tokens, each with time to look at it.
	 * The trace beats in speculative.ts time their notes (`at`, `anim`) to these steps.
	 */
	const DRAFT_START = 0.8;
	const DRAFT_GAP = 0.9;
	const TO_VERIFY = 2;
	const TO_DECIDE = 3;
	const TO_COMMIT = 3;
	const phase = $derived.by(() => {
		if (view !== 'trace' || !step) return 0;
		const k = step.n_drafted;
		if (settings.reducedMotion) return k + 3;
		const t = player.sceneTime;
		const n = Math.max(1, step.drafts.length);
		const verify = DRAFT_START + DRAFT_GAP * (n - 1) + TO_VERIFY;
		if (t >= verify + TO_DECIDE + TO_COMMIT) return k + 3;
		if (t >= verify + TO_DECIDE) return k + 2;
		if (t >= verify) return k + 1;
		if (t < DRAFT_START) return 0;
		return Math.min(n, 1 + Math.floor((t - DRAFT_START) / DRAFT_GAP));
	});

	// ------------------------------------------------------------ drivers
	const category = $derived(String(p.category));
	const targetsAll = $derived([...new Set(rows.map((r) => r.target))]);
	const target = $derived(
		targetsAll.includes(String(p.target)) ? String(p.target) : (targetsAll[0] ?? 'qwen3-1.7b')
	);
	const modesAll = $derived([...new Set(rows.map((r) => r.mode))]);
	const mode = $derived(modesAll.includes(String(p.mode)) ? String(p.mode) : (modesAll[0] ?? 'greedy'));
	const variant = $derived(
		rows.find((r) => r.target === target && r.mode === mode)?.variant ?? rows[0]?.variant ?? 'q8_0'
	);
	const cats = $derived([...new Set(rows.map((r) => r.category))]);
	const targets = $derived([...new Set(rows.map((r) => r.target))]);
	const modes = $derived([...new Set(rows.map((r) => r.mode))]);
	const sel = (cat: string, tgt = target) =>
		rows
			.filter((r) => r.target === tgt && r.mode === mode && r.variant === variant && r.category === cat)
			.sort((a, b) => a.k - b.k);
	const baseline = (cat: string, tgt = target) => med(sel(cat, tgt).find((r) => r.k === 0)?.decode_tps);
	const catColor: Record<string, string> = {
		predictable: 'var(--c-blue)',
		medium: 'var(--c-purple)',
		unpredictable: 'var(--c-orange)'
	};
	const catMarker: Record<string, 'circle' | 'square' | 'triangle'> = {
		predictable: 'circle',
		medium: 'square',
		unpredictable: 'triangle'
	};
	const speedSeries = $derived(
		cats.map((c): ChartSeries => {
			const b0 = baseline(c);
			return {
				id: c,
				label: c,
				provenance: 'measured',
				color: catColor[c] ?? 'var(--c-gray)',
				marker: catMarker[c],
				muted: c !== category,
				points: sel(c)
					.filter((r) => r.k > 0)
					.map((r) => ({ x: r.k, y: b0 && med(r.decode_tps) ? med(r.decode_tps)! / b0 : null }))
			};
		})
	);
	const accSeries = $derived(
		cats.map((c): ChartSeries => ({
			id: c,
			label: c,
			provenance: 'measured',
			color: catColor[c] ?? 'var(--c-gray)',
			marker: catMarker[c],
			muted: c !== category,
			points: sel(c)
				.filter((r) => r.k > 0)
				.map((r) => ({ x: r.k, y: med(r.acceptance) }))
		}))
	);

	// ------------------------------------------------------------ memory
	const memOf = (model: string, metric: string) =>
		be
			? (S.backends[be].memory.find((m) => m.model === model && m.metric === metric && m.variant === variant)
					?.bytes ?? 0)
			: 0;
	const draftId = $derived(
		S.backends[be ?? '']?.pairs.find((x) => x.target === target)?.draft ?? 'qwen3-0.6b'
	);

	// ------------------------------------------------------------ trade-off
	const tradeoff = $derived(
		targets.map((tgt): TradeoffSeries => {
			const d = S.backends[be ?? '']?.pairs.find((x) => x.target === tgt)?.draft ?? 'qwen3-0.6b';
			const baseMem = memOf(tgt, 'weights_bytes') + memOf(tgt, 'kv_bytes');
			const extra = memOf(d, 'weights_bytes') + memOf(d, 'kv_bytes');
			const pts = cats.flatMap((c) => {
				const b0 = baseline(c, tgt);
				const best = sel(c, tgt)
					.filter((r) => r.k > 0 && med(r.decode_tps) != null)
					.sort((a, b) => med(b.decode_tps)! - med(a.decode_tps)!)[0];
				const out = [];
				if (b0)
					out.push({ id: `${tgt}-${c}-base`, label: `${c}: no draft`, memory: baseMem, latency: 1000 / b0 });
				if (best)
					out.push({
						id: `${tgt}-${c}-best`,
						label: `${c}: k=${best.k}`,
						memory: baseMem + extra,
						latency: 1000 / med(best.decode_tps)!
					});
				return out;
			});
			return {
				id: tgt,
				label: tgt === 'qwen3-4b' ? 'Target Qwen3-4B' : 'Target Qwen3-1.7B',
				color: tgt === 'qwen3-4b' ? 'var(--c-purple)' : 'var(--target)',
				provenance: 'measured',
				connect: false,
				points: pts
			};
		})
	);
	const runs = S.runs;
</script>

<div class="sp">
	{#if view === 'opportunity'}
		<div class="pane" in:fade data-anchor="step-cost">
			<div class="cap">
				<strong>
					Time for one decode step, for 1 to {stepRows.at(-1)?.batch} tokens at once ({surfBackend
						? backendLabel(surfBackend)
						: ''})
				</strong><Provenance
					kind="measured"
					method="llama-batched-bench: time per decode step when that many sequences advance together (Qwen3-1.7B {surfVariant?.toUpperCase()})."
					runs={B.runs}
				/>
			</div>
			{#each stepRows as r (r.batch)}
				<div class="srow">
					<span class="bn">{r.batch} token{r.batch > 1 ? 's' : ''}</span><span class="bar">
						<span style="width:{((med(r.step_ms) ?? 0) / stepMax) * 100}%"></span>
					</span><span class="bv">{fmtMs(med(r.step_ms))}</span>
				</div>
			{/each}
			<p class="fine">
				Verifying k draft tokens of one sequence is a similar single wide pass: the weights are read once for
				all positions.
			</p>
		</div>
	{:else if view === 'idea'}
		<div class="pane idea" in:fade data-anchor="models">
			<div class="model d">
				<span class="tag d">Draft</span><strong>Qwen3-0.6B</strong><span>
					fast, often right on easy tokens
				</span>
			</div>
			<div class="flow">guesses <b>k</b> tokens →</div>
			<div class="model t">
				<span class="tag t">Target</span><strong>Qwen3-1.7B</strong><span>one pass checks all k guesses</span>
			</div>
			<div class="flow">→ keeps the agreeing prefix + 1 token of its own</div>
		</div>
	{:else if view === 'trace'}
		<div class="pane" in:fade>
			{#if step && trace}
				<div class="cap">
					<span>
						Recorded trace · {trace.mode === 'sampling' ? `sampling, T=${trace.temperature}` : 'greedy'} · k = {trace.k}
						· prompt: <em>“{trace.prompt.slice(0, 60)}{trace.prompt.length > 60 ? '…' : ''}”</em>
					</span><Provenance
						kind="measured"
						method="Step recorded from a reference speculative-decoding implementation (Transformers, CPU, FP32) with Qwen3-0.6B drafting for Qwen3-1.7B; greedy output verified identical to the target alone."
						runs={runs.filter((r) => r.part === 'traces')}
					/>
				</div>
				<SpecStep {step} {phase} sampling={trace.mode === 'sampling'} />
				{#if trace.mode === 'sampling' && phase >= step.n_drafted + 1}
					{@const decided = phase >= step.n_drafted + 2}
					{@const d = step.drafts.find((x) => x.accepted && x.p_target < x.q_draft) ?? step.drafts[0]}
					<div class="prob" in:fade>
						<span>
							Token <code>{d.token}</code>: accept if r &lt; min(1, p/q) =
							<strong>{Math.min(1, d.p_target / Math.max(d.q_draft, 1e-9)).toFixed(2)}</strong>
						</span>
						<span class="pbar">
							<span class="pp" style="width:{Math.min(1, d.p_target / Math.max(d.q_draft, 1e-9)) * 100}%"
							></span>{#if decided && d.r != null}<span class="rr" style="left:{d.r * 100}%"></span>{/if}
						</span>
						<span class="fine" class:hide={!decided}>
							r = {d.r?.toFixed(2)} → {d.accepted ? 'accepted' : 'rejected'}
						</span>
					</div>
				{/if}
			{:else}
				<p class="fine">This scenario did not occur in the recorded traces.</p>
			{/if}
		</div>
	{:else if view === 'drivers'}
		<div class="pane" in:fade>
			<div class="ctrl">
				<div class="seg" role="group" aria-label="Text type" class:ghost={player.ghostControl === 'category'}>
					{#each cats as c (c)}<button
							type="button"
							aria-pressed={category === c}
							onclick={() => set('category', c)}
						>
							{c}
						</button>{/each}
				</div>
				{#if targets.length > 1}
					<div
						class="seg"
						role="group"
						aria-label="Target model"
						class:ghost={player.ghostControl === 'target'}
					>
						{#each targets as t (t)}<button
								type="button"
								aria-pressed={target === t}
								onclick={() => set('target', t)}
							>
								{t === 'qwen3-4b' ? '4B target' : '1.7B target'}
							</button>{/each}
					</div>
				{/if}
				{#if modes.length > 1}
					<div class="seg" role="group" aria-label="Decoding">
						{#each modes as m (m)}<button
								type="button"
								aria-pressed={mode === m}
								onclick={() => set('mode', m)}
							>
								{m}
							</button>{/each}
					</div>
				{/if}
			</div>
			{#if String(p.chart ?? 'speed') === 'speed'}
				<div data-anchor="chart-speed" in:fade>
					<ChartFrame
						title="Speedup vs. no draft"
						series={speedSeries}
						xLabel="Draft tokens k"
						yLabel="× speed"
						yFormat={(v) => `${v.toFixed(2)}×`}
					>
						{#snippet badges()}<Provenance
								kind="measured"
								method="llama-server with a draft model; decode tokens/s divided by the same target without a draft (all prompts of the category pooled)."
								{runs}
							/>{/snippet}
						<LineChart
							series={speedSeries}
							xLabel="Draft tokens k"
							yLabel="speedup"
							xLog
							xTicks={[1, 2, 4, 8, 16]}
							yFormat={(v) => `${v.toFixed(1)}×`}
							height={320}
							ariaLabel="Speedup versus draft length"
						/>
					</ChartFrame>
				</div>
			{:else}
				<div data-anchor="chart-accept" in:fade>
					<ChartFrame
						title="Acceptance rate"
						series={accSeries}
						xLabel="Draft tokens k"
						yLabel="%"
						yFormat={(v) => fmtPct(v)}
					>
						{#snippet badges()}<Provenance
								kind="measured"
								method="Accepted / drafted tokens reported by llama-server."
								{runs}
							/>{/snippet}
						<LineChart
							series={accSeries}
							xLabel="Draft tokens k"
							yLabel="accepted"
							xLog
							xTicks={[1, 2, 4, 8, 16]}
							yMin={0}
							yMax={1}
							yFormat={(v) => fmtPct(v)}
							height={320}
							ariaLabel="Acceptance rate versus draft length"
						/>
					</ChartFrame>
				</div>
			{/if}
			<p class="fine">
				Baseline for {category} text: {fmtNum(baseline(category), 0)} tokens/s ({be ? backendLabel(be) : ''}, {variant.toUpperCase()}).
			</p>
		</div>
	{:else if view === 'memory'}
		<div class="pane" in:fade data-anchor="mem">
			<div class="cap">
				<strong>
					Memory at a {fmtNum(4096)}-token context ({be ? backendLabel(be) : ''}, {variant.toUpperCase()})
				</strong><Provenance
					kind="measured"
					method="Weight and KV buffers reported by llama.cpp for each model."
					{runs}
				/>
			</div>
			<MemoryBar
				label="Target alone"
				max={memOf(target, 'weights_bytes') +
					memOf(target, 'kv_bytes') +
					memOf(draftId, 'weights_bytes') +
					memOf(draftId, 'kv_bytes')}
				segments={[
					{
						id: 'tw',
						label: 'Target weights',
						bytes: memOf(target, 'weights_bytes'),
						color: 'var(--target)'
					},
					{
						id: 'tk',
						label: 'Target KV',
						bytes: memOf(target, 'kv_bytes'),
						color: 'var(--target)',
						pattern: 'hatch'
					}
				]}
			/>
			<MemoryBar
				label="Target + draft"
				segments={[
					{
						id: 'tw',
						label: 'Target weights',
						bytes: memOf(target, 'weights_bytes'),
						color: 'var(--target)'
					},
					{
						id: 'tk',
						label: 'Target KV',
						bytes: memOf(target, 'kv_bytes'),
						color: 'var(--target)',
						pattern: 'hatch'
					},
					{ id: 'dw', label: 'Draft weights', bytes: memOf(draftId, 'weights_bytes'), color: 'var(--draft)' },
					{
						id: 'dk',
						label: 'Draft KV',
						bytes: memOf(draftId, 'kv_bytes'),
						color: 'var(--draft)',
						pattern: 'hatch'
					}
				]}
			/>
			<p class="fine">Overhead: +{fmtBytes(memOf(draftId, 'weights_bytes') + memOf(draftId, 'kv_bytes'))}.</p>
		</div>
	{:else if view === 'tradeoff'}
		<div class="pane" in:fade>
			<ChartFrame
				title="Latency vs. memory: without draft vs. best draft length"
				series={[]}
				xLabel=""
				yLabel=""
			>
				{#snippet badges()}<Provenance
						kind="measured"
						method="Latency = 1 / decode tokens/s; memory = weights + KV of target (and draft) from llama.cpp buffer reports."
						{runs}
					/>{/snippet}
				<TradeoffChart
					anchor="tradeoff"
					series={tradeoff}
					latencyLabel="ms per token"
					latencyFormat={(v) => fmtMs(v)}
					ariaLabel="Latency versus memory with and without speculative decoding"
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
	}
	.fine {
		margin: 0;
		font-size: var(--fs-xs);
		color: var(--text-faint);
	}
	.srow {
		display: grid;
		grid-template-columns: 6rem 1fr 5rem;
		gap: 0.6rem;
		align-items: center;
	}
	.bn {
		font-size: var(--fs-sm);
		font-weight: 600;
	}
	.bv {
		font-size: var(--fs-sm);
		font-variant-numeric: tabular-nums;
	}
	.bar {
		height: 16px;
		border-radius: 4px;
		background: var(--surface-2);
	}
	.bar span {
		display: block;
		height: 100%;
		border-radius: 4px;
		background: var(--c-blue);
		transition: width 600ms var(--ease);
	}
	.idea {
		grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
		align-items: center;
	}
	.model {
		display: grid;
		gap: 0.25rem;
		padding: 0.9rem;
		border-radius: var(--radius);
		background: var(--surface-2);
	}
	.model.d {
		border: 2px dashed var(--draft);
		transform: scale(0.85);
	}
	.model.t {
		border: 2px solid var(--target);
	}
	.model span:last-child {
		font-size: var(--fs-sm);
		color: var(--text-muted);
	}
	.tag {
		width: fit-content;
		padding: 0 0.4em;
		border-radius: 4px;
		color: var(--bg);
		font-size: var(--fs-xs);
		font-weight: 650;
	}
	.tag.d {
		background: var(--draft);
	}
	.tag.t {
		background: var(--target);
	}
	.flow {
		color: var(--text-muted);
		font-size: var(--fs-sm);
	}
	.prob {
		display: grid;
		gap: 0.3rem;
		font-size: var(--fs-sm);
	}
	.pbar {
		position: relative;
		height: 14px;
		max-width: 420px;
		border-radius: 4px;
		background: var(--surface-2);
	}
	.pp {
		position: absolute;
		inset: 0 auto 0 0;
		border-radius: 4px;
		background: color-mix(in srgb, var(--accept) 45%, var(--surface));
	}
	.rr {
		position: absolute;
		top: -3px;
		bottom: -3px;
		width: 3px;
		background: var(--text);
	}
	.ctrl {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.ctrl button {
		text-transform: capitalize;
	}
	.hide {
		visibility: hidden;
	}
	.ghost {
		box-shadow: 0 0 0 3px var(--glow);
		border-radius: var(--radius-sm);
	}
</style>
