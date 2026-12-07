<script lang="ts">
	import ChartFrame from '$lib/charts/ChartFrame.svelte';
	import LineChart from '$lib/charts/LineChart.svelte';
	import TradeoffChart, { type TradeoffSeries } from '$lib/charts/TradeoffChart.svelte';
	import type { ChartSeries } from '$lib/charts/types';
	import Provenance from '$lib/components/Provenance.svelte';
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
	import { gdur, startAnimation } from '$lib/player/motion';
	import { player } from '$lib/player/player.svelte';
	import AttentionStepper from '$lib/viz/AttentionStepper.svelte';
	import { showToken } from '$lib/viz/color';
	import FormulaBuild from '$lib/viz/FormulaBuild.svelte';
	import Heatmap from '$lib/viz/Heatmap.svelte';
	import LayerStack from '$lib/viz/LayerStack.svelte';
	import MatVec from '$lib/viz/MatVec.svelte';
	import QkvSplit from '$lib/viz/QkvSplit.svelte';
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
	const set = (k: string, v: unknown) => player.userInteracted({ [k]: v });

	// One animation clock per step; durations follow playback speed through GSAP.
	const DUR: Record<string, number> = {
		embed: 3.2,
		matvec: 9,
		heads: 2.4,
		attend: 4,
		gen: 4.5,
		formula: 4.5
	};
	const clock = $state({ t: 1 });
	$effect(() => {
		void p.phase;
		void p.cacheMode;
		const d = DUR[view];
		if (!d) {
			clock.t = 1;
			return;
		}
		if (view === 'gen' && p.cacheMode === 'insight') {
			clock.t = 1;
			return;
		}
		clock.t = 0;
		const tw = startAnimation(() =>
			gsap.to(clock, { t: 1, duration: gdur(d), delay: gdur(0.4), ease: 'none' })
		);
		return () => tw.kill();
	});

	// ------------------------------------------------------------ embedding lookup + map
	const EMB_ROWS = 10;
	const embShown = $derived(Math.ceil(clock.t * EMB_ROWS));
	const ref = I.embedding_map.reference;
	const xsR = ref.map((r) => r.xy[0]);
	const ysR = ref.map((r) => r.xy[1]);
	const [x0, x1, y0, y1] = [Math.min(...xsR), Math.max(...xsR), Math.min(...ysR), Math.max(...ysR)];
	const mapX = (v: number) => 60 + ((v - x0) / (x1 - x0 || 1)) * 680;
	// narrow screens get a taller frame, so the labels have room (the SVG scales to the column width)
	let mapW = $state(820);
	const mapH = $derived(mapW < 560 ? 640 : 400);
	const mapY = (v: number) => 30 + ((v - y0) / (y1 - y0 || 1)) * (mapH - 70);
	/*
	 * Words of one group land almost on the same spot (that is the point of the map), so their labels would print
	 * on top of each other and over the group's other dots. A label that collides with a dot or an earlier label
	 * moves to the nearest free line below or above, inside the frame; near the right edge it goes to the left of
	 * its dot. Each group has its own dot colour and a soft background around its dots and labels, which ties
	 * moved labels to their group without leader lines. On narrow screens the SVG scales down, so labels and dots
	 * keep a minimum size on screen (in viewBox units they grow).
	 */
	const GROUP_COLORS = [
		'var(--c-blue)',
		'var(--c-vermillion)',
		'var(--c-green)',
		'var(--c-purple)',
		'var(--c-orange)'
	];
	const groupNames = [...new Set(ref.map((r) => r.group ?? ''))];
	const groupColor = (g: string | undefined) =>
		GROUP_COLORS[groupNames.indexOf(g ?? '') % GROUP_COLORS.length];
	const mapK = $derived(820 / Math.max(1, mapW)); // viewBox units per screen pixel
	const mapFont = $derived(Math.max(15, 11.5 * mapK));
	const mapDot = $derived(Math.max(6, 4 * mapK));
	/** Convex hull of a point set (monotone chain), counter-clockwise. */
	function convexHull(pts: [number, number][]): [number, number][] {
		const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
		const cross = (o: number[], a: number[], b: number[]) =>
			(a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
		const half = (list: [number, number][]) => {
			const h: [number, number][] = [];
			for (const q of list) {
				while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop();
				h.push(q);
			}
			return h.slice(0, -1);
		};
		return [...half(p), ...half([...p].reverse())];
	}
	const mapLayout = $derived.by(() => {
		const lineH = mapFont * 1.25;
		const charW = mapFont * 0.58;
		const gap = mapDot + 4;
		const pad = mapFont * 0.55;
		const apart = 2 * pad + 4; // distance kept from other groups, so their backgrounds do not overlap
		type Box = { x0: number; x1: number; y0: number; y1: number; g: string };
		const boxes: Box[] = ref.map((r) => {
			const [px, py] = [mapX(r.xy[0]), mapY(r.xy[1])];
			return { x0: px - mapDot, x1: px + mapDot, y0: py - mapDot, y1: py + mapDot, g: r.group ?? '' };
		});
		const hits = (b: Box) =>
			boxes.some((o) => {
				const m = o.g === b.g ? 2 : apart;
				return b.x0 < o.x1 + m && b.x1 > o.x0 - m && b.y0 < o.y1 + m && b.y1 > o.y0 - m;
			});
		const labels: Record<number, { dy: number; left: boolean }> = {};
		for (const r of [...ref].sort((a, b) => a.xy[1] - b.xy[1] || a.xy[0] - b.xy[0])) {
			const g = r.group ?? '';
			const px = mapX(r.xy[0]);
			const py = mapY(r.xy[1]);
			const w = r.word.length * charW;
			const box = (left: boolean, ly: number): Box => {
				const x0 = left ? px - gap - w : px + gap;
				return { x0, x1: x0 + w, y0: ly - mapFont * 0.75, y1: ly + mapFont * 0.45, g };
			};
			const inside = (b: Box) => b.x0 >= 2 && b.x1 <= 818 && b.y0 >= 2 && b.y1 <= mapH - 2;
			// nearest free spot: same line first, then one, two, … lines below or above; right side before left
			let pick: { left: boolean; ly: number } | null = null;
			for (let k = 0; k < 9 && !pick; k++) {
				const ly = py + Math.ceil(k / 2) * lineH * (k % 2 ? 1 : -1);
				for (const left of [false, true]) {
					const b = box(left, ly);
					if (inside(b) && !hits(b)) {
						pick = { left, ly };
						break;
					}
				}
			}
			pick ??= { left: px + gap + w > 816, ly: py };
			boxes.push(box(pick.left, pick.ly));
			labels[r.id] = { dy: pick.ly - py, left: pick.left };
		}
		// background: the group's dots and labels wrapped in a rounded convex outline (drawn with a wide round stroke)
		const halos = groupNames.map((group) => {
			const corners = boxes
				.filter((b) => b.g === group)
				.flatMap((b): [number, number][] => [
					[b.x0, b.y0],
					[b.x1, b.y0],
					[b.x1, b.y1],
					[b.x0, b.y1]
				]);
			const d =
				'M' +
				convexHull(corners)
					.map(([x, y]) => `${x},${y}`)
					.join('L') +
				'Z';
			const last = Math.max(...ref.map((r, i) => ((r.group ?? '') === group ? i : 0)));
			return { group, d, delay: last * 60 + 250 };
		});
		return { labels, halos };
	});

	// ------------------------------------------------------------ projection (schematic, real input values)
	const xTok = Math.min(7, toks.length - 1);
	const xVec = I.embedding.values[xTok].slice(0, 8);
	const which = $derived(String(p.which ?? 'q') as 'q' | 'k' | 'v');

	// ------------------------------------------------------------ attention of the last token
	const last = toks.length - 1;
	const phase = $derived(String(p.phase ?? 'scores') as 'scores' | 'softmax' | 'mix');

	// ------------------------------------------------------------ cache animation
	const GEN_START = 8;
	const STEPS = 6;
	const cacheMode = $derived(String(p.cacheMode));
	const step = $derived(cacheMode === 'insight' ? STEPS : Math.round(clock.t * STEPS));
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
	const memMax = $derived(Math.max(1, ...memRows.map((m) => m.cache)));

	// ------------------------------------------------------------ formula
	const nCtx = $derived(Number(p.nCtx));
	const batch = $derived(Number(p.batch));
	const cacheType = $derived(String(p.cacheType));
	const ctxOptions = [1024, 4096, 8192, 16384, 32768, 131072];
	const terms = $derived([
		{ value: 2, label: 'K and V' },
		{ value: arch?.layers ?? 28, label: 'layers' },
		{ value: arch?.kv_heads ?? 8, label: 'KV heads' },
		{ value: arch?.head_dim ?? 128, label: 'numbers per head' },
		{
			value: BYTES_PER_ELEMENT[cacheType] ?? 2,
			label: `bytes each (${cacheType})`,
			text: cacheType === 'f16' ? '2' : (BYTES_PER_ELEMENT[cacheType] ?? 2).toFixed(2)
		},
		{ value: nCtx, label: 'tokens', highlight: true },
		{ value: batch, label: 'sequences', highlight: true }
	]);
	const gpuBackend = backendsOf(CTX).find((b) => b !== 'cpu') ?? backendsOf(CTX)[0];
	const decTokens = gpuBackend ? (CTX.backends[gpuBackend]?.decode_tokens ?? 0) : 0;
	const measuredKv = contextSeries(CTX, gpuBackend ?? null, 'qwen3-1.7b', 'f16').filter((q) => q.kv_bytes);
	const refMax = $derived(
		Math.max(1, ...REFERENCE_MODELS.map((r) => kvBytes(r.arch, nCtx, batch, cacheType)))
	);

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
	const runs = KV.runs;
</script>

<div class="kv">
	{#if view === 'embed'}
		<div class="pane" in:fade>
			<div class="cap">
				<span>
					Each token ID picks one row of the embedding matrix (first 64 of {fmtNum(arch?.hidden)} numbers shown)
				</span>
				<Provenance
					kind="measured"
					method="Rows of the input embedding matrix of Qwen3-1.7B for the tokens of the sample sentence."
					runs={IF.runs}
				/>
			</div>
			<Heatmap
				anchor="emb-matrix"
				rows={I.embedding.values.slice(0, EMB_ROWS)}
				labels={toks.slice(0, EMB_ROWS).map((t, i) => `${showToken(t)}  #${I.tokens[i].id}`)}
				visible={embShown}
				ariaLabel="Embedding values for each token"
				cell={11}
				cellH={30}
				labelWidth={190}
			/>
		</div>
	{:else if view === 'map'}
		<div class="pane" in:fade data-anchor="emb-map" bind:clientWidth={mapW}>
			<div class="cap">
				<span>{I.embedding_map.reference.length} word embeddings, squashed to 2D</span>
				<Provenance
					kind="computed"
					method="Real embedding vectors of these {I.embedding_map
						.basis_tokens} words projected onto their top-2 principal components. The 2D view keeps only {Math.round(
						(I.embedding_map.explained_variance[0] + I.embedding_map.explained_variance[1]) * 100
					)}% of the variation."
				/>
			</div>
			<svg
				viewBox="0 0 820 {mapH}"
				width="100%"
				class="map"
				role="img"
				aria-label="2D projection of word embeddings"
			>
				{#each mapLayout.halos as h (h.group)}
					<path
						class="halo"
						d={h.d}
						stroke-width={mapFont * 1.1}
						style="--gc:{groupColor(h.group)}; --d:{h.delay}ms"
					/>
				{/each}
				{#each ref as r, i (r.id)}
					{@const at = mapLayout.labels[r.id] ?? { dy: 0, left: false }}
					{@const gap = mapDot + 4}
					<g
						transform="translate({mapX(r.xy[0])} {mapY(r.xy[1])})"
						style="--d:{i * 60}ms; --gc:{groupColor(r.group)}"
					>
						<circle r={mapDot} />
						<text
							x={at.left ? -gap : gap}
							y={at.dy + mapFont / 3}
							text-anchor={at.left ? 'end' : 'start'}
							style:font-size="{mapFont}px"
						>
							{r.word}
						</text>
					</g>
				{/each}
			</svg>
		</div>
	{:else if view === 'layers'}
		<div class="pane" in:fade>
			<LayerStack anchor="stack" layers={arch?.layers ?? 28} zoom={I.layer} />
		</div>
	{:else if view === 'matvec'}
		<div class="pane" in:fade>
			<div class="cap"><span>One projection: token vector × learned matrix</span></div>
			<MatVec anchor="matvec" x={xVec} out="q" mat="W_Q" color="var(--query)" progress={clock.t} />
		</div>
	{:else if view === 'qkv3'}
		<div class="pane" in:fade>
			<QkvSplit
				anchor="qkv"
				mode="proj"
				heads={arch?.heads ?? 16}
				kvHeads={arch?.kv_heads ?? 8}
				headDim={arch?.head_dim ?? 128}
				hidden={arch?.hidden ?? 2048}
			/>
		</div>
	{:else if view === 'heads'}
		<div class="pane" in:fade>
			<QkvSplit
				anchor="heads"
				mode="heads"
				heads={arch?.heads ?? 16}
				kvHeads={arch?.kv_heads ?? 8}
				headDim={arch?.head_dim ?? 128}
				hidden={arch?.hidden ?? 2048}
				progress={clock.t}
			/>
			<p class="fine">
				Head counts and sizes from the model configuration
				<Provenance
					kind="computed"
					compact
					method="num_attention_heads, num_key_value_heads and head_dim in config.json."
				/>
			</p>
		</div>
	{:else if view === 'qkv-real'}
		<div class="pane" in:fade>
			<div class="seg" role="group" aria-label="Vector" class:ghost={player.ghostControl === 'which'}>
				<button type="button" aria-pressed={which === 'q'} onclick={() => set('which', 'q')}>Queries</button>
				<button type="button" aria-pressed={which === 'k'} onclick={() => set('which', 'k')}>Keys</button>
				<button type="button" aria-pressed={which === 'v'} onclick={() => set('which', 'v')}>Values</button>
			</div>
			{#key which}
				<div in:fade>
					<Heatmap
						anchor="qkv-real"
						rows={Q[which].slice(0, 12)}
						labels={toks.slice(0, 12)}
						ariaLabel="{which} vectors"
						cell={18}
						cellH={30}
						labelWidth={150}
					/>
				</div>
			{/key}
			<p class="fine">
				First {I.qkv_dims} of {arch?.head_dim} numbers of one head in layer {I.layer}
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
			<AttentionStepper
				anchor="attend"
				tokens={toks}
				q={Q.q[last]}
				keys={Q.k.slice(0, last + 1)}
				values={Q.v.slice(0, last + 1)}
				weights={Q.attention[last].slice(0, last + 1)}
				{phase}
				progress={clock.t}
			/>
			<p class="fine">
				Real vectors and weights, head {head}, layer {I.layer}
				<Provenance
					kind="measured"
					compact
					method="Query/key/value vectors (first {I.qkv_dims} numbers) and softmax weights read out of Qwen3-1.7B."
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
					rows computed: <strong class:bad={cacheMode === 'none'}>
						{cacheMode === 'none' ? computedNoCache : computedCache}
					</strong>
					{#if cacheMode === 'cache'}<span class="vs">(without cache: {computedNoCache})</span>{/if}
				</span>
			</div>
			<div class="kvt" data-anchor="kv-table">
				<div class="kvh"><span></span><span>key</span><span>value</span><span></span></div>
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
						<span class="mono tk">{exists ? showToken(toks[r] ?? '') : ''}</span>
						<span class="vec k"></span>
						<span class="vec v"></span>
						<span class="st">
							{#if !exists}{:else if isNew}new{:else if recompute}recomputed{:else if cacheMode !== 'none'}cached{/if}
						</span>
					</div>
				{/each}
			</div>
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
							height={320}
							ariaLabel="Per-token latency with and without KV cache"
						/>
					</ChartFrame>
				</div>
			{:else}
				<p class="fine">No KV-cache measurements available.</p>
			{/if}
		</div>
	{:else if view === 'memory'}
		<div class="pane" in:fade data-anchor="chart-mem">
			<div class="cap">
				<span>KV-cache size after generating {D?.gen_tokens} tokens</span>
				<Provenance
					kind="measured"
					method="Bytes held by the cache tensors at the end of generation."
					{runs}
				/>
			</div>
			{#each memRows as m (m.prompt)}
				<div class="mr">
					<span>{m.prompt}-token prompt</span>
					<span class="bar"><span style="width:{(m.cache / memMax) * 100}%"></span></span>
					<span class="mono">{fmtBytes(m.cache)}</span>
				</div>
			{/each}
			<p class="fine">Two vectors per token, for every KV head of every layer.</p>
		</div>
	{:else if view === 'formula'}
		<div class="pane" in:fade>
			<FormulaBuild
				anchor="formula"
				{terms}
				progress={clock.t}
				format={(v) => (v < 1024 * 1024 ? `${fmtNum(v, 0)} bytes` : fmtBytes(v))}
				resultLabel="KV-cache"
			/>
			{#if clock.t >= 1}
				<div class="sliders" in:fade>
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
						Sequences: <strong>{batch}</strong>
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
			{/if}
			<p class="fine">
				<Provenance
					kind="computed"
					compact
					method="Formula with Qwen3-1.7B's config. Q8_0/Q4_0 add one 16-bit scale per 32 values."
				/>
				Check:
				{#each measuredKv.slice(-2) as q (q.n_ctx)}
					<span class="chk">
						{fmtTokens(q.n_ctx)} tokens → measured {fmtBytes(q.kv_bytes)}, formula {fmtBytes(
							arch ? kvBytes(arch, Math.ceil((q.n_ctx + decTokens) / 256) * 256) : 0
						)}
					</span>
				{/each}
				<Provenance
					kind="measured"
					compact
					method="KV buffer size reported by llama.cpp for a context of N + {decTokens} tokens (cells rounded up to multiples of 256)."
					runs={CTX.runs}
				/>
			</p>
		</div>
	{:else if view === 'refs'}
		<div class="pane" in:fade data-anchor="refs">
			<div class="cap">
				<span>
					Same formula, bigger models · {fmtTokens(nCtx)} tokens × {batch} sequence{batch > 1 ? 's' : ''}
				</span>
				<Provenance
					kind="computed"
					method="KV formula with each model's published config ({REFERENCE_MODELS.map((r) => r.source).join(
						'; '
					)})."
				/>
			</div>
			{#each [{ name: 'Qwen3-1.7B (ours)', bytes: arch ? kvBytes(arch, nCtx, batch, cacheType) : 0 }, ...REFERENCE_MODELS.map( (r) => ({ name: r.name, bytes: kvBytes(r.arch, nCtx, batch, cacheType) }) )] as r, i (r.name)}
				<div class="mr ref" style="--d:{i * 180}ms">
					<span>{r.name}</span>
					<span class="bar"><span style="width:{(r.bytes / refMax) * 100}%"></span></span>
					<span class="mono">{fmtBytes(r.bytes)}</span>
				</div>
			{/each}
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
		</div>
	{/if}
</div>

<style>
	.pane {
		display: grid;
		gap: 1rem;
		min-width: 0;
	}
	.cap {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		align-items: center;
		justify-content: space-between;
		font-size: var(--fs-md);
		font-weight: 600;
	}
	.fine {
		margin: 0;
		font-size: var(--fs-sm);
		color: var(--text-faint);
	}
	.mono {
		font-family: var(--font-mono);
	}
	.ghost {
		box-shadow: 0 0 0 3px var(--glow);
		border-radius: var(--radius-sm);
	}
	.map circle {
		fill: var(--gc, var(--c-blue));
	}
	.map text {
		font-size: 15px;
		fill: var(--text);
	}
	/* soft background per word group: ties a group's dots and labels together (fill and wide round stroke in one
	   solid colour, made translucent as a whole so they blend into one shape) */
	.map .halo {
		fill: var(--gc);
		stroke: var(--gc);
		stroke-linejoin: round;
		opacity: 0.13;
		animation: halo-in 500ms var(--ease) both;
		animation-delay: var(--d);
	}
	@keyframes halo-in {
		from {
			opacity: 0;
		}
	}
	.map g {
		animation: rise 450ms var(--ease) both;
		animation-delay: var(--d);
	}
	.gen-head {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.5rem;
		align-items: center;
	}
	.mode-tag {
		padding: 0.3rem 0.8rem;
		border-radius: 999px;
		background: color-mix(in srgb, var(--c-vermillion) 16%, var(--surface));
		font-size: var(--fs-md);
		font-weight: 600;
	}
	.mode-tag.cache {
		background: color-mix(in srgb, var(--c-blue) 16%, var(--surface));
	}
	.counter {
		font-size: var(--fs-md);
	}
	.counter strong {
		font-variant-numeric: tabular-nums;
		font-size: 1.6rem;
	}
	.counter .bad {
		color: var(--c-vermillion);
	}
	.vs {
		color: var(--text-faint);
	}
	.kvt {
		display: grid;
		gap: 4px;
		max-width: 720px;
		width: 100%;
		margin: 0 auto;
	}
	.kvh,
	.kvr {
		display: grid;
		grid-template-columns: 9rem 1fr 1fr 7rem;
		gap: 0.6rem;
		align-items: center;
	}
	.kvh {
		font-size: var(--fs-sm);
		color: var(--text-faint);
		font-weight: 600;
	}
	.kvr {
		height: 26px;
	}
	.tk {
		font-size: var(--fs-sm);
		white-space: pre;
		text-align: right;
	}
	.vec {
		height: 18px;
		border-radius: 4px;
		background: var(--surface-3);
		transition: background-color 200ms var(--ease);
	}
	.kvr.cached .vec {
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
		font-size: var(--fs-sm);
		color: var(--text-muted);
	}
	.mr {
		display: grid;
		grid-template-columns: 11rem 1fr 7rem;
		gap: 0.8rem;
		align-items: center;
		font-size: var(--fs-md);
	}
	.mr .bar {
		height: 22px;
		border-radius: 5px;
		background: var(--surface-2);
	}
	.mr .bar span {
		display: block;
		height: 100%;
		border-radius: 5px;
		background: repeating-linear-gradient(
			135deg,
			var(--c-orange) 0 6px,
			color-mix(in srgb, var(--c-orange) 45%, var(--surface)) 6px 11px
		);
		animation: growx 700ms var(--ease) both;
		transform-origin: left;
	}
	.mr.ref {
		animation: rise 450ms var(--ease) both;
		animation-delay: var(--d);
	}
	.sliders {
		display: flex;
		flex-wrap: wrap;
		gap: 1.2rem;
		align-items: end;
	}
	.sliders label {
		display: grid;
		gap: 0.25rem;
		font-size: var(--fs-md);
		min-width: 200px;
	}
	.chk {
		margin: 0 0.4rem;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
	}
	@keyframes grow {
		from {
			transform: scaleX(0.6);
			opacity: 0;
		}
	}
	@keyframes growx {
		from {
			transform: scaleX(0);
		}
	}
	@media (max-width: 700px) {
		.kvh,
		.kvr {
			grid-template-columns: 6rem 1fr 1fr 5rem;
		}
		.mr {
			grid-template-columns: 7rem 1fr 5rem;
		}
	}
</style>
