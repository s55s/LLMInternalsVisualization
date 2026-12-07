<script lang="ts">
	import Provenance from '$lib/components/Provenance.svelte';
	import { SECTIONS } from '$lib/content/sections';
	import { backendLabel, fmtBytes, fmtMs } from '$lib/data/helpers';
	import { backendsOf, timelineAt } from '$lib/data/select';
	import type { ContextLengthFile, InternalsFile } from '$lib/data/types';
	import { gdur, startAnimation } from '$lib/player/motion';
	import { player } from '$lib/player/player.svelte';
	import TokenChips from '$lib/viz/TokenChips.svelte';
	import MemoryBar from '$lib/viz/MemoryBar.svelte';
	import { base } from '$app/paths';
	import { gsap } from 'gsap';
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';

	// Data loads after mount so the landing page stays within the initial-JS budget (§7).
	const EMPTY_CTX = { schema_version: 1, runs: [], backends: {} } as unknown as ContextLengthFile;
	let ctx = $state<ContextLengthFile>(EMPTY_CTX);
	let tokens = $state<{ text: string; id: number }[]>([]);
	onMount(async () => {
		const [c, i] = await Promise.all([
			import('$lib/data/context_length.json'),
			import('$lib/data/internals.json')
		]);
		ctx = c.default as unknown as ContextLengthFile;
		tokens = (i.default as unknown as InternalsFile).internals.tokens.map((t) => ({
			text: t.text,
			id: t.id
		}));
	});

	const view = $derived(String(player.params.view ?? 'welcome'));
	const annotate = $derived(Boolean(player.params.annotate));

	// Token stream animation
	const anim = $state({ count: 0, play: 0 });
	$effect(() => {
		if (view !== 'generate') return;
		anim.count = 0;
		const n = tokens.length;
		// a short wait before the first token (the time to first token), then the answer streams in
		const tw = startAnimation(() =>
			gsap.to(anim, { count: n, delay: gdur(1.4), duration: gdur(4.8), ease: 'none', snap: { count: 1 } })
		);
		return () => tw.kill();
	});

	// Timelines per backend (GPU first)
	const DECODE_TOKENS = 32;
	const rows = $derived(
		backendsOf(ctx)
			// The intro always contrasts GPU and CPU, whatever the hardware setting.
			.sort((a, b) => (a === 'cpu' ? 1 : b === 'cpu' ? -1 : 0))
			.map((b) => ({ backend: b, t: timelineAt(ctx, b, 1024) }))
			.filter((r) => r.t && r.t.prefillMs != null && r.t.decodeMs != null)
	);
	$effect(() => {
		if (view !== 'timeline') return;
		anim.play = 0;
		const tw = startAnimation(() => gsap.to(anim, { play: 1, duration: gdur(3.4), ease: 'power1.inOut' }));
		return () => tw.kill();
	});

	const gpuMem = $derived(
		timelineAt(ctx, backendsOf(ctx).find((b) => b !== 'cpu') ?? backendsOf(ctx)[0] ?? null, 1024)
	);
	const runs = $derived(ctx.runs);
	const topics = SECTIONS.filter(
		(s) => s.cinematic && !s.sideQuestOf && !['intro', 'summary'].includes(s.id)
	);
	const topicBlurb: Record<string, string> = {
		'context-length': 'Longer context → slower prefill, slower decode, more memory.',
		'kv-cache': 'Trades memory for speed: never recompute the past.',
		quantization: 'Fewer bits per number → less memory, often faster.',
		'speculative-decoding': 'A small model guesses, the big one checks: faster, slightly more memory.',
		batching: 'Serve many users per weight read: more throughput, latency trade-offs.'
	};
</script>

<div class="intro">
	{#if view === 'welcome'}
		<div class="welcome" in:fade>
			<p class="eyebrow">A visual, measured guide</p>
			<h1>What happens inside an LLM<br />when it answers you?</h1>
			<p class="sub">
				Context length · KV-cache · Quantization · Speculative decoding · Batching, explained with animations
				and backed by measurements on a real GPU and CPU.
			</p>
		</div>
	{:else if view === 'generate'}
		<div class="gen" in:fade>
			<div class="model" data-anchor="model">
				<span class="m-name">Qwen3-1.7B</span>
				<span class="m-sub">28 layers · 1.7 B parameters</span>
			</div>
			<div class="arrow" aria-hidden="true">→</div>
			<div class="stream" data-anchor="stream">
				<TokenChips {tokens} visible={Math.round(anim.count)} showIds={false} stagger={0} />
				{#if Math.round(anim.count) === 0}<span class="caret" aria-hidden="true"></span>{/if}
			</div>
		</div>
	{:else if view === 'timeline'}
		<div class="tl" in:fade>
			<div class="tl-head">
				<span class="t">Answering a ~1K-token prompt, then generating {DECODE_TOKENS} tokens</span>
				<Provenance
					kind="measured"
					method="Prefill time for the prompt and decode time per token at that depth, llama.cpp (llama-bench), Qwen3-1.7B F16, median of repetitions."
					{runs}
				/>
			</div>
			{#each rows as r (r.backend)}
				{@const t = r.t!}
				{@const total = t.prefillMs! + DECODE_TOKENS * t.decodeMs!}
				{@const pre = (t.prefillMs! / total) * 100}
				{@const step = (t.decodeMs! / total) * 100}
				<div class="row">
					<div class="rl">{backendLabel(r.backend)}</div>
					<div class="lanes">
						<!-- lane 1: time to first token (bracket over the prefill block) -->
						<div class="lane top">
							{#if annotate}
								<div class="ann" data-anchor="ttft" transition:fade>
									<span class="brk" style="width:{pre}%"></span>
									<span class="lbl">Time to first token: <b>{fmtMs(t.prefillMs)}</b></span>
								</div>
							{/if}
						</div>
						<!-- lane 2: the timeline itself -->
						<div class="track">
							<div class="pre" data-anchor="prefill" style="width:{pre}%"></div>
							<div
								class="dec"
								data-anchor="decode"
								style="left:{pre}%; width:{100 - pre}%; --n:{DECODE_TOKENS}"
							></div>
							<div class="cover" style="left:{anim.play * 100}%"></div>
						</div>
						<!-- lane 3: time per token (bracket under the first decode step) -->
						<div class="lane bottom">
							{#if annotate}
								<div
									class="ann per"
									data-anchor="itl"
									class:late={pre > 55}
									style="padding-left:{pre}%"
									transition:fade
								>
									<span class="brk" style="width:{(step / (100 - pre)) * 100}%"></span>
									<span class="lbl">then <b>{fmtMs(t.decodeMs)}</b> per token</span>
								</div>
							{/if}
						</div>
					</div>
					<div class="rt">{fmtMs(total)}</div>
				</div>
			{:else}
				<p class="empty">No timing data available yet.</p>
			{/each}
			<div class="legend">
				<span><span class="sw pre"></span>Prefill (whole prompt, in parallel)</span>
				<span><span class="sw dec"></span>Decode (one token per step)</span>
				<span class="scale">Each bar is scaled to its own total time (right).</span>
			</div>
		</div>
	{:else if view === 'memory'}
		<div class="mem" in:fade>
			{#if gpuMem}
				<div class="tl-head">
					<span class="t">
						Memory of Qwen3-1.7B (16-bit) with a {gpuMem.n.toLocaleString()}-token context
					</span>
					<Provenance
						kind="measured"
						method="Buffer sizes reported by llama.cpp when creating the context (weights, KV-cache, compute buffers)."
						{runs}
					/>
				</div>
				<MemoryBar
					segments={[
						{
							id: 'w',
							label: 'Weights',
							bytes: gpuMem.weights ?? 0,
							color: 'var(--c-blue)',
							anchor: 'mem-weights'
						},
						{
							id: 'kv',
							label: 'KV-cache',
							bytes: gpuMem.kv ?? 0,
							color: 'var(--c-orange)',
							pattern: 'hatch',
							anchor: 'mem-kv'
						},
						{
							id: 'c',
							label: 'Compute buffers',
							bytes: gpuMem.compute ?? 0,
							color: 'var(--c-gray)',
							pattern: 'dots'
						}
					]}
					height={42}
				/>
				<p class="fine">
					Weights: {fmtBytes(gpuMem.weights)} (includes a host-side copy of the token-embedding table used for lookups).
				</p>
			{/if}
		</div>
	{:else if view === 'map'}
		<div class="map" in:fade>
			{#each topics as s, i (s.id)}
				<a class="card" href="{base}{s.path}/" style="--i:{i}">
					<span class="num">{s.number}</span>
					<strong>{s.title}</strong>
					<span class="blurb">{topicBlurb[s.id]}</span>
				</a>
			{/each}
			<div class="pv-legend">
				<span>
					<svg width="28" height="10">
						<line x1="0" x2="28" y1="5" y2="5" stroke="currentColor" stroke-width="2.2" />
					</svg> Measured
				</span>
				<span>
					<svg width="28" height="10">
						<line x1="0" x2="28" y1="5" y2="5" stroke="var(--computed)" stroke-width="1.4" />
					</svg> Computed
				</span>
				<span>
					<svg width="28" height="10">
						<line
							x1="0"
							x2="28"
							y1="5"
							y2="5"
							stroke="var(--inferred)"
							stroke-width="2.2"
							stroke-dasharray="5 3"
						/>
					</svg> Inferred
				</span>
			</div>
		</div>
	{:else if view === 'start'}
		<div class="start" in:fade>
			<button
				class="choice"
				type="button"
				onclick={() => {
					player.setMode('explore');
					player.navigate('/context-length');
				}}
			>
				<strong>Explore</strong><span>Move at your own pace, try every setting.</span>
			</button>
			<button
				class="choice cine"
				type="button"
				onclick={() => {
					player.setMode('cinematic');
					player.navigate('/context-length');
				}}
			>
				<strong>Cinematic</strong><span>Sit back: a guided tour of all topics (~35 min at 1×).</span>
			</button>
		</div>
	{/if}
</div>

<style>
	.intro {
		min-height: 380px;
		display: grid;
		align-content: center;
	}
	.welcome {
		text-align: center;
		padding: 2rem 0.5rem;
	}
	.eyebrow {
		text-transform: uppercase;
		letter-spacing: 0.12em;
		font-size: var(--fs-xs);
		font-weight: 650;
		color: var(--c-blue);
	}
	h1 {
		font-size: clamp(1.6rem, 4vw, 2.6rem);
		margin: 0.25rem 0 0.75rem;
	}
	.sub {
		max-width: 46ch;
		margin: 0 auto;
		color: var(--text-muted);
	}
	.gen {
		display: grid;
		grid-template-columns: auto auto 1fr;
		align-items: center;
		gap: 1rem;
	}
	.model {
		display: grid;
		padding: 1rem 1.1rem;
		border: 2px solid var(--c-blue);
		border-radius: var(--radius-lg);
		background: color-mix(in srgb, var(--c-blue) 8%, var(--surface));
	}
	.m-name {
		font-weight: 650;
	}
	.m-sub {
		font-size: var(--fs-xs);
		color: var(--text-muted);
	}
	.arrow {
		font-size: 1.6rem;
		color: var(--text-faint);
	}
	.stream {
		min-height: 3rem;
	}
	/* waiting for the first token */
	.caret {
		display: inline-block;
		width: 0.6rem;
		height: 1.6rem;
		margin: 0.55rem 0.7rem; /* where the first token will appear */
		border-radius: 2px;
		background: var(--text-faint);
		animation: blink 1s steps(2, jump-none) infinite;
	}
	@keyframes blink {
		to {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.caret {
			animation: none;
		}
	}
	.tl,
	.mem {
		display: grid;
		gap: 0.9rem;
	}
	.tl-head {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		justify-content: space-between;
		align-items: center;
	}
	.tl-head .t {
		font-weight: 600;
		font-size: var(--fs-sm);
	}
	.row {
		display: grid;
		grid-template-columns: 6.5rem 1fr 4.5rem;
		grid-template-areas: 'label lanes total';
		align-items: center;
		column-gap: 0.75rem;
	}
	.rl {
		grid-area: label;
		white-space: nowrap;
	}
	.lanes {
		grid-area: lanes;
		display: grid;
		gap: 0.5rem;
		min-width: 0;
	}
	.rt {
		grid-area: total;
	}
	.rl,
	.rt {
		font-size: var(--fs-sm);
		color: var(--text-muted);
	}
	.rt {
		text-align: right;
		font-weight: 650;
		color: var(--text);
		font-variant-numeric: tabular-nums;
	}
	@media (max-width: 560px) {
		.row {
			grid-template-columns: minmax(0, 1fr) auto;
			grid-template-areas:
				'label total'
				'lanes lanes';
			row-gap: 0.2rem;
		}
	}
	.lane {
		/* reserved even when empty, so the bars do not move when the labels appear */
		min-height: 1.75rem;
		position: relative;
	}
	.track {
		position: relative;
		height: 34px;
		border-radius: 8px;
		background: var(--surface-2);
		overflow: hidden;
	}
	/* the track clips its contents, so a highlighted segment draws its outline just inside its edge */
	.track :global([data-anchor].is-focus) {
		outline-offset: -3px;
	}
	.pre,
	.dec {
		position: absolute;
		top: 6px;
		bottom: 6px;
		border-radius: 5px;
	}
	.pre {
		left: 0;
		background: var(--c-orange);
	}
	.dec {
		background: repeating-linear-gradient(
			90deg,
			var(--c-blue) 0 calc(100% / var(--n) - 1.5px),
			transparent calc(100% / var(--n) - 1.5px) calc(100% / var(--n))
		);
	}
	.cover {
		position: absolute;
		top: 0;
		bottom: 0;
		right: 0;
		background: var(--surface-2);
		border-left: 2px solid var(--text);
	}
	.ann {
		display: flex;
		flex-direction: column;
		height: 100%;
		font-size: var(--fs-sm);
		white-space: nowrap;
	}
	.lane.top .ann {
		flex-direction: column-reverse;
		justify-content: flex-start;
	}
	/* the focus ring hugs the label lane instead of reaching into the bar */
	.lanes .ann:global(.is-focus) {
		outline-offset: 2px;
		border-radius: 4px;
	}
	.ann .brk {
		/* a bracket: a line with short end ticks, pointing at the bar */
		flex: none;
		min-width: 6px;
		height: 7px;
		border: 2px solid var(--text);
	}
	.lane.top .brk {
		border-bottom: none;
	}
	.lane.bottom .brk {
		border-top: none;
	}
	.ann .lbl {
		line-height: 1.3;
		color: var(--text);
	}
	.ann b {
		font-weight: 700;
	}
	/* little room right of a late decode start: the label ends at the bar's end instead */
	.ann.late .lbl {
		align-self: flex-end;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem 1.25rem;
		align-items: center;
		font-size: var(--fs-xs);
		color: var(--text-muted);
	}
	.sw {
		display: inline-block;
		width: 14px;
		height: 10px;
		border-radius: 2px;
		margin-right: 0.3rem;
	}
	.sw.pre {
		position: static;
		background: var(--c-orange);
	}
	.sw.dec {
		position: static;
		background: var(--c-blue);
	}
	.legend .scale {
		color: var(--text-faint);
	}
	.fine,
	.empty {
		font-size: var(--fs-xs);
		color: var(--text-faint);
		margin: 0;
	}
	.map {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
		gap: 0.75rem;
	}
	.card {
		display: grid;
		gap: 0.3rem;
		padding: 0.9rem;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface-2);
		color: var(--text);
		text-decoration: none;
		animation: rise 500ms var(--ease) both;
		animation-delay: calc(var(--i) * 90ms);
	}
	.card:hover {
		border-color: var(--c-blue);
	}
	.card .num {
		font-family: var(--font-mono);
		font-size: var(--fs-xs);
		color: var(--text-faint);
	}
	.blurb {
		font-size: var(--fs-sm);
		color: var(--text-muted);
	}
	.pv-legend {
		grid-column: 1 / -1;
		display: flex;
		flex-wrap: wrap;
		gap: 1.25rem;
		font-size: var(--fs-sm);
		color: var(--text-muted);
	}
	.pv-legend span {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
	}
	.start {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
		gap: 1rem;
	}
	.choice {
		display: grid;
		gap: 0.35rem;
		padding: 1.4rem;
		border: 1.5px solid var(--border-strong);
		border-radius: var(--radius-lg);
		background: var(--surface-2);
		text-align: left;
		cursor: pointer;
	}
	.choice strong {
		font-size: var(--fs-xl);
	}
	.choice span {
		color: var(--text-muted);
	}
	.choice:hover {
		border-color: var(--c-blue);
	}
	.choice.cine {
		border-color: var(--c-blue);
		background: color-mix(in srgb, var(--c-blue) 8%, var(--surface));
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
	}
	@media (max-width: 560px) {
		.gen {
			grid-template-columns: 1fr;
		}
		.arrow {
			transform: rotate(90deg);
			justify-self: center;
		}
		.row {
			grid-template-columns: 4.5rem 1fr 3.4rem;
			gap: 0.4rem;
		}
	}
</style>
