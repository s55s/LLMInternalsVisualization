<!--
  The trade-off map (§8.6): every technique as (memory ratio, latency ratio) against its own baseline, from its own
  experiment. Ratios never mix numbers from different experiments.
-->
<script lang="ts">
	import Provenance from '$lib/components/Provenance.svelte';
	import { base } from '$app/paths';
	import batchData from '$lib/data/batching.json';
	import contextData from '$lib/data/context_length.json';
	import { backendLabel, fmtTokens, med } from '$lib/data/helpers';
	import kvData from '$lib/data/kv_cache.json';
	import quantData from '$lib/data/quantization.json';
	import { backendsOf, contextSeries } from '$lib/data/select';
	import specData from '$lib/data/speculative.json';
	import type {
		BatchingFile,
		ContextLengthFile,
		KvCacheFile,
		QuantizationFile,
		RunRef,
		SpeculativeFile
	} from '$lib/data/types';
	import { player } from '$lib/player/player.svelte';
	import { settings } from '$lib/stores/settings.svelte';

	const CTX = contextData as unknown as ContextLengthFile;
	const KV = kvData as unknown as KvCacheFile;
	const Q = quantData as unknown as QuantizationFile;
	const S = specData as unknown as SpeculativeFile;
	const B = batchData as unknown as BatchingFile;

	interface Pt {
		id: string;
		label: string;
		section: string;
		mem: number;
		lat: number;
		note: string;
		color: string;
		runs: RunRef[];
	}
	const pick = (keys: string[]) =>
		settings.hardware === 'cpu'
			? keys.includes('cpu')
				? 'cpu'
				: keys[0]
			: (keys.find((k) => k !== 'cpu') ?? keys[0]);

	const points = $derived.by((): Pt[] => {
		const out: Pt[] = [];
		// Context growth: largest vs. smallest measured context
		const cb = pick(backendsOf(CTX));
		const cs = cb
			? contextSeries(CTX, cb, 'qwen3-1.7b', 'f16').filter(
					(q) => med(q.decode_ms) != null && q.kv_bytes != null
				)
			: [];
		if (cs.length >= 2) {
			const a = cs[0];
			const z = cs[cs.length - 1];
			out.push({
				id: 'ctx',
				label: `Context ${fmtTokens(a.n_ctx)} → ${fmtTokens(z.n_ctx)}`,
				section: '/context-length',
				mem: ((z.weights_bytes ?? 0) + (z.kv_bytes ?? 0)) / ((a.weights_bytes ?? 0) + (a.kv_bytes ?? 0)),
				lat: med(z.decode_ms)! / med(a.decode_ms)!,
				note: `${backendLabel(cb!)}, decode ms/token`,
				color: 'var(--c-gray)',
				runs: CTX.runs
			});
		}
		// KV-cache on vs. off at the longest prompt measured both ways
		const dev = Object.keys(KV.devices)[0];
		if (dev) {
			const pts = KV.devices[dev].points;
			const pls = [...new Set(pts.map((q) => q.prompt_len))]
				.filter((pl) =>
					pts.some((q) => q.prompt_len === pl && !q.use_cache && med(q.per_token_ms_stat) != null)
				)
				.sort((a, b) => a - b);
			const pl = pls[pls.length - 1];
			const on = pts.find((q) => q.prompt_len === pl && q.use_cache);
			const off = pts.find((q) => q.prompt_len === pl && !q.use_cache);
			const wb = KV.devices[dev].weights_bytes;
			if (on && off && med(on.per_token_ms_stat) && med(off.per_token_ms_stat) && on.cache_bytes && wb) {
				out.push({
					id: 'kv',
					label: 'KV-cache on (vs. off)',
					section: '/kv-cache',
					mem: (wb + on.cache_bytes) / wb,
					lat: med(on.per_token_ms_stat)! / med(off.per_token_ms_stat)!,
					note: `${dev.toUpperCase()}, ${pl}-token prompt, weights + cache tensors`,
					color: 'var(--c-orange)',
					runs: KV.runs
				});
			}
		}
		// Quantization vs. FP16
		const qb = pick(backendsOf(Q));
		const vs = qb ? Q.backends[qb].variants : [];
		const f16 = vs.find((v) => v.variant === 'f16');
		for (const [v, lbl, col] of [
			['q8_0', 'INT8 weights', 'var(--c-blue)'],
			['q4_0', 'INT4 weights', 'var(--c-green)']
		] as const) {
			const x = vs.find((q) => q.variant === v);
			const lf = med(f16?.decode[0]?.ms);
			const lx = med(x?.decode[0]?.ms);
			if (f16 && x && lf && lx && f16.weights_bytes && x.weights_bytes) {
				out.push({
					id: v,
					label: `${lbl} (vs. FP16)`,
					section: '/quantization',
					mem: x.weights_bytes / f16.weights_bytes,
					lat: lx / lf,
					note: `${backendLabel(qb!)}, weights only`,
					color: col,
					runs: Q.runs
				});
			}
		}
		// KV-cache quantization (Q8_0 vs F16) at the largest measured context
		if (cb) {
			const kq = CTX.backends[cb].kv_quant;
			const n = Math.max(...kq.map((k) => k.n_ctx));
			const a = kq.find((k) => k.n_ctx === n && k.cache_type === 'f16');
			const z = kq.find((k) => k.n_ctx === n && k.cache_type === 'q8_0');
			if (a && z && a.kv_bytes && z.kv_bytes && med(a.decode_ms) && med(z.decode_ms)) {
				out.push({
					id: 'kvq',
					label: `INT8 KV-cache (${fmtTokens(n)} ctx)`,
					section: '/quantization',
					mem: z.kv_bytes / a.kv_bytes,
					lat: med(z.decode_ms)! / med(a.decode_ms)!,
					note: `${backendLabel(cb)}, cache memory only`,
					color: 'var(--c-purple)',
					runs: CTX.runs
				});
			}
		}
		// Speculative decoding: best k per category vs. no draft (1.7B target)
		const sb = pick(backendsOf(S));
		if (sb) {
			const rows = S.backends[sb].rows.filter((r) => r.target === 'qwen3-1.7b' && r.mode === 'greedy');
			const mem = S.backends[sb].memory;
			const m = (model: string, variant: string) =>
				mem.filter((x) => x.model === model && x.variant === variant).reduce((s, x) => s + (x.bytes ?? 0), 0);
			for (const cat of ['predictable', 'unpredictable']) {
				const r = rows.filter((x) => x.category === cat);
				const b0 = med(r.find((x) => x.k === 0)?.decode_tps);
				const best = r
					.filter((x) => x.k > 0 && med(x.decode_tps))
					.sort((a, b) => med(b.decode_tps)! - med(a.decode_tps)!)[0];
				if (b0 && best) {
					const tm = m('qwen3-1.7b', best.variant);
					const dm = m('qwen3-0.6b', best.variant);
					if (tm)
						out.push({
							id: 'spec-' + cat,
							label: `Speculative, ${cat} text (k=${best.k})`,
							section: '/speculative-decoding',
							mem: (tm + dm) / tm,
							lat: b0 / med(best.decode_tps)!,
							note: `${backendLabel(sb)}, target+draft memory`,
							color: 'var(--c-vermillion)',
							runs: S.runs
						});
				}
			}
		}
		// Continuous vs. static batching (same trace, same B and load)
		const bb = pick(backendsOf(B));
		if (bb) {
			const rp = B.backends[bb].replay;
			const st = rp.find((r) => r.technique === 'static');
			const co = st
				? rp.find(
						(r) => r.technique === 'continuous' && r.batch === st.batch && r.load_factor === st.load_factor
					)
				: null;
			const p95 = (s: (typeof rp)[number]['e2e_s']) => ('m' in s ? (s.p95 ?? s.m) : null);
			if (
				st &&
				co &&
				p95(st.e2e_s) &&
				p95(co.e2e_s) &&
				st.kv_peak_reserved_tokens &&
				co.kv_peak_reserved_tokens
			) {
				out.push({
					id: 'batch',
					label: 'Continuous vs. static batching',
					section: '/batching',
					mem: co.kv_peak_reserved_tokens / st.kv_peak_reserved_tokens,
					lat: p95(co.e2e_s)! / p95(st.e2e_s)!,
					note: `${backendLabel(bb)}, p95 end-to-end, peak KV`,
					color: 'var(--c-sky)',
					runs: B.runs
				});
			}
		}
		return out;
	});

	let width = $state(640);
	const H = 380;
	const m = { l: 64, r: 16, t: 16, b: 46 };
	const lx = $derived(points.map((p) => Math.log2(p.mem)));
	const ly = $derived(points.map((p) => Math.log2(p.lat)));
	const ext = (v: number[]) => Math.max(1, ...v.map(Math.abs)) * 1.15;
	const ex = $derived(ext(lx));
	const ey = $derived(ext(ly));
	const X = (r: number) => m.l + ((Math.log2(r) + ex) / (2 * ex)) * (width - m.l - m.r);
	const Y = (r: number) => m.t + ((ey - Math.log2(r)) / (2 * ey)) * (H - m.t - m.b);
	const ticks = (e: number) => [-3, -2, -1, 0, 1, 2, 3].filter((k) => Math.abs(k) <= e).map((k) => 2 ** k);
	const fmtR = (r: number) =>
		Math.abs(r - 1) < 0.05
			? '≈1×'
			: r >= 1
				? `${r.toFixed(r >= 10 ? 0 : 2)}×`
				: `1/${(1 / r).toFixed(1 / r >= 10 ? 0 : 1)}`;
	let hover = $state<string | null>(null);
	const combine = $derived(player.params.focus === 'combine');
</script>

<div class="sum" data-anchor="map">
	<div class="cap">
		<strong>What each technique does, relative to not using it</strong>
		<span>
			<Provenance
				kind="measured"
				method="Each point is a ratio of two measurements from the same experiment and hardware (technique vs. its own baseline)."
				runs={[...CTX.runs, ...Q.runs]}
			/>
		</span>
	</div>
	<div class="plot" bind:clientWidth={width}>
		<svg {width} height={H} role="img" aria-label="Trade-off map of all techniques">
			<rect class="good" x={m.l} y={Y(1)} width={X(1) - m.l} height={H - m.b - Y(1)} />
			{#each ticks(ex) as t (t)}<line class="g" x1={X(t)} x2={X(t)} y1={m.t} y2={H - m.b} /><text
					x={X(t)}
					y={H - m.b + 16}
					text-anchor="middle"
				>
					{fmtR(t)}
				</text>{/each}
			{#each ticks(ey) as t (t)}<line class="g" x1={m.l} x2={width - m.r} y1={Y(t)} y2={Y(t)} /><text
					x={m.l - 8}
					y={Y(t) + 4}
					text-anchor="end"
				>
					{fmtR(t)}
				</text>{/each}
			<line class="one" x1={X(1)} x2={X(1)} y1={m.t} y2={H - m.b} />
			<line class="one" x1={m.l} x2={width - m.r} y1={Y(1)} y2={Y(1)} />
			<text class="lab" x={(m.l + width) / 2} y={H - 8} text-anchor="middle">Memory (relative) →</text>
			<text class="lab" transform="translate(14 {(m.t + H - m.b) / 2}) rotate(-90)" text-anchor="middle">
				Latency (relative) →
			</text>
			<text class="better" x={m.l + 8} y={H - m.b - 8}>better on both</text>
			{#each points as p (p.id)}
				<a href="{base}{p.section}/" aria-label="{p.label}: memory {fmtR(p.mem)}, latency {fmtR(p.lat)}">
					<g
						class="pt"
						transform="translate({X(p.mem)} {Y(p.lat)})"
						onmouseenter={() => (hover = p.id)}
						onmouseleave={() => (hover = null)}
						role="presentation"
					>
						<line
							class="arrow"
							x1={X(1) - X(p.mem)}
							y1={Y(1) - Y(p.lat)}
							x2="0"
							y2="0"
							style="stroke:{p.color}"
						/>
						<circle r={hover === p.id ? 8 : 6} style="fill:{p.color}" />
						<text x="10" y="4" class:hl={hover === p.id}>{p.label}</text>
					</g>
				</a>
			{/each}
			{#if combine}
				<text class="nm" x={width - m.r - 6} y={m.t + 14} text-anchor="end">Combinations: not measured</text>
			{/if}
		</svg>
	</div>
	{#if player.mode === 'explore'}
		<details class="nums">
			<summary>Show the numbers</summary>
			<ul class="details">
				{#each points as p (p.id)}
					<li>
						<span class="sw" style="background:{p.color}"></span><strong>{p.label}</strong>: memory {fmtR(
							p.mem
						)}, latency {fmtR(p.lat)} <span class="n">({p.note})</span>
					</li>
				{/each}
			</ul>
		</details>
	{/if}
</div>

<style>
	.sum {
		display: grid;
		gap: 0.6rem;
		min-width: 0;
	}
	.cap {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.4rem;
		font-size: var(--fs-sm);
	}
	svg {
		display: block;
		overflow: visible;
	}
	.good {
		fill: color-mix(in srgb, var(--c-green) 8%, transparent);
	}
	.g {
		stroke: var(--border);
	}
	.one {
		stroke: var(--text-faint);
		stroke-dasharray: 4 3;
	}
	text {
		font-size: 11px;
		fill: var(--text-muted);
	}
	.lab {
		font-size: 12px;
		font-weight: 550;
	}
	.better {
		fill: var(--c-green);
		font-weight: 600;
	}
	.nm {
		fill: var(--inferred);
		font-weight: 600;
	}
	.arrow {
		stroke-width: 1.5;
		stroke-dasharray: 3 3;
		opacity: 0.6;
	}
	.pt circle {
		stroke: var(--surface);
		stroke-width: 2;
		transition: r var(--dur) var(--ease);
	}
	.pt text {
		font-size: 11.5px;
		fill: var(--text);
	}
	.pt text.hl {
		font-weight: 700;
	}
	a {
		cursor: pointer;
	}
	.nums summary {
		width: fit-content;
		font-size: var(--fs-sm);
		color: var(--text-muted);
		cursor: pointer;
	}
	.nums[open] summary {
		margin-bottom: 0.4rem;
	}
	.details {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: 0.2rem;
		font-size: var(--fs-sm);
	}
	.sw {
		display: inline-block;
		width: 10px;
		height: 10px;
		border-radius: 50%;
		margin-right: 0.4rem;
	}
	.n {
		color: var(--text-faint);
		font-size: var(--fs-xs);
	}
</style>
