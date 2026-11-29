<script lang="ts">
	import ChartFrame from '$lib/charts/ChartFrame.svelte';
	import TradeoffChart, { type TradeoffSeries } from '$lib/charts/TradeoffChart.svelte';
	import Provenance from '$lib/components/Provenance.svelte';
	import contextData from '$lib/data/context_length.json';
	import { backendLabel, fmtBytes, fmtMs, fmtNum, fmtTokens, med } from '$lib/data/helpers';
	import quantData from '$lib/data/quantization.json';
	import { backendsOf } from '$lib/data/select';
	import type { ContextLengthFile, QuantizationFile } from '$lib/data/types';
	import { gdur } from '$lib/player/motion';
	import { player } from '$lib/player/player.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import NumberLine from '$lib/viz/NumberLine.svelte';
	import { gsap } from 'gsap';
	import { fade } from 'svelte/transition';

	const Q = quantData as unknown as QuantizationFile;
	const CTX = contextData as unknown as ContextLengthFile;
	const IV = Q.interval;
	const p = $derived(player.params);
	const view = $derived(String(p.view));
	const set = (k: string, v: unknown) => player.userInteracted({ [k]: v });

	const LABEL: Record<string, string> = {
		f16: 'FP16',
		q8_0: 'INT8 (Q8_0)',
		q4_0: 'INT4 (Q4_0)',
		'q4_0-imat': 'INT4 calibrated',
		q4_k_m: 'Q4_K_M (mixed)'
	};
	const BITS: Record<string, number> = { f16: 16, q8_0: 8.5, q4_0: 4.5, 'q4_0-imat': 4.5, q4_k_m: 4.8 };

	// ------------------------------------------------------------ interval animation
	const anim = $state({ t: 1 });
	const bits = $derived(Number(p.bits) === 4 ? 4 : 8);
	const blockKey = $derived(String(p.block) === 'outlier' ? 'outlier' : 'typical');
	const scaleMode = $derived(String(p.scaleMode) === 'tensor' ? 'tensor' : 'block');
	$effect(() => {
		if (view !== 'interval') return;
		void bits;
		void blockKey;
		void scaleMode;
		anim.t = 0;
		const tw = gsap.to(anim, { t: 1, duration: gdur(1.4), delay: gdur(0.5), ease: 'power2.inOut' });
		return () => tw.kill();
	});
	const blk = $derived(IV ? IV.blocks[blockKey] : null);
	const qd = $derived.by(() => {
		if (!blk) return null;
		const key = (scaleMode === 'tensor' ? 'per_tensor_int' : 'int') + bits;
		return blk[key as 'int8' | 'int4' | 'per_tensor_int8' | 'per_tensor_int4'];
	});
	const range = $derived(
		!blk || !IV ? 1 : scaleMode === 'tensor' ? IV.tensor_absmax : Math.max(...blk.values.map(Math.abs)) * 1.05
	);
	const qmin = $derived(bits === 8 ? (scaleMode === 'tensor' ? -128 : -127) : -8);
	const qmax = $derived(bits === 8 ? 127 : 7);
	const rmse = $derived(
		qd && blk
			? Math.sqrt(blk.values.reduce((s, v, i) => s + (qd.dequant[i] - v) ** 2, 0) / blk.values.length)
			: 0
	);
	const usedLevels = $derived(qd ? new Set(qd.q).size : 0);

	// ------------------------------------------------------------ measured
	const hw = $derived.by(() => {
		const all = backendsOf(Q);
		const gpu = all.filter((b) => b !== 'cpu');
		if (settings.hardware === 'cpu') return all.includes('cpu') ? ['cpu'] : all.slice(0, 1);
		if (settings.hardware === 'gpu') return gpu.length ? gpu.slice(0, 1) : all.slice(0, 1);
		return all;
	});
	const depth = $derived(Number(p.depth));
	const depths = $derived(
		[...new Set(hw.flatMap((b) => Q.backends[b].variants.flatMap((v) => v.decode.map((d) => d.depth))))].sort(
			(a, b) => a - b
		)
	);
	const variantsOf = (b: string) => Q.backends[b]?.variants ?? [];
	const decodeTps = (b: string, v: string) =>
		med(
			variantsOf(b)
				.find((x) => x.variant === v)
				?.decode.find((d) => d.depth === depth)?.tps
		);
	const maxDec = $derived(
		Math.max(1, ...hw.flatMap((b) => variantsOf(b).map((v) => decodeTps(b, v.variant) ?? 0)))
	);
	const maxPre = $derived(
		Math.max(1, ...hw.flatMap((b) => variantsOf(b).map((v) => med(v.prefill_tps) ?? 0)))
	);
	const maxFile = $derived(Math.max(1, ...hw.flatMap((b) => variantsOf(b).map((v) => v.file_bytes ?? 0))));
	const quality = Q.quality?.variants ?? [];
	const qOf = (v: string) => quality.find((x) => x.variant === v);

	// ------------------------------------------------------------ KV cache quantization
	const kvBackends = $derived(hw.filter((b) => CTX.backends[b]));
	const kvCtxs = $derived(
		[...new Set(kvBackends.flatMap((b) => CTX.backends[b].kv_quant.map((k) => k.n_ctx)))].sort(
			(a, b) => a - b
		)
	);
	const kvCtx = $derived(
		kvCtxs.includes(Number(p.kvCtx)) ? Number(p.kvCtx) : (kvCtxs[kvCtxs.length - 1] ?? 0)
	);

	// ------------------------------------------------------------ trade-off
	const tradeoff = $derived(
		hw.map((b): TradeoffSeries => ({
			id: b,
			label: backendLabel(b),
			color: b === 'cpu' ? 'var(--cpu)' : 'var(--gpu)',
			provenance: 'measured',
			connect: false,
			points: variantsOf(b)
				.map((v) => {
					const d = v.decode.find((x) => x.depth === depths[0])?.ms;
					return {
						id: `${b}-${v.variant}`,
						label: LABEL[v.variant] ?? v.variant,
						memory: v.weights_bytes ?? v.file_bytes ?? 0,
						latency: med(d) ?? 0,
						size: qOf(v.variant)?.kld ?? undefined
					};
				})
				.filter((x) => x.latency > 0)
		}))
	);
</script>

{#snippet bar(value: number | null, max: number, label: string, cls = '')}
	<span class="bar {cls}"><span style="width:{((value ?? 0) / max) * 100}%"></span></span><span class="bv">
		{label}
	</span>
{/snippet}

<div class="qz">
	{#if view === 'bytes'}
		<div class="pane" in:fade>
			<div class="bytes" data-anchor="bytes">
				{#each [['FP16', 16, 'var(--c-gray)'], ['INT8', 8, 'var(--c-blue)'], ['INT4', 4, 'var(--c-green)']] as [n, b, c] (n)}
					<div class="byterow">
						<span class="bn">{n}</span>
						<span class="bitbox">
							{#each Array(Number(b)) as _, i (i)}<span
									class="bit"
									style="background:{c}; animation-delay:{i * 30}ms"
								></span>{/each}
						</span>
						<span class="bv">{Number(b) / 8} byte{Number(b) === 8 ? '' : 's'}</span>
					</div>
				{/each}
			</div>
			<div class="sizes" data-anchor="sizes">
				<div class="cap">
					<strong>Qwen3-1.7B model file</strong><Provenance
						kind="measured"
						method="Size of each GGUF file produced by llama-quantize from the same 16-bit weights."
						runs={Q.runs}
					/>
				</div>
				{#each variantsOf(hw[0] ?? '') as v (v.variant)}
					<div class="brow">
						<span class="bn">{LABEL[v.variant] ?? v.variant}</span>
						{@render bar(v.file_bytes, maxFile, fmtBytes(v.file_bytes), v.variant)}
					</div>
				{/each}
			</div>
		</div>
	{:else if view === 'interval'}
		<div class="pane" in:fade>
			<div class="ctrl">
				<div class="seg" role="group" aria-label="Integer width" class:ghost={player.ghostControl === 'bits'}>
					<button type="button" aria-pressed={bits === 8} onclick={() => set('bits', 8)}>INT8</button>
					<button type="button" aria-pressed={bits === 4} onclick={() => set('bits', 4)}>INT4</button>
				</div>
				<div class="seg" role="group" aria-label="Scale" class:ghost={player.ghostControl === 'scaleMode'}>
					<button
						type="button"
						aria-pressed={scaleMode === 'block'}
						onclick={() => set('scaleMode', 'block')}
					>
						Scale per block of 32
					</button>
					<button
						type="button"
						aria-pressed={scaleMode === 'tensor'}
						onclick={() => set('scaleMode', 'tensor')}
					>
						One scale per tensor
					</button>
				</div>
				<div class="seg" role="group" aria-label="Block">
					<button type="button" aria-pressed={blockKey === 'typical'} onclick={() => set('block', 'typical')}>
						Typical block
					</button>
					<button type="button" aria-pressed={blockKey === 'outlier'} onclick={() => set('block', 'outlier')}>
						Block with an outlier
					</button>
				</div>
			</div>
			{#if blk && qd}
				<NumberLine
					anchor="numberline"
					values={blk.values}
					dequant={qd.dequant}
					ints={qd.q}
					scale={qd.scale}
					{qmin}
					{qmax}
					snap={anim.t}
					{range}
					ariaLabel="32 weights snapping to a {bits}-bit integer grid"
				/>
				<div class="stats">
					<span>Levels used: <strong>{usedLevels}</strong> of {qmax - qmin + 1}</span>
					<span>RMS error: <strong class="mono">{rmse.toExponential(2)}</strong></span>
					<span>
						Bits per weight: <strong>{scaleMode === 'block' ? (bits === 8 ? 8.5 : 4.5) : bits}</strong>
					</span>
					<Provenance
						kind="computed"
						method="Real weights from {IV?.tensor} (row {blk.row}, block {blk.block}) quantized with the exact Q8_0/Q4_0 rounding rules; verified bit-for-bit against llama.cpp's output. Per-tensor variant: symmetric absmax over the whole tensor."
					/>
				</div>
			{/if}
		</div>
	{:else if view === 'compute'}
		<div class="pane" in:fade>
			<div class="mm" data-anchor="matmul">
				<div class="mm-col">
					<span class="mm-t">In memory (one block)</span>
					<span class="packed">
						{#each Array(32) as _, i (i)}<span class="nib"></span>{/each}<span class="sc">scale</span>
					</span>
					<span class="mm-s">32 × 4-bit integers + one 16-bit scale = 18 bytes</span>
				</div>
				<span class="arrow">→</span>
				<div class="mm-col">
					<span class="mm-t">Unpacked on the fly</span>
					<span class="mm-f">wᵢ = qᵢ × scale</span>
					<span class="mm-s">in registers, never written back</span>
				</div>
				<span class="arrow">→</span>
				<div class="mm-col">
					<span class="mm-t">Dot product</span>
					<span class="mm-f">y = Σ wᵢ · xᵢ</span>
					<span class="mm-s">x = activations (INT8 on CPU, FP16 on GPU)</span>
				</div>
			</div>
			<p class="fine">
				Decode reads every weight once per token: bytes moved per token ≈ model size. That is why the measured
				speed follows file size.
			</p>
		</div>
	{:else if view === 'measured'}
		<div class="pane" in:fade>
			<div class="ctrl">
				<div class="seg" role="group" aria-label="Context depth">
					{#each depths as d (d)}<button
							type="button"
							aria-pressed={depth === d}
							onclick={() => set('depth', d)}
						>
							decode at {fmtTokens(d)} context
						</button>{/each}
				</div>
			</div>
			<div class="grid2">
				<div class="panel" data-anchor="chart-speed">
					<div class="cap">
						<strong>Decode speed (tokens/s)</strong><Provenance
							kind="measured"
							method="llama-bench, 128 generated tokens at the selected depth; median of repetitions."
							runs={Q.runs}
						/>
					</div>
					{#each hw as b (b)}
						<span class="hwl">{backendLabel(b)}</span>
						{#each variantsOf(b) as v (v.variant)}
							<div class="brow">
								<span class="bn">{LABEL[v.variant] ?? v.variant}</span>{@render bar(
									decodeTps(b, v.variant),
									maxDec,
									fmtNum(decodeTps(b, v.variant), 0),
									v.variant
								)}
							</div>
						{/each}
					{/each}
				</div>
				<div class="panel">
					<div class="cap">
						<strong>
							Prefill speed (tokens/s, {Q.backends[hw[0] ?? '']?.prefill_tokens ?? 512}-token prompt)
						</strong><Provenance kind="measured" method="llama-bench prompt processing." runs={Q.runs} />
					</div>
					{#each hw as b (b)}
						<span class="hwl">{backendLabel(b)}</span>
						{#each variantsOf(b) as v (v.variant)}
							<div class="brow">
								<span class="bn">{LABEL[v.variant] ?? v.variant}</span>{@render bar(
									med(v.prefill_tps),
									maxPre,
									fmtNum(med(v.prefill_tps), 0),
									v.variant
								)}
							</div>
						{/each}
					{/each}
				</div>
			</div>
			<div class="panel" data-anchor="quality">
				<div class="cap">
					<strong>Quality vs. the 16-bit model</strong><Provenance
						kind="measured"
						method="llama-perplexity on WikiText-2 test ({Q.quality?.chunks ?? '?'} chunks × {Q.quality
							?.ctx ?? '?'} tokens); every variant scored against the same saved FP16 logits."
						runs={Q.runs.filter((r) => r.part === 'quality')}
					/>
				</div>
				<table class="qt">
					<thead>
						<tr>
							<th>Variant</th><th>Bits / weight</th><th>Perplexity ↓</th><th>KL divergence ↓</th><th>
								Same top token
							</th>
						</tr>
					</thead>
					<tbody>
						{#each quality as q (q.variant)}
							<tr>
								<th>{LABEL[q.variant] ?? q.variant}</th><td>{BITS[q.variant] ?? '–'}</td><td>
									{q.ppl?.toFixed(3) ?? '–'}{#if q.ppl_err}
										<small>± {q.ppl_err.toFixed(2)}</small>{/if}
								</td><td>{q.kld != null ? Math.max(0, q.kld).toFixed(4) : '–'}</td><td>
									{q.same_top_pct != null ? q.same_top_pct.toFixed(1) + '%' : '–'}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</div>
	{:else if view === 'kvq'}
		<div class="pane" in:fade data-anchor="kvq">
			<div class="seg" role="group" aria-label="Context">
				{#each kvCtxs as n (n)}<button
						type="button"
						aria-pressed={kvCtx === n}
						onclick={() => set('kvCtx', n)}
					>
						{fmtTokens(n)} context
					</button>{/each}
			</div>
			{#each kvBackends as b (b)}
				{@const rows = CTX.backends[b].kv_quant.filter((k) => k.n_ctx === kvCtx)}
				{@const mx = Math.max(1, ...rows.map((r) => r.kv_bytes ?? 0))}
				{@const mt = Math.max(1, ...rows.map((r) => med(r.decode_tps) ?? 0))}
				<div class="panel">
					<div class="cap">
						<strong>{backendLabel(b)} · KV-cache at {fmtTokens(kvCtx)} tokens</strong><Provenance
							kind="measured"
							method="KV buffer size and decode speed (llama-bench at that depth) for each cache type; weights stay FP16."
							runs={CTX.runs}
						/>
					</div>
					{#each rows as r (r.cache_type)}
						<div class="brow3">
							<span class="bn">{r.cache_type.toUpperCase()}</span>
							{@render bar(r.kv_bytes, mx, fmtBytes(r.kv_bytes), 'kv')}
							{@render bar(med(r.decode_tps), mt, `${fmtNum(med(r.decode_tps), 0)} tok/s`)}
						</div>
					{/each}
				</div>
			{/each}
		</div>
	{:else if view === 'tradeoff'}
		<div class="pane" in:fade>
			<ChartFrame title="Latency vs. memory per weight format" series={[]} xLabel="" yLabel="">
				{#snippet badges()}<Provenance
						kind="measured"
						method="Memory = weight buffers reported by llama.cpp; latency = decode ms/token at {fmtTokens(
							depths[0] ?? 512
						)} context; marker size = KL divergence vs. FP16."
						runs={Q.runs}
					/>{/snippet}
				<TradeoffChart
					anchor="tradeoff"
					series={tradeoff}
					latencyLabel="ms per token"
					latencyFormat={(v) => fmtMs(v)}
					ariaLabel="Latency versus memory for each quantization format"
				/>
			</ChartFrame>
			<p class="fine">Bigger marker = larger KL divergence from FP16 (more quality loss).</p>
		</div>
	{/if}
</div>

<style>
	.pane {
		display: grid;
		gap: 0.9rem;
		min-width: 0;
	}
	.cap {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 0.4rem;
		font-size: var(--fs-sm);
		margin-bottom: 0.4rem;
	}
	.fine {
		margin: 0;
		font-size: var(--fs-xs);
		color: var(--text-faint);
	}
	.mono {
		font-family: var(--font-mono);
	}
	.ctrl {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.ghost {
		box-shadow: 0 0 0 3px var(--glow);
		border-radius: var(--radius-sm);
	}
	.bytes {
		display: grid;
		gap: 0.5rem;
	}
	.byterow {
		display: grid;
		grid-template-columns: 4rem auto 5rem;
		align-items: center;
		gap: 0.75rem;
	}
	.bitbox {
		display: flex;
		gap: 3px;
	}
	.bit {
		width: 20px;
		height: 26px;
		border-radius: 4px;
		animation: pop 350ms var(--ease) both;
	}
	.bn {
		font-size: var(--fs-sm);
		font-weight: 600;
	}
	.bv {
		font-size: var(--fs-sm);
		font-variant-numeric: tabular-nums;
		color: var(--text-muted);
	}
	.sizes,
	.panel {
		padding: 0.75rem;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
	}
	.brow,
	.brow3 {
		display: grid;
		grid-template-columns: 8.5rem 1fr 5rem;
		gap: 0.5rem;
		align-items: center;
		margin: 3px 0;
	}
	.brow3 {
		grid-template-columns: 4rem 1fr 5rem 1fr 6rem;
	}
	.bar {
		height: 14px;
		border-radius: 3px;
		background: var(--surface-2);
		overflow: hidden;
	}
	.bar span {
		display: block;
		height: 100%;
		background: var(--c-blue);
		transition: width 600ms var(--ease);
	}
	.bar.f16 span {
		background: var(--c-gray);
	}
	.bar.q4_0 span,
	.bar.q4_0-imat span,
	.bar.q4_k_m span {
		background: var(--c-green);
	}
	.bar.q4_0-imat span {
		background: repeating-linear-gradient(
			135deg,
			var(--c-green) 0 5px,
			color-mix(in srgb, var(--c-green) 50%, var(--surface)) 5px 9px
		);
	}
	.bar.kv span {
		background: repeating-linear-gradient(
			135deg,
			var(--c-orange) 0 5px,
			color-mix(in srgb, var(--c-orange) 45%, var(--surface)) 5px 9px
		);
	}
	.hwl {
		display: block;
		margin-top: 0.4rem;
		font-size: var(--fs-xs);
		font-weight: 650;
		color: var(--text-faint);
		text-transform: uppercase;
		letter-spacing: 0.06em;
	}
	.stats {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem 1.2rem;
		align-items: center;
		font-size: var(--fs-sm);
	}
	.grid2 {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
		gap: 0.75rem;
	}
	.qt {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--fs-sm);
	}
	.qt th,
	.qt td {
		padding: 0.35rem 0.5rem;
		border-bottom: 1px solid var(--border);
		text-align: right;
	}
	.qt th:first-child {
		text-align: left;
	}
	.qt thead th {
		font-size: var(--fs-xs);
		color: var(--text-faint);
	}
	.qt small {
		color: var(--text-faint);
	}
	.mm {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.8rem;
	}
	.mm-col {
		display: grid;
		gap: 0.35rem;
		padding: 0.8rem;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface-2);
		animation: pop 500ms var(--ease) both;
	}
	.mm-col:nth-of-type(2) {
		animation-delay: 500ms;
	}
	.mm-col:nth-of-type(3) {
		animation-delay: 1000ms;
	}
	.mm-t {
		font-weight: 650;
		font-size: var(--fs-sm);
	}
	.mm-f {
		font-family: var(--font-mono);
		font-size: var(--fs-lg);
	}
	.mm-s {
		font-size: var(--fs-xs);
		color: var(--text-muted);
	}
	.packed {
		display: flex;
		gap: 2px;
		align-items: center;
	}
	.nib {
		width: 6px;
		height: 18px;
		border-radius: 2px;
		background: var(--c-green);
	}
	.sc {
		margin-left: 6px;
		padding: 0.1rem 0.35rem;
		border-radius: 4px;
		background: var(--c-orange);
		color: var(--bg);
		font-size: var(--fs-xs);
	}
	.arrow {
		font-size: 1.4rem;
		color: var(--text-faint);
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.9);
		}
	}
	@media (max-width: 600px) {
		.brow3 {
			grid-template-columns: 3.5rem 1fr 4.5rem;
		}
		.brow3 > :nth-child(4),
		.brow3 > :nth-child(5) {
			grid-column: 2 / span 2;
		}
	}
</style>
