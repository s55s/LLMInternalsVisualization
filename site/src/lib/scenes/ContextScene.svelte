<script lang="ts">
	import ChartFrame from '$lib/charts/ChartFrame.svelte';
	import LineChart from '$lib/charts/LineChart.svelte';
	import TradeoffChart, { type TradeoffSeries } from '$lib/charts/TradeoffChart.svelte';
	import type { ChartSeries } from '$lib/charts/types';
	import Provenance from '$lib/components/Provenance.svelte';
	import contextData from '$lib/data/context_length.json';
	import {
		backendLabel,
		fmtBytes,
		fmtMs,
		fmtNum,
		fmtTokens,
		kvBytes,
		linearFit,
		med,
		REFERENCE_MODELS,
		statusOf
	} from '$lib/data/helpers';
	import internalsData from '$lib/data/internals.json';
	import { backendsOf, contextSeries } from '$lib/data/select';
	import type { Architecture, ContextLengthFile, InternalsFile } from '$lib/data/types';
	import { player } from '$lib/player/player.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import { loadTokenizer, type LiveToken } from '$lib/tokenizer';
	import AttentionMap from '$lib/viz/AttentionMap.svelte';
	import AttentionWindow from '$lib/viz/AttentionWindow.svelte';
	import TokenChips from '$lib/viz/TokenChips.svelte';
	import { gdur, startAnimation } from '$lib/player/motion';
	import { gsap } from 'gsap';
	import { fade } from 'svelte/transition';

	const ctx = contextData as unknown as ContextLengthFile;
	const I = (internalsData as unknown as InternalsFile).internals;
	const archs = (internalsData as unknown as InternalsFile).architectures ?? {};
	const main: Architecture | undefined = archs['qwen3-1.7b'];
	const hybrid: Architecture | undefined = archs['qwen3.5-2b'];

	const p = $derived(player.params);
	const view = $derived(String(p.view));

	// ---------------------------------------------------------------- tokens
	const sentence = I.sentence;
	const sTokens = I.tokens.map((t) => ({ text: t.text, id: t.id }));
	const rareStart = sentence.indexOf('unbelievably');
	const rareIdx = I.tokens
		.map((t, i) => ({ t, i }))
		.filter(({ t }) => t.span[1] > rareStart && t.span[0] < rareStart + 12)
		.map(({ i }) => i);
	const digitIdx = I.tokens
		.map((t, i) => ({ t, i }))
		.filter(({ t }) => /^\d$/.test(t.text.trim()))
		.map(({ i }) => i);

	// ---------------------------------------------------------------- attention reveal (scene-driven, both modes)
	const attn = $state({ rows: I.tokens.length });
	const PROMPT_ROWS = Math.min(12, I.tokens.length - 3);
	$effect(() => {
		if (view !== 'attention') return;
		const mode = String(p.attnAnim ?? 'reveal');
		const n = I.tokens.length;
		attn.rows = mode === 'phases' ? 0 : 1;
		const tl = startAnimation(() => {
			const tl = gsap.timeline();
			if (mode === 'phases') {
				// prefill: all prompt rows appear together; decode: one new row per step
				tl.to(attn, { rows: PROMPT_ROWS, duration: gdur(0.35), ease: 'power2.out', snap: { rows: 1 } });
				for (let r = PROMPT_ROWS + 1; r <= n; r++)
					tl.to(attn, { rows: r, duration: gdur(0.05) }, `+=${gdur(0.28)}`);
			} else {
				tl.to(attn, { rows: n, duration: gdur(2.4), ease: 'none', snap: { rows: 1 } });
			}
			return tl;
		});
		return () => tl.kill();
	});

	// ---------------------------------------------------------------- attention deep inside a longer text
	const LA = I.long_attention ?? null;
	const longHead = $derived(String(p.longHead ?? '5'));
	const longRows = $derived(LA ? (LA.heads[longHead] ?? Object.values(LA.heads)[0]) : []);
	const longClock = $state({ rows: 0 });
	$effect(() => {
		if (view !== 'attention-long' || !LA) return;
		longClock.rows = 0;
		const rows = longRows.length;
		const tw = startAnimation(() =>
			gsap.to(longClock, { rows, duration: gdur(3.5), delay: gdur(0.8), ease: 'none' })
		);
		return () => tw.kill();
	});

	// ---------------------------------------------------------------- split comparison
	const splits = $derived.by(() => {
		const chars = [...sentence].map((c) => ({ text: c }));
		const words = sentence.split(/(?<=\s)/).map((w) => ({ text: w }));
		return { char: chars, word: words, subword: sTokens };
	});
	const split = $derived(String(p.split) as 'char' | 'word' | 'subword');
	const vocabText = $derived(
		{
			char: '≈150K Unicode characters (or 256 bytes)',
			word: 'open-ended: millions of words, and new ones keep appearing',
			subword: `${fmtNum(main?.vocab)} pieces, fixed`
		}[split]
	);

	// ---------------------------------------------------------------- try your own
	const presetNames = Object.keys(I.presets);
	let custom = $state('');
	let live = $state<LiveToken[] | null>(null);
	let tokState = $state<'idle' | 'loading' | 'ready' | 'error'>('idle');
	async function ensureTokenizer() {
		if (tokState !== 'idle') return;
		tokState = 'loading';
		try {
			await loadTokenizer();
			tokState = 'ready';
		} catch {
			tokState = 'error';
		}
	}
	$effect(() => {
		const text = custom;
		if (!text || tokState !== 'ready') {
			live = null;
			return;
		}
		let cancelled = false;
		loadTokenizer().then((enc) => {
			if (!cancelled) live = enc(text);
		});
		return () => (cancelled = true);
	});
	const presetKey = $derived(String(p.preset ?? 'code'));
	const tryTokens = $derived(live ?? (I.presets[presetKey] ?? []).map((t) => ({ text: t.text, id: t.id })));
	const tryText = $derived(custom || I.presets_text[presetKey] || '');
	const charsPerToken = $derived(tryTokens.length ? [...tryText].length / tryTokens.length : 0);

	// ---------------------------------------------------------------- data for charts
	const hwBackends = $derived.by(() => {
		const all = backendsOf(ctx);
		const gpu = all.filter((b) => b !== 'cpu');
		if (settings.hardware === 'cpu') return all.includes('cpu') ? ['cpu'] : all.slice(0, 1);
		if (settings.hardware === 'gpu') return gpu.length ? gpu.slice(0, 1) : all.slice(0, 1);
		return all;
	});
	const variant = $derived(String(p.variant ?? 'f16'));
	const colorFor = (b: string) => (b === 'cpu' ? 'var(--cpu)' : 'var(--gpu)');
	const markerFor = (b: string) => (b === 'cpu' ? 'square' : 'circle') as 'square' | 'circle';

	function measuredSeries(
		metric: 'prefill_ms' | 'decode_ms',
		model = 'qwen3-1.7b',
		v = variant
	): ChartSeries[] {
		return hwBackends.map((b) => ({
			id: `${b}-${metric}-${model}`,
			label: `${backendLabel(b)}${model !== 'qwen3-1.7b' ? ' · Qwen3.5-2B' : ''}`,
			provenance: 'measured' as const,
			color: model === 'qwen3-1.7b' ? colorFor(b) : 'var(--c-purple)',
			marker: model === 'qwen3-1.7b' ? markerFor(b) : 'triangle',
			points: contextSeries(ctx, b, model, v).map((pt) => {
				const s = pt[metric];
				return {
					x: pt.n_ctx,
					y: med(s),
					lo: 'lo' in s ? s.lo : null,
					hi: 'hi' in s ? s.hi : null,
					status: statusOf(s)
				};
			})
		}));
	}

	const prefillSeries = $derived(measuredSeries('prefill_ms'));
	const decodeSeries = $derived.by(() => {
		const out = measuredSeries('decode_ms');
		// Inferred: linear fit of decode ms/token vs. depth, extended to 2× the largest measured context.
		for (const s of [...out]) {
			const ok = s.points.filter((q) => q.y != null) as { x: number; y: number }[];
			const fit = linearFit(
				ok.map((q) => q.x),
				ok.map((q) => q.y)
			);
			if (!fit || ok.length < 2) continue;
			const xmax = Math.max(...ok.map((q) => q.x));
			out.push({
				id: s.id + '-fit',
				label: `${s.label} (extrapolated)`,
				provenance: 'inferred',
				color: s.color,
				points: [xmax, xmax * 2, xmax * 4].map((x) => ({ x, y: fit.a + fit.b * x }))
			});
		}
		return out;
	});
	const kvSeries = $derived.by((): ChartSeries[] => {
		const out: ChartSeries[] = [];
		const b0 = hwBackends[0];
		if (b0) {
			out.push({
				id: 'kv-measured',
				label: 'Qwen3-1.7B, measured buffer',
				provenance: 'measured',
				color: 'var(--c-orange)',
				points: contextSeries(ctx, b0, 'qwen3-1.7b', 'f16').map((pt) => ({ x: pt.n_ctx, y: pt.kv_bytes }))
			});
		}
		const xs = [256, 1024, 4096, 16384, 32768, 65536, 131072];
		if (main) {
			out.push({
				id: 'kv-formula',
				label: 'Qwen3-1.7B, formula',
				provenance: 'computed',
				color: 'var(--c-orange)',
				points: xs.map((x) => ({ x, y: kvBytes(main, x) }))
			});
		}
		for (const r of REFERENCE_MODELS.filter((m) => m.name !== 'Qwen3 32B')) {
			out.push({
				id: 'kv-' + r.arch.model,
				label: `${r.name}, formula`,
				provenance: 'computed',
				color: r.name.includes('70B') ? 'var(--c-vermillion)' : 'var(--c-gray)',
				points: xs.map((x) => ({ x, y: kvBytes(r.arch, x) }))
			});
		}
		return out;
	});

	// Aside: hybrid vs. standard attention
	const hybridSeries = $derived.by((): ChartSeries[] => {
		const b0 = hwBackends[0];
		if (!b0) return [];
		const std = contextSeries(ctx, b0, 'qwen3-1.7b', 'f16');
		const hyb = contextSeries(ctx, b0, 'qwen3.5-2b', 'f16');
		return [
			{
				id: 'std',
				label: 'Qwen3-1.7B: KV-cache',
				provenance: 'measured',
				color: 'var(--c-orange)',
				points: std.map((q) => ({ x: q.n_ctx, y: q.kv_bytes }))
			},
			{
				id: 'hyb-kv',
				label: 'Qwen3.5-2B: KV-cache',
				provenance: 'measured',
				color: 'var(--c-purple)',
				marker: 'triangle',
				points: hyb.map((q) => ({ x: q.n_ctx, y: q.kv_bytes }))
			},
			{
				id: 'hyb-rs',
				label: 'Qwen3.5-2B: recurrent state',
				provenance: 'measured',
				color: 'var(--c-green)',
				marker: 'square',
				points: hyb.map((q) => ({ x: q.n_ctx, y: q.rs_bytes }))
			}
		];
	});
	const hybridDecode = $derived([
		...measuredSeries('decode_ms', 'qwen3-1.7b', 'f16'),
		...measuredSeries('decode_ms', 'qwen3.5-2b', 'f16')
	]);

	// Trade-off
	let latMetric = $state<'itl' | 'ttft'>('itl');
	const tradeoff = $derived(
		hwBackends.map((b): TradeoffSeries => ({
			id: b,
			label: backendLabel(b),
			color: colorFor(b),
			provenance: 'measured',
			points: contextSeries(ctx, b, 'qwen3-1.7b', variant)
				.filter((q) => q.weights_bytes != null && q.kv_bytes != null)
				.map((q) => {
					const s = latMetric === 'itl' ? q.decode_ms : q.prefill_ms;
					return {
						id: `${b}-${q.n_ctx}`,
						label: fmtTokens(q.n_ctx),
						memory: (q.weights_bytes ?? 0) + (q.kv_bytes ?? 0),
						latency: med(s) ?? 0,
						lo: 'lo' in s ? s.lo : null,
						hi: 'hi' in s ? s.hi : null
					};
				})
				.filter((q) => q.latency > 0)
		}))
	);
	const nOptions = $derived(
		[
			...new Set(hwBackends.flatMap((b) => contextSeries(ctx, b, 'qwen3-1.7b', variant).map((q) => q.n_ctx)))
		].sort((a, b) => a - b)
	);
	const nSel = $derived(
		nOptions.includes(Number(p.nSel)) ? Number(p.nSel) : (nOptions[Math.floor(nOptions.length / 2)] ?? 0)
	);
	const variants = $derived([
		...new Set(
			backendsOf(ctx).flatMap((b) => ctx.backends[b].series.filter((s) => !s.contrast).map((s) => s.variant))
		)
	]);
	const runs = ctx.runs;
	const ctxMax = main?.max_position_embeddings ?? 32768;

	function set(k: string, v: unknown) {
		player.userInteracted({ [k]: v });
	}
</script>

{#snippet hwNote()}
	<span class="hw-note">Hardware: {hwBackends.map(backendLabel).join(' + ')} · change in Settings</span>
{/snippet}

<div class="ctx">
	{#if view === 'tokens'}
		<div class="pane" in:fade>
			<p class="sentence">“{sentence}”</p>
			<TokenChips tokens={sTokens} anchor="chips" highlight={p.showRare ? [...rareIdx, ...digitIdx] : []} />
			{#if p.showRare}
				<div class="rare" data-anchor="rare" in:fade>
					<span class="mono">unbelievably</span> →
					{#each rareIdx as i (i)}<span class="piece mono">{I.tokens[i].text}</span>{/each}
					<span class="sep">·</span>
					<span class="mono">1,234</span> →
					{#each digitIdx as i (i)}<span class="piece mono">{I.tokens[i].text}</span>{/each}
				</div>
			{/if}
			<p class="fine">
				{sTokens.length} tokens for {[...sentence].length} characters · vocabulary of {fmtNum(main?.vocab)}
				<Provenance
					kind="computed"
					compact
					method="Tokenized with the model's own tokenizer (deterministic)."
				/>
			</p>
		</div>
	{:else if view === 'split'}
		<div class="pane" in:fade>
			<div
				class="seg"
				role="group"
				aria-label="Split text into"
				class:ghost={player.ghostControl === 'split'}
			>
				<button type="button" aria-pressed={split === 'char'} onclick={() => set('split', 'char')}>
					Characters
				</button>
				<button type="button" aria-pressed={split === 'word'} onclick={() => set('split', 'word')}>
					Words
				</button>
				<button type="button" aria-pressed={split === 'subword'} onclick={() => set('split', 'subword')}>
					Sub-word tokens
				</button>
			</div>
			<div class="split-row" data-anchor="split-row">
				{#key split}
					<TokenChips
						tokens={splits[split]}
						showIds={false}
						size={split === 'char' ? 'sm' : 'md'}
						stagger={split === 'char' ? 8 : 30}
					/>
				{/key}
			</div>
			<div class="bigstat" data-anchor="split-stat">
				<span><strong>{splits[split].length}</strong> pieces for this sentence</span>
				<span class="vocab">Vocabulary needed: {vocabText}</span>
				<Provenance
					kind="computed"
					compact
					method="Counts from splitting the sample sentence; sub-words use the Qwen3 tokenizer; vocabulary from the model config."
				/>
			</div>
		</div>
	{:else if view === 'try'}
		<div class="pane" in:fade>
			<div
				class="seg wrap"
				role="group"
				aria-label="Example text"
				class:ghost={player.ghostControl === 'preset'}
			>
				{#each presetNames as k (k)}
					<button
						type="button"
						aria-pressed={!custom && presetKey === k}
						onclick={() => {
							custom = '';
							set('preset', k);
						}}
					>
						{k}
					</button>
				{/each}
			</div>
			<label class="custom">
				<span>Or type your own (loads the real tokenizer, ~2–3 MB, on first use):</span>
				<input
					type="text"
					bind:value={custom}
					onfocus={ensureTokenizer}
					placeholder="Type something…"
					maxlength="400"
				/>
			</label>
			{#if tokState === 'loading'}<p class="fine">Loading tokenizer…</p>{/if}
			{#if tokState === 'error'}<p class="fine err">Could not load the tokenizer. Presets still work.</p>{/if}
			<p class="sentence small">“{tryText}”</p>
			<div data-anchor="try-chips"><TokenChips tokens={tryTokens} stagger={15} /></div>
			<p class="fine">
				{tryTokens.length} tokens · {charsPerToken.toFixed(1)} characters per token <Provenance
					kind="computed"
					compact
					method="Tokenized with the Qwen3 tokenizer (precomputed for presets, in your browser for your own text)."
				/>
			</p>
		</div>
	{:else if view === 'window'}
		<div class="pane" in:fade>
			<div class="tape-wrap" data-anchor="tape">
				<div class="tape-label">
					<span>Context window of Qwen3-1.7B</span><span class="mono">{fmtNum(ctxMax)} tokens</span>
				</div>
				<div class="tape">
					<div class="used" style="width:max(3px, {(sTokens.length / ctxMax) * 100}%)"></div>
					{#each [1024, 8192, 32768] as m (m)}
						<span class="mark" style="left:{(m / ctxMax) * 100}%"><span>{fmtTokens(m)}</span></span>
					{/each}
				</div>
				<div class="zoom">
					<span class="zl">Zoomed in: the first 64 slots</span>
					<div class="slots">
						{#each Array(64) as _, i (i)}<span class="slot" class:full={i < sTokens.length}></span>{/each}
					</div>
					<span class="fine">
						Our sentence: {sTokens.length} tokens = {((sTokens.length / ctxMax) * 100).toFixed(3)}% of the
						window.
					</span>
				</div>
			</div>
			<p class="fine">
				Window size from the model configuration <Provenance
					kind="computed"
					compact
					method="max_position_embeddings in the model's config.json."
				/>. Rough examples: a long email ≈ 1K tokens, a short story ≈ 8K, a small codebase can exceed 32K.
			</p>
		</div>
	{:else if view === 'attention'}
		{@const head = String(p.head ?? I.heads[0])}
		<div class="pane" in:fade>
			<div class="row-between">
				<div class="seg" role="group" aria-label="Attention head">
					{#each I.heads as h (h)}<button
							type="button"
							aria-pressed={head === String(h)}
							onclick={() => set('head', h)}
						>
							Head {h}
						</button>{/each}
				</div>
				<!-- beside the controls rather than under the map, so the map gets the height -->
				<p class="map-hint">
					Hover over a row to see which earlier tokens it looks at most. Hatched cells: hidden by the causal
					mask.
				</p>
				<Provenance
					kind="measured"
					method="Softmax attention weights of layer {I.layer} for the sample sentence, read out of Qwen3-1.7B (Transformers, FP32, CPU)."
					runs={(internalsData as unknown as InternalsFile).runs}
				/>
			</div>
			<AttentionMap
				anchor="attn"
				tokens={I.tokens.map((t) => t.text)}
				weights={I.qkv[head]?.attention ?? I.qkv[String(I.heads[0])].attention}
				rows={attn.rows}
			/>
		</div>
	{:else if view === 'attention-long'}
		<div class="pane" in:fade>
			{#if LA}
				<div class="row-between">
					<div class="seg" role="group" aria-label="Attention head">
						{#each Object.keys(LA.heads) as h (h)}<button
								type="button"
								aria-pressed={longHead === h}
								onclick={() => set('longHead', h)}
							>
								Head {h}
							</button>{/each}
					</div>
					<Provenance
						kind="measured"
						method="Softmax attention weights of layer {I.layer} for a window of tokens in the middle of a longer paragraph (Qwen3-1.7B, Transformers, FP32, CPU)."
						runs={(internalsData as unknown as InternalsFile).runs}
					/>
				</div>
				<AttentionWindow
					anchor="attn-long"
					tokens={LA.tokens}
					rows={longRows}
					window={LA.window}
					visible={Math.ceil(longClock.rows)}
				/>
			{/if}
		</div>
	{:else if view === 'costs'}
		{@const chart = String(p.chart ?? 'prefill')}
		<div class="pane" in:fade>
			<div class="row-between">
				{#if chart !== 'kv' && chart !== 'hybrid'}
					<div class="seg" role="group" aria-label="Weights precision">
						{#each variants as v (v)}<button
								type="button"
								aria-pressed={variant === v}
								onclick={() => set('variant', v)}
							>
								{v.toUpperCase()}
							</button>{/each}
					</div>
				{/if}
				{@render hwNote()}
			</div>
			{#key chart}
				<div in:fade={{ duration: 300 }}>
					{#if chart === 'prefill'}
						<div data-anchor="chart-prefill">
							<ChartFrame
								title="Prefill time (time to first token)"
								series={prefillSeries}
								xLabel="Prompt tokens"
								yLabel="time"
								xFormat={fmtTokens}
								yFormat={(v) => fmtMs(v)}
							>
								{#snippet badges()}<Provenance
										kind="measured"
										method="llama-bench prompt processing of N tokens; median of repetitions; band = interquartile range."
										{runs}
									/>{/snippet}
								<LineChart
									series={prefillSeries}
									xLabel="Prompt tokens"
									yLabel="time"
									xLog
									xFormat={fmtTokens}
									yFormat={(v) => fmtMs(v)}
									height={340}
									ariaLabel="Prefill time versus prompt length"
								/>
							</ChartFrame>
						</div>
					{:else if chart === 'decode'}
						<div data-anchor="chart-decode">
							<ChartFrame
								title="Decode time per token"
								series={decodeSeries}
								xLabel="Tokens already in context"
								yLabel="ms / token"
								xFormat={fmtTokens}
								yFormat={(v) => fmtMs(v)}
							>
								{#snippet badges()}<Provenance
										kind="measured"
										method="llama-bench generating 128 tokens at depth N."
										{runs}
									/><Provenance
										kind="inferred"
										method="Least-squares line through the measured points, extended to 2× and 4× the largest measured context."
										assumptions="Per-token decode cost stays linear in context length (KV reads dominate); ignores cache effects and models that cannot run that long."
									/>{/snippet}
								<LineChart
									series={decodeSeries}
									xLabel="Tokens already in context"
									yLabel="ms / token"
									xLog
									xFormat={fmtTokens}
									yFormat={(v) => fmtMs(v)}
									height={340}
									ariaLabel="Decode time per token versus context length"
								/>
							</ChartFrame>
						</div>
					{:else if chart === 'kv'}
						<div data-anchor="chart-kv">
							<ChartFrame
								title="KV-cache memory (16-bit)"
								series={kvSeries}
								xLabel="Tokens in context"
								yLabel="bytes"
								xFormat={fmtTokens}
								yFormat={(v) => fmtBytes(v, 0)}
							>
								{#snippet badges()}<Provenance
										kind="measured"
										method="KV buffer size reported by llama.cpp for a context of N tokens (it allocates in blocks of 256 cells)."
										{runs}
									/><Provenance
										kind="computed"
										method="2 × layers × KV heads × head dimension × 2 bytes × tokens, from each model's published config. Qwen3-1.7B supports 32K natively; beyond that only with RoPE scaling."
									/>{/snippet}
								<LineChart
									series={kvSeries}
									xLabel="Tokens in context"
									yLabel="bytes"
									xLog
									yLog
									yBase={2}
									xFormat={fmtTokens}
									yFormat={(v) => fmtBytes(v, 0)}
									height={360}
									ariaLabel="KV-cache memory versus context length"
								/>
							</ChartFrame>
						</div>
					{:else}
						<div class="aside" data-anchor="aside">
							<p>
								<strong>Qwen3.5-2B</strong> keeps a KV-cache in only {hybrid?.full_attention_layers ?? 6} of its
								{hybrid?.layers ?? 24} layers. The others use <em>Gated DeltaNet</em> linear attention with a fixed-size
								state that does not grow with the context.
							</p>
							<ChartFrame
								title="Memory that grows with context"
								series={hybridSeries}
								xLabel="Tokens"
								yLabel="bytes"
								xFormat={fmtTokens}
								yFormat={(v) => fmtBytes(v, 0)}
							>
								{#snippet badges()}<Provenance
										kind="measured"
										method="KV and recurrent-state buffer sizes reported by llama.cpp."
										{runs}
									/>{/snippet}
								<LineChart
									series={hybridSeries}
									xLabel="Tokens"
									yLabel="bytes"
									xLog
									yLog
									yBase={2}
									xFormat={fmtTokens}
									yFormat={(v) => fmtBytes(v, 0)}
									height={300}
									ariaLabel="KV and recurrent state memory of Qwen3 vs Qwen3.5"
								/>
							</ChartFrame>
							{#if player.mode === 'explore'}
								<details>
									<summary>Decode speed of both models</summary>
									<LineChart
										series={hybridDecode}
										xLabel="Tokens in context"
										yLabel="ms / token"
										xLog
										xFormat={fmtTokens}
										yFormat={(v) => fmtMs(v)}
										height={280}
										ariaLabel="Decode time Qwen3 vs Qwen3.5"
									/>
								</details>
							{/if}
						</div>
					{/if}
				</div>
			{/key}
		</div>
	{:else if view === 'tradeoff'}
		<div class="pane" in:fade>
			<div class="row-between">
				<div class="controls">
					<div class="seg" role="group" aria-label="Latency metric">
						<button type="button" aria-pressed={latMetric === 'itl'} onclick={() => (latMetric = 'itl')}>
							Per-token latency
						</button>
						<button type="button" aria-pressed={latMetric === 'ttft'} onclick={() => (latMetric = 'ttft')}>
							Time to first token
						</button>
					</div>
					<div class="seg" role="group" aria-label="Weights precision">
						{#each variants as v (v)}<button
								type="button"
								aria-pressed={variant === v}
								onclick={() => set('variant', v)}
							>
								{v.toUpperCase()}
							</button>{/each}
					</div>
				</div>
				{@render hwNote()}
			</div>
			<label class="slider" class:ghost={player.ghostControl === 'nSel'}>
				<span>Context length: <strong>{fmtTokens(nSel)}</strong> tokens</span>
				<input
					type="range"
					min="0"
					max={Math.max(0, nOptions.length - 1)}
					step="1"
					value={nOptions.indexOf(nSel)}
					oninput={(e) => set('nSel', nOptions[Number(e.currentTarget.value)])}
				/>
			</label>
			<ChartFrame title="Latency vs. memory as the context grows" series={[]} xLabel="" yLabel="">
				{#snippet badges()}<Provenance
						kind="measured"
						method="Memory = weights + KV buffers reported by llama.cpp; latency = llama-bench at that context size."
						{runs}
					/>{/snippet}
				<TradeoffChart
					anchor="tradeoff"
					series={tradeoff}
					selected={hwBackends.map((b) => `${b}-${nSel}`)[0]}
					latencyLabel={latMetric === 'itl' ? 'ms per token' : 'time to first token'}
					latencyFormat={(v) => fmtMs(v)}
					logY
					ariaLabel="Latency versus memory for growing context"
					onSelect={(id) => set('nSel', Number(id.split('-').pop()))}
				/>
			</ChartFrame>
		</div>
	{/if}
</div>

<style>
	.ctx {
		min-height: 380px;
	}
	.pane {
		display: grid;
		gap: 0.9rem;
		min-width: 0;
	}
	.sentence {
		margin: 0;
		font-size: var(--fs-xl);
		font-style: italic;
		color: var(--text-muted);
	}
	.sentence.small {
		font-size: var(--fs-md);
	}
	.rare {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
		padding: 0.6rem 0.75rem;
		border-radius: var(--radius);
		background: var(--surface-2);
		font-size: var(--fs-sm);
		width: fit-content;
		max-width: 100%;
	}
	.piece {
		padding: 0.1rem 0.4rem;
		border: 1px solid var(--c-blue);
		border-radius: 6px;
		background: color-mix(in srgb, var(--c-blue) 12%, var(--surface));
		white-space: pre;
	}
	.sep {
		color: var(--text-faint);
		margin: 0 0.3rem;
	}
	.fine {
		margin: 0;
		font-size: var(--fs-xs);
		color: var(--text-faint);
	}
	.fine.err {
		color: var(--c-vermillion);
	}
	.bigstat {
		display: grid;
		gap: 0.35rem;
		padding: 0.9rem 1.1rem;
		border-radius: var(--radius);
		background: var(--surface-2);
		font-size: var(--fs-lg);
	}
	.bigstat strong {
		font-size: 2rem;
		font-variant-numeric: tabular-nums;
		margin-right: 0.3rem;
	}
	.bigstat .vocab {
		font-size: var(--fs-md);
		color: var(--text-muted);
	}
	.split-row {
		min-height: 8rem;
	}
	.ghost {
		box-shadow: 0 0 0 3px var(--glow);
		border-radius: var(--radius-sm);
		transition: box-shadow var(--dur) var(--ease);
	}
	.seg.wrap button {
		text-transform: capitalize;
	}
	.custom {
		display: grid;
		gap: 0.3rem;
		font-size: var(--fs-sm);
		color: var(--text-muted);
	}
	.custom input {
		padding: 0.55rem 0.7rem;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-sm);
		background: var(--bg);
		color: var(--text);
		font: inherit;
	}
	.tape-wrap {
		display: grid;
		gap: 0.6rem;
	}
	.tape-label {
		display: flex;
		justify-content: space-between;
		font-size: var(--fs-sm);
		font-weight: 600;
	}
	.tape {
		position: relative;
		height: 34px;
		border-radius: 8px;
		background: repeating-linear-gradient(90deg, var(--surface-2) 0 6px, var(--surface-3) 6px 7px);
		border: 1px solid var(--border);
	}
	.used {
		position: absolute;
		inset: 0 auto 0 0;
		background: var(--c-blue);
		border-radius: 7px 0 0 7px;
	}
	.mark {
		position: absolute;
		top: 100%;
		height: 8px;
		border-left: 1px solid var(--text-faint);
	}
	.mark span {
		position: absolute;
		top: 8px;
		transform: translateX(-50%);
		font-size: var(--fs-xs);
		color: var(--text-faint);
	}
	.zoom {
		display: grid;
		gap: 0.3rem;
		margin-top: 1.2rem;
	}
	.zl {
		font-size: var(--fs-xs);
		color: var(--text-muted);
	}
	.slots {
		display: grid;
		grid-template-columns: repeat(32, 1fr);
		gap: 2px;
		max-width: 640px;
	}
	.slot {
		aspect-ratio: 1;
		border-radius: 2px;
		background: var(--surface-3);
	}
	.slot.full {
		background: var(--c-blue);
	}
	.map-hint {
		flex: 1 1 16rem;
		margin: 0;
		font-size: var(--fs-xs);
		line-height: 1.35;
		color: var(--text-faint);
	}
	.row-between {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
	}
	.controls {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.hw-note {
		font-size: var(--fs-xs);
		color: var(--text-faint);
	}
	.aside {
		padding: 0.6rem 0.85rem;
		border: 1px dashed var(--border-strong);
		border-radius: var(--radius);
		background: var(--surface-2);
	}
	.aside summary {
		cursor: pointer;
		font-weight: 600;
	}
	.aside p {
		font-size: var(--fs-sm);
		color: var(--text-muted);
		margin: 0.6rem 0;
	}
	.slider {
		display: grid;
		gap: 0.25rem;
		max-width: 420px;
		font-size: var(--fs-sm);
	}
	.mono {
		font-family: var(--font-mono);
	}
</style>
