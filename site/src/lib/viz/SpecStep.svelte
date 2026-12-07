<!--
  One recorded speculative-decoding step (§8.4 beat 3): draft tokens appear one by one, the target verifies all
  of them in a single pass, accepted tokens are kept, and a correction or bonus token is appended.
  `phase`: 0 context · 1..k drafting · k+1 verify · k+2 decide (✓/✗) · k+3 commit (result line, tokens added).
-->
<script lang="ts">
	import type { TraceStep } from '$lib/data/types';

	interface Props {
		step: TraceStep;
		phase: number;
		sampling?: boolean;
		anchor?: string;
	}
	let { step, phase, sampling = false, anchor }: Props = $props();
	const k = $derived(step.n_drafted);
	const shownDrafts = $derived(Math.min(k, Math.max(0, phase)));
	const verifying = $derived(phase >= k + 1);
	const decided = $derived(phase >= k + 2);
	const committed = $derived(phase >= k + 3);
	function show(t: string) {
		return t.replace(/\n/g, '⏎').replace(/^ /, '·');
	}
</script>

<div class="ss" data-anchor={anchor}>
	<div class="lane ctx">
		<span class="ll">Text so far</span>
		<div class="toks">
			{#each step.context_tail as t, i (i)}<span class="tok">{show(t)}</span>{/each}
			{#if committed}
				{#each step.drafts.filter((d) => d.accepted) as d, i (i)}<span class="tok acc">
						{show(d.token)}
					</span>{/each}
				<span class="tok new {step.new_token.kind}">{show(step.new_token.token)}</span>
			{/if}
		</div>
	</div>

	<div class="lane draft" data-anchor="draft-lane">
		<span class="ll"><span class="who d">Draft</span> guesses {k} tokens, one by one</span>
		<div class="toks">
			{#each step.drafts.slice(0, shownDrafts) as d, i (i)}
				<span class="tok dr" class:ok={decided && d.accepted} class:no={decided && !d.accepted}>
					{show(d.token)}
					{#if decided}<span class="mark" aria-label={d.accepted ? 'accepted' : 'rejected'}>
							{d.accepted ? '✓' : '✗'}
						</span>{/if}
				</span>
			{/each}
			{#each Array(Math.max(0, k - step.drafts.length)) as _, i (i)}
				{#if decided}<span class="tok skipped" title="not checked after a rejection">…</span>{/if}
			{/each}
		</div>
	</div>

	<div class="lane target" class:on={verifying} data-anchor="verify">
		<span class="ll">
			<span class="who t">Target</span> checks all {k} positions in <strong>one</strong> pass
		</span>
		<div class="pass" style="--k:{k}">
			{#each step.drafts as d, i (i)}
				<div class="cell" class:show={verifying}>
					<span class="top">target top: <b>{show(d.target_top[0]?.token ?? '')}</b></span>
					{#if sampling}
						<span class="pq">
							p={d.p_target.toFixed(2)} · q={d.q_draft.toFixed(2)}{#if d.r != null}
								· r={d.r.toFixed(2)}{/if}
						</span>
					{:else}
						<span class="pq">p(draft token) = {d.p_target.toFixed(2)}</span>
					{/if}
				</div>
			{/each}
		</div>
	</div>

	{#if committed}
		<div class="result" class:bad={step.n_accepted === 0}>
			<strong>{step.n_accepted} of {k} accepted</strong>
			→ {step.new_token.kind === 'bonus'
				? 'all accepted, so the target adds a free bonus token'
				: 'the target supplies the correct token at the first mismatch'}:
			<span class="tok new {step.new_token.kind}">{show(step.new_token.token)}</span>
			<span class="gain">= {step.n_accepted + 1} token{step.n_accepted ? 's' : ''} from one target pass</span>
		</div>
	{/if}
</div>

<style>
	.ss {
		display: grid;
		gap: 0.8rem;
		min-width: 0;
	}
	.lane {
		display: grid;
		gap: 0.35rem;
		padding: 0.6rem 0.7rem;
		border-radius: var(--radius);
		background: var(--surface-2);
	}
	.ll {
		font-size: var(--fs-sm);
		color: var(--text-muted);
	}
	.who {
		display: inline-block;
		padding: 0 0.4em;
		border-radius: 4px;
		color: var(--bg);
		font-weight: 650;
	}
	.who.d {
		background: var(--draft);
	}
	.who.t {
		background: var(--target);
	}
	.toks {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
		min-height: 30px;
	}
	.tok {
		position: relative;
		padding: 0.3rem 0.6rem;
		border-radius: 6px;
		background: var(--surface);
		border: 1px solid var(--border);
		font-family: var(--font-mono);
		font-size: 1.05rem;
		white-space: pre;
		animation: in 260ms var(--ease) both;
	}
	.tok.dr {
		border: 1.5px dashed var(--draft);
	}
	.tok.dr.ok,
	.tok.acc {
		border: 1.5px solid var(--accept);
		background: color-mix(in srgb, var(--accept) 12%, var(--surface));
	}
	.tok.dr.no {
		border: 1.5px solid var(--reject);
		text-decoration: line-through;
		background: color-mix(in srgb, var(--reject) 10%, var(--surface));
	}
	.tok.skipped {
		color: var(--text-faint);
		border-style: dotted;
	}
	.tok.new {
		border: 2px solid var(--target);
		font-weight: 700;
	}
	.mark {
		margin-left: 0.3rem;
		font-family: var(--font-sans);
		font-weight: 700;
	}
	.ok .mark {
		color: var(--accept);
	}
	.no .mark {
		color: var(--reject);
	}
	.target {
		opacity: 0.5;
		transition: opacity var(--dur) var(--ease);
	}
	.target.on {
		opacity: 1;
		background: color-mix(in srgb, var(--target) 10%, var(--surface-2));
	}
	.pass {
		display: grid;
		grid-template-columns: repeat(var(--k), minmax(0, 1fr));
		gap: 4px;
	}
	.cell {
		display: grid;
		padding: 0.4rem 0.55rem;
		border-radius: 6px;
		background: var(--surface);
		font-size: var(--fs-sm);
		opacity: 0;
		transition: opacity var(--dur) var(--ease);
	}
	.cell.show {
		opacity: 1;
	}
	.top b {
		font-family: var(--font-mono);
		white-space: pre;
	}
	.pq {
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
	}
	.result {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		padding: 0.7rem 0.9rem;
		border-left: 4px solid var(--accept);
		border-radius: var(--radius-sm);
		background: var(--surface-2);
		font-size: var(--fs-md);
	}
	.result.bad {
		border-left-color: var(--reject);
	}
	.gain {
		color: var(--text-muted);
	}
	@keyframes in {
		from {
			opacity: 0;
			transform: translateY(5px);
		}
	}
	@media (max-width: 600px) {
		.pass {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
