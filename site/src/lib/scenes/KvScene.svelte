<script lang="ts">
	import ChartFrame from '$lib/charts/ChartFrame.svelte';
	import LineChart from '$lib/charts/LineChart.svelte';
	import TradeoffChart, { type TradeoffSeries } from '$lib/charts/TradeoffChart.svelte';
	import type { ChartSeries } from '$lib/charts/types';
	import Provenance from '$lib/components/Provenance.svelte';
	import Rich from '$lib/components/Rich.svelte';
	import contextData from '$lib/data/context_length.json';
	import {
		BYTES_PER_ELEMENT,
		fmtBytes,
		fmtMs,
		fmtNum,
		fmtTokens,
		kvBytes,
		med,
		REFERENCE_MODELS
	} from '$lib/data/helpers';
	import internalsData from '$lib/data/internals.json';
	import kvData from '$lib/data/kv_cache.json';
	import { backendsOf, contextSeries } from '$lib/data/select';
	import type { ContextLengthFile, InternalsFile, KvCacheFile } from '$lib/data/types';
	import { gdur } from '$lib/player/motion';
	import { player } from '$lib/player/player.svelte';
	import Heatmap from '$lib/viz/Heatmap.svelte';
	import { gsap } from 'gsap';
	import { fade } from 'svelte/transition';

	const IF = internalsData as unknown as InternalsFile;
	const I = IF.internals;
	const arch = IF.architectures?.['qwen3-1.7b'];
	const KV = kvData as unknown as KvCacheFile;
	const CTX = contextData as unknown as ContextLengthFile;
	const p = $derived(player.params);
	const view = $derived(String(p.view));
	const toks = I.tokens.map((t) => t.text);
	const head = String(I.heads[0]);
	const Q = I.qkv[head];
	function show(t: string) {
		return t.startsWith(' ') ? '·' + t.slice(1) : t;
	}

	// ------------------------------------------------------------ embedding map
	const ref = I.embedding_map.reference;
	const xsR = ref.map((r) => r.xy[0]);
	const ysR = ref.map((r) => r.xy[1]);
	const [x0, x1, y0, y1] = [Math.min(...xsR), Math.max(...xsR), Math.min(...ysR), Math.max(...ysR)];
	const mapX = (v: number) => 30 + ((v - x0) / (x1 - x0 || 1)) * 340;
	const mapY = (v: number) => 20 + ((v - y0) / (y1 - y0 || 1)) * 200;

	// ------------------------------------------------------------ attention for the last token
	const last = toks.length - 1;
	const wRow = Q.attention[last].slice(0, last + 1);
	const scores = wRow.map((w) => Math.log(Math.max(w, 1e-9)));
	const sMin = Math.min(...scores);
	const sMax = Math.max(...scores);

	// ------------------------------------------------------------ cache animation
	const GEN_START = 8; // tokens already in context when generation starts (illustrative)
	const anim = $state({ step: 0 });
	const STEPS = 6;
	$effect(() => {
		if (view !== 'gen') return;
		const mode = String(p.cacheMode);
		anim.step = mode === 'insight' ? STEPS : 0;
		if (mode === 'insight') return;
		const tw = gsap.to(anim, { step: STEPS, duration: gdur(3.6), ease: 'none', snap: { step: 1 } });
		return () => tw.kill();
	});
	const step = $derived(Math.round(anim.step));
	const cacheMode = $derived(String(p.cacheMode));
	const nRows = $derived(GEN_START + step);
	const computedNoCache = $derived(
		Array.from({ length: step }, (_, i) => GEN_START + i + 1).reduce((a, b) => a + b, GEN_START)
	);
	const computedCache = $derived(GEN_START + step);

	// ------------------------------------------------------------ measured
	const devices = Object.keys(KV.devices);
	const dev = $derived(devices.includes('cuda') ? 'cuda' : (devices[0] ?? null));
	const D = $derived(dev ? KV.devices[dev] : null);
	const prompts = $derived([...new Set((D?.points ?? []).map((q) => q.prompt_len))].sort((a, b) => a - b));
	const promptSel = $derived(
		prompts.includes(Number(p.promptSel)) ? Number(p.promptSel) : (prompts[prompts.length - 1] ?? 0)
	);
	const latSeries = $derived.by((): ChartSeries[] => {
		if (!D) return [];
		return [true, false].map((uc) => {
			const pt = D.points.find((q) => q.prompt_len === promptSel && q.use_cache === uc);
			return {
				id: uc ? 'cache' : 'nocache',
				label: uc ? 'With KV-cache' : 'Without cache',
				provenance: 'measured' as const,
				color: uc ? 'var(--c-blue)' : 'var(--c-vermillion)',
				marker: (uc ? 'circle' : 'square') as 'circle' | 'square',
				points: (pt?.per_token_ms ?? []).map((ms, i) => ({ x: i + 2, y: ms }))
			};
		});
	});
	const memRows = $derived(
		(D?.points ?? [])
			.filter((q) => q.use_cache && q.cache_bytes != null)
			.map((q) => ({ prompt: q.prompt_len, cache: q.cache_bytes ?? 0 }))
	);

	// ------------------------------------------------------------ formula
	const nCtx = $derived(Number(p.nCtx));
	const batch = $derived(Number(p.batch));
	const cacheType = $derived(String(p.cacheType));
	const total = $derived(arch ? kvBytes(arch, nCtx, batch, cacheType) : 0);
	const ctxOptions = [1024, 4096, 8192, 16384, 32768, 131072];
	const gpuBackend = backendsOf(CTX).find((b) => b !== 'cpu') ?? backendsOf(CTX)[0];
	const decTokens = gpuBackend ? (CTX.backends[gpuBackend]?.decode_tokens ?? 0) : 0;
	const measuredKv = contextSeries(CTX, gpuBackend ?? null, 'qwen3-1.7b', 'f16').filter((q) => q.kv_bytes);

	// ------------------------------------------------------------ trade-off
	const tradeoff = $derived(
		[true, false].map((uc): TradeoffSeries => ({
			id: uc ? 'cache' : 'nocache',
			label: uc ? 'With cache' : 'Without cache',
			color: uc ? 'var(--c-blue)' : 'var(--c-vermillion)',
			provenance: 'measured',
			points: (D?.points ?? [])
				.filter((q) => q.use_cache === uc && q.peak_bytes != null && med(q.per_token_ms_stat) != null)
				.map((q) => ({
					id: `${uc}-${q.prompt_len}`,
					label: `${q.prompt_len} tok`,
					memory: q.peak_bytes ?? 0,
					latency: med(q.per_token_ms_stat) ?? 0
				}))
		}))
	);
	const set = (k: string, v: unknown) => player.userInteracted({ [k]: v });
	const runs = KV.runs;
</script>

<div class="kv">
	{#if view === 'embed'}
		<div class="pane two" in:fade>
			<div>
				<div class="cap">
					<strong>Embedding rows (first 64 of 2,048 numbers)</strong><Provenance
						kind="measured"
						method="Rows of the input embedding matrix of Qwen3-1.7B for each token of the sample sentence."
						runs={IF.runs}
					/>
				</div>
				<Heatmap
					anchor="emb-matrix"
					rows={I.embedding.values}
					labels={toks}
					absmax={I.embedding.absmax}
					ariaLabel="Embedding values for each token"
					cell={6}
					cellH={15}
				/>
			</div>
			<div data-anchor="emb-map">
				<div class="cap">
					<strong>2D map of word embeddings</strong><Provenance
						kind="computed"
						method="Real embedding vectors of these {I.embedding_map
							.basis_tokens} words projected onto their top-2 principal components. The 2D view keeps only {Math.round(
							(I.embedding_map.explained_variance[0] + I.embedding_map.explained_variance[1]) * 100
						)}% of the variation."
					/>
				</div>
				<svg
					viewBox="0 0 400 240"
					width="100%"
					class="map"
					role="img"
					aria-label="2D projection of word embeddings"
				>
					{#each ref as r (r.id)}
						<g transform="translate({mapX(r.xy[0])} {mapY(r.xy[1])})">
							<circle r="3.5" />
							<text x="6" y="4">{r.word}</text>
						</g>
					{/each}
				</svg>
			</div>
		</div>
	{:else if view === 'layers'}
		<div class="pane" in:fade>
			<div class="stack" data-anchor="stack">
				{#each Array(arch?.layers ?? 28) as _, i (i)}
					<div class="layer" class:zoom={i === I.layer} style="--i:{i}">
						{#if i === I.layer}
							<span class="lname">Layer {i}</span>
							<span class="block att">
								Attention <small>tokens exchange information · KV-cache lives here</small>
							</span>
							<span class="block ffn">Feed-forward <small>each token on its own</small></span>
						{/if}
					</div>
				{/each}
			</div>
			<p class="fine">
				{arch?.layers} layers, hidden size {fmtNum(arch?.hidden)}, {arch?.heads} query heads, {arch?.kv_heads} KV
				heads of dimension {arch?.head_dim}
				<Provenance kind="computed" compact method="From the model's config.json." />
			</p>
		</div>
	{:else if view === 'qkv'}
		<div class="pane" in:fade data-anchor="qkv">
			<div class="shapes">
				<div class="mat"><span class="nm">x</span><span class="dim">1 × {fmtNum(arch?.hidden)}</span></div>
				<span class="op">×</span>
				<div class="mats">
					<div class="mat q">
						<span class="nm">W<sub>Q</sub></span><span class="dim">
							{fmtNum(arch?.hidden)} × {(arch?.heads ?? 16) * (arch?.head_dim ?? 128)}
						</span>
					</div>
					<div class="mat k">
						<span class="nm">W<sub>K</sub></span><span class="dim">
							{fmtNum(arch?.hidden)} × {(arch?.kv_heads ?? 8) * (arch?.head_dim ?? 128)}
						</span>
					</div>
					<div class="mat v">
						<span class="nm">W<sub>V</sub></span><span class="dim">
							{fmtNum(arch?.hidden)} × {(arch?.kv_heads ?? 8) * (arch?.head_dim ?? 128)}
						</span>
					</div>
				</div>
				<span class="op">=</span>
				<div class="mats">
					<div class="mat q">
						<span class="nm">q</span><span class="dim">{arch?.heads} heads × {arch?.head_dim}</span>
					</div>
					<div class="mat k">
						<span class="nm">k</span><span class="dim">{arch?.kv_heads} heads × {arch?.head_dim}</span>
					</div>
					<div class="mat v">
						<span class="nm">v</span><span class="dim">{arch?.kv_heads} heads × {arch?.head_dim}</span>
					</div>
				</div>
			</div>
			<div class="three">
				<div>
					<div class="cap"><span class="tag q">Query</span> head {head}</div>
					<Heatmap rows={Q.q} labels={toks} ariaLabel="Query vectors" cell={5} cellH={12} labelWidth={84} />
				</div>
				<div>
					<div class="cap"><span class="tag k">Key</span> KV head {Q.kv_head}</div>
					<Heatmap rows={Q.k} labels={toks} ariaLabel="Key vectors" cell={5} cellH={12} labelWidth={84} />
				</div>
				<div>
					<div class="cap"><span class="tag v">Value</span> KV head {Q.kv_head}</div>
					<Heatmap rows={Q.v} labels={toks} ariaLabel="Value vectors" cell={5} cellH={12} labelWidth={84} />
				</div>
			</div>
			<p class="fine">
				First {I.qkv_dims} of {arch?.head_dim} dimensions, layer {I.layer}
				<Provenance
					kind="measured"
					compact
					method="Outputs of the q/k/v projection layers captured with forward hooks (before RoPE)."
					runs={IF.runs}
				/>
			</p>
		</div>
	{:else if view === 'attend'}
		<div class="pane" in:fade>
			<p class="cap">
				Query: the newest token <span class="mono">“{show(toks[last])}”</span> · head {head}, layer {I.layer}
			</p>
			<div class="att-rows">
				<div class="ah">
					<span>Key token</span><span data-anchor="scores">Score (log-weight)</span><span>
						Softmax weight
					</span>
				</div>
				{#each wRow as w, j (j)}
					<div class="ar" style="--d:{j * 50}ms">
						<span class="mono tk">{show(toks[j])}</span>
						<span class="sb">
							<span style="width:{((scores[j] - sMin) / (sMax - sMin || 1)) * 100}%"></span>
						</span>
						<span class="wb" data-anchor="mix">
							<span style="width:{w * 100}%"></span><em>{(w * 100).toFixed(1)}%</em>
						</span>
					</div>
				{/each}
			</div>
			<p class="fine">
				Output = Σ weight × value. <Provenance
					kind="measured"
					compact
					method="Real softmax weights; scores are their natural logarithms (exact up to a constant shift)."
					runs={IF.runs}
				/>
			</p>
		</div>
	{:else if view === 'gen'}
		<div class="pane" in:fade>
			<div class="gen-head">
				<span class="mode-tag" class:cache={cacheMode !== 'none'}>
					{cacheMode === 'none'
						? 'No cache: recompute everything'
						: cacheMode === 'insight'
							? 'Past keys & values never change'
							: 'KV-cache: append one row per step'}
				</span>
				<span class="counter" data-anchor="counter">
					K/V rows computed so far: <strong class:bad={cacheMode === 'none'}>
						{cacheMode === 'none' ? computedNoCache : computedCache}
					</strong>
					{#if cacheMode === 'cache'}<span class="vs">(without cache: {computedNoCache})</span>{/if}
				</span>
			</div>
			<div class="kvt" data-anchor="kv-table">
				{#each Array(GEN_START + STEPS) as _, r (r)}
					{@const exists = r < nRows}
					{@const isNew = r === nRows - 1 && step > 0}
					{@const recompute = cacheMode === 'none' && exists && step > 0}
					<div
						class="kvr"
						class:ghost={!exists}
						class:new={isNew}
						class:recompute
						class:cached={cacheMode !== 'none' && exists && !isNew}
					>
						<span class="mono tk">{exists ? show(toks[r] ?? '') : ''}</span>
						<span class="vec k"></span>
						<span class="vec v"></span>
						<span class="st">
							{#if !exists}{:else if isNew}new{:else if recompute}recomputed{:else if cacheMode !== 'none'}cached{/if}
						</span>
					</div>
				{/each}
			</div>
			<p class="fine">
				One layer and one KV head shown; the same happens in all {arch?.layers} layers × {arch?.kv_heads} KV heads.
			</p>
		</div>
	{:else if view === 'measured'}
		<div class="pane" in:fade>
			{#if D}
				<div class="seg" role="group" aria-label="Prompt length">
					{#each prompts as pl (pl)}<button
							type="button"
							aria-pressed={promptSel === pl}
							onclick={() => set('promptSel', pl)}
						>
							{pl}-token prompt
						</button>{/each}
				</div>
				<div data-anchor="chart-latency">
					<ChartFrame
						title="Time per generated token ({dev === 'cpu' ? 'CPU' : 'GPU'}, {D.dtype})"
						series={latSeries}
						xLabel="Generated token #"
						yLabel="ms"
						yFormat={(v) => fmtMs(v)}
					>
						{#snippet badges()}<Provenance
								kind="measured"
								method="Transformers, explicit greedy loop; median per position over repetitions. Without a cache every step re-runs the whole sequence."
								{runs}
							/>{/snippet}
						<LineChart
							series={latSeries}
							xLabel="Generated token #"
							yLabel="ms per token"
							yFormat={(v) => fmtMs(v)}
							height={230}
							ariaLabel="Per-token latency with and without KV cache"
						/>
					</ChartFrame>
				</div>
				<div class="memrows" data-anchor="chart-mem">
					<strong>Cache size after generating {D.gen_tokens} tokens</strong>
					{#each memRows as m (m.prompt)}
						<div class="mr">
							<span>{m.prompt}-token prompt</span><span
								class="bar"
								style="width:{(m.cache / Math.max(...memRows.map((x) => x.cache))) * 100}%"
							></span><span class="mono">{fmtBytes(m.cache)}</span>
						</div>
					{/each}
				</div>
				{#if dev === 'cpu'}<p class="fine">
						GPU measurements need a PyTorch build with GPU support on the measuring machine; this run used the
						CPU.
					</p>{/if}
			{:else}
				<p class="fine">No KV-cache measurements available.</p>
			{/if}
		</div>
	{:else if view === 'formula'}
		<div class="pane" in:fade>
			<div class="formula" data-anchor="formula">
				<span class="term"><b>2</b><small>K and V</small></span><span class="x">×</span>
				<span class="term"><b>{arch?.layers}</b><small>layers</small></span><span class="x">×</span>
				<span class="term"><b>{arch?.kv_heads}</b><small>KV heads</small></span><span class="x">×</span>
				<span class="term"><b>{arch?.head_dim}</b><small>dims</small></span><span class="x">×</span>
				<span class="term">
					<b>{BYTES_PER_ELEMENT[cacheType]?.toFixed(cacheType === 'f16' ? 0 : 3)}</b><small>
						bytes ({cacheType})
					</small>
				</span><span class="x">×</span>
				<span class="term hl"><b>{fmtNum(nCtx)}</b><small>tokens</small></span><span class="x">×</span>
				<span class="term hl"><b>{batch}</b><small>sequences</small></span><span class="x">=</span>
				<span class="term res"><b>{fmtBytes(total)}</b><small>KV-cache</small></span>
			</div>
			<div class="sliders">
				<label class:ghost={player.ghostControl === 'nCtx'}>
					Context: <strong>{fmtTokens(nCtx)}</strong>
					<input
						type="range"
						min="0"
						max={ctxOptions.length - 1}
						value={Math.max(0, ctxOptions.indexOf(nCtx))}
						oninput={(e) => set('nCtx', ctxOptions[Number(e.currentTarget.value)])}
					/>
				</label>
				<label class:ghost={player.ghostControl === 'batch'}>
					Batch: <strong>{batch}</strong>
					<input
						type="range"
						min="1"
						max="64"
						value={batch}
						oninput={(e) => set('batch', Number(e.currentTarget.value))}
					/>
				</label>
				<div
					class="seg"
					role="group"
					aria-label="Cache precision"
					class:ghost={player.ghostControl === 'cacheType'}
				>
					{#each ['f16', 'q8_0', 'q4_0'] as t (t)}<button
							type="button"
							aria-pressed={cacheType === t}
							onclick={() => set('cacheType', t)}
						>
							{t.toUpperCase()}
						</button>{/each}
				</div>
			</div>
			<p class="fine">
				<Provenance
					kind="computed"
					compact
					method="Formula with Qwen3-1.7B's config. Q8_0/Q4_0 add one 16-bit scale per 32 values."
				/>
				Check against measurement:
				{#each measuredKv.slice(-3) as q (q.n_ctx)}<span class="chk">
						{fmtTokens(q.n_ctx)} → measured {fmtBytes(q.kv_bytes)}, formula {fmtBytes(
							arch ? kvBytes(arch, Math.ceil((q.n_ctx + decTokens) / 256) * 256) : 0
						)}
					</span>{/each}
				<Provenance
					kind="measured"
					compact
					method="KV buffer size reported by llama.cpp for a context of N + {decTokens} tokens (cells rounded up to multiples of 256)."
					runs={CTX.runs}
				/>
			</p>
			<div class="refs">
				{#each REFERENCE_MODELS as r (r.name)}
					<div class="ref">
						<span>{r.name}</span><strong>{fmtBytes(kvBytes(r.arch, nCtx, batch, cacheType))}</strong>
					</div>
				{/each}
				<p class="fine">
					<Provenance
						kind="computed"
						compact
						method="Same formula with each model's published config ({REFERENCE_MODELS.map(
							(r) => r.source
						).join('; ')})."
					/>
				</p>
			</div>
		</div>
	{:else if view === 'tradeoff'}
		<div class="pane" in:fade>
			<ChartFrame title="Latency vs. memory: KV-cache on and off" series={[]} xLabel="" yLabel="">
				{#snippet badges()}<Provenance
						kind="measured"
						method="Median time per generated token and peak memory ({dev === 'cuda'
							? 'GPU allocated'
							: 'process RSS'}) for each prompt length."
						{runs}
					/>{/snippet}
				<TradeoffChart
					anchor="tradeoff"
					series={tradeoff}
					latencyLabel="ms per token"
					latencyFormat={(v) => fmtMs(v)}
					logY
					ariaLabel="Latency versus memory with and without KV cache"
				/>
			</ChartFrame>
			<p class="fine">
				<Rich
					text="On the CPU, peak memory is the whole process (weights included), so the cache's own share looks small next to it; the cache-size bars in the previous step isolate it."
				/>
			</p>
		</div>
	{/if}
</div>

<style>
	.pane {
		display: grid;
		gap: 0.9rem;
		min-width: 0;
	}
	.two {
		grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
		gap: 1.25rem;
	}
	.cap {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		align-items: center;
		justify-content: space-between;
		font-size: var(--fs-sm);
		margin: 0 0 0.4rem;
	}
	.map circle {
		fill: var(--c-blue);
	}
	.map text {
		font-size: 11px;
		fill: var(--text-muted);
	}
	.fine {
		margin: 0;
		font-size: var(--fs-xs);
		color: var(--text-faint);
	}
	.mono {
		font-family: var(--font-mono);
	}
	.stack {
		display: grid;
		gap: 3px;
		max-width: 520px;
	}
	.layer {
		height: 7px;
		border-radius: 3px;
		background: var(--surface-3);
		animation: grow 400ms var(--ease) both;
		animation-delay: calc(var(--i) * 25ms);
	}
	.layer.zoom {
		height: auto;
		display: grid;
		grid-template-columns: auto 1fr 1fr;
		gap: 0.5rem;
		align-items: stretch;
		padding: 0.5rem;
		border: 1.5px solid var(--c-blue);
		background: var(--surface);
		margin: 0.3rem 0;
	}
	.lname {
		align-self: center;
		font-size: var(--fs-xs);
		font-weight: 650;
		color: var(--text-muted);
	}
	.block {
		display: grid;
		padding: 0.5rem 0.6rem;
		border-radius: 6px;
		font-weight: 600;
		font-size: var(--fs-sm);
	}
	.block small {
		font-weight: 400;
		color: var(--text-muted);
	}
	.block.att {
		background: color-mix(in srgb, var(--c-blue) 14%, var(--surface));
	}
	.block.ffn {
		background: var(--surface-2);
	}
	.shapes {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.6rem;
	}
	.mats {
		display: grid;
		gap: 4px;
	}
	.mat {
		display: inline-flex;
		gap: 0.5rem;
		align-items: baseline;
		padding: 0.3rem 0.6rem;
		border: 1px solid var(--border-strong);
		border-radius: 6px;
		background: var(--surface-2);
	}
	.mat.q {
		border-left: 4px solid var(--query);
	}
	.mat.k {
		border-left: 4px solid var(--key);
	}
	.mat.v {
		border-left: 4px solid var(--value);
	}
	.nm {
		font-weight: 650;
		font-family: var(--font-mono);
	}
	.dim {
		font-size: var(--fs-xs);
		color: var(--text-muted);
	}
	.op {
		font-size: 1.3rem;
		color: var(--text-faint);
	}
	.three {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
		gap: 0.75rem;
	}
	.tag {
		padding: 0 0.4rem;
		border-radius: 4px;
		font-weight: 650;
		color: var(--bg);
	}
	.tag.q {
		background: var(--query);
	}
	.tag.k {
		background: var(--key);
	}
	.tag.v {
		background: var(--value);
	}
	.att-rows {
		display: grid;
		gap: 2px;
		max-width: 680px;
	}
	.ah,
	.ar {
		display: grid;
		grid-template-columns: 8rem 1fr 1.4fr;
		gap: 0.6rem;
		align-items: center;
	}
	.ah {
		font-size: var(--fs-xs);
		color: var(--text-faint);
	}
	.ar {
		animation: rise 400ms var(--ease) both;
		animation-delay: var(--d);
	}
	.tk {
		font-size: var(--fs-xs);
		white-space: pre;
		text-align: right;
	}
	.sb,
	.wb {
		position: relative;
		height: 12px;
		border-radius: 3px;
		background: var(--surface-2);
	}
	.sb span,
	.wb span {
		display: block;
		height: 100%;
		border-radius: 3px;
	}
	.sb span {
		background: var(--c-gray);
	}
	.wb span {
		background: var(--c-blue);
	}
	.wb em {
		position: absolute;
		right: 4px;
		top: -2px;
		font-size: 10px;
		font-style: normal;
		color: var(--text-muted);
	}
	.gen-head {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.5rem;
		align-items: center;
	}
	.mode-tag {
		padding: 0.2rem 0.6rem;
		border-radius: 999px;
		background: color-mix(in srgb, var(--c-vermillion) 16%, var(--surface));
		font-size: var(--fs-sm);
		font-weight: 600;
	}
	.mode-tag.cache {
		background: color-mix(in srgb, var(--c-blue) 16%, var(--surface));
	}
	.counter {
		font-size: var(--fs-sm);
	}
	.counter strong {
		font-variant-numeric: tabular-nums;
		font-size: var(--fs-lg);
	}
	.counter .bad {
		color: var(--c-vermillion);
	}
	.vs {
		color: var(--text-faint);
	}
	.kvt {
		display: grid;
		gap: 3px;
		max-width: 560px;
	}
	.kvr {
		display: grid;
		grid-template-columns: 7rem 1fr 1fr 6rem;
		gap: 0.5rem;
		align-items: center;
		height: 20px;
	}
	.vec {
		height: 14px;
		border-radius: 3px;
		background: var(--surface-3);
		transition: background-color 200ms var(--ease);
	}
	.kvr.cached .vec.k,
	.kvr.cached .vec.v {
		background: color-mix(in srgb, var(--c-blue) 40%, var(--surface-2));
	}
	.kvr.new .vec {
		background: var(--c-blue);
		box-shadow: 0 0 0 2px var(--glow);
	}
	.kvr.recompute .vec {
		background: repeating-linear-gradient(
			135deg,
			var(--c-vermillion) 0 5px,
			color-mix(in srgb, var(--c-vermillion) 40%, var(--surface)) 5px 9px
		);
	}
	.kvr.ghost .vec {
		background: transparent;
		border: 1px dashed var(--border);
	}
	.st {
		font-size: var(--fs-xs);
		color: var(--text-muted);
	}
	.memrows {
		display: grid;
		gap: 0.35rem;
		font-size: var(--fs-sm);
	}
	.mr {
		display: grid;
		grid-template-columns: 9rem 1fr 6rem;
		gap: 0.5rem;
		align-items: center;
	}
	.mr .bar {
		height: 12px;
		border-radius: 3px;
		background: repeating-linear-gradient(
			135deg,
			var(--c-orange) 0 5px,
			color-mix(in srgb, var(--c-orange) 45%, var(--surface)) 5px 9px
		);
	}
	.formula {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.35rem;
	}
	.formula .term {
		display: grid;
		justify-items: center;
		padding: 0.35rem 0.6rem;
		border-radius: 8px;
		background: var(--surface-2);
		animation: rise 450ms var(--ease) both;
	}
	.formula .term b {
		font-size: var(--fs-lg);
		font-variant-numeric: tabular-nums;
	}
	.formula .term small {
		font-size: 0.7rem;
		color: var(--text-muted);
	}
	.formula .term.hl {
		background: color-mix(in srgb, var(--c-blue) 14%, var(--surface));
	}
	.formula .term.res {
		background: var(--c-orange);
		color: var(--bg);
	}
	.formula .term.res small {
		color: inherit;
		opacity: 0.85;
	}
	.x {
		color: var(--text-faint);
	}
	.sliders {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem;
		align-items: end;
	}
	.sliders label {
		display: grid;
		gap: 0.2rem;
		font-size: var(--fs-sm);
		min-width: 180px;
	}
	.ghost {
		box-shadow: 0 0 0 3px var(--glow);
		border-radius: var(--radius-sm);
	}
	.chk {
		margin: 0 0.4rem;
	}
	.refs {
		display: grid;
		gap: 0.3rem;
		max-width: 420px;
	}
	.ref {
		display: flex;
		justify-content: space-between;
		padding: 0.3rem 0.5rem;
		border-bottom: 1px solid var(--border);
		font-size: var(--fs-sm);
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
	}
	@keyframes grow {
		from {
			transform: scaleX(0.6);
			opacity: 0;
		}
	}
	@media (max-width: 760px) {
		.two {
			grid-template-columns: 1fr;
		}
		.ah,
		.ar {
			grid-template-columns: 5.5rem 1fr 1.2fr;
		}
	}
</style>
