<!--
  A product formula built term by term (§8.2 beat 9): each factor appears, then the running product updates,
  so the size of each multiplication is visible.
-->
<script lang="ts">
	interface Term {
		value: number;
		label: string;
		/** Display text for the value (defaults to the number). */
		text?: string;
		highlight?: boolean;
	}
	interface Props {
		terms: Term[];
		/** 0..1: how many terms are revealed. */
		progress: number;
		format: (v: number) => string;
		resultLabel: string;
		anchor?: string;
	}
	let { terms, progress, format, resultLabel, anchor }: Props = $props();
	const shown = $derived(Math.max(1, Math.min(terms.length, Math.ceil(progress * terms.length))));
	const running = $derived(terms.slice(0, shown).reduce((p, t) => p * t.value, 1));
	const complete = $derived(shown === terms.length);
</script>

<div class="fb" data-anchor={anchor}>
	<div class="row">
		{#each terms.slice(0, shown) as t, i (t.label)}
			{#if i > 0}<span class="x">×</span>{/if}
			<span class="term" class:hl={t.highlight} class:newest={i === shown - 1 && !complete}>
				<b>{t.text ?? t.value.toLocaleString('en-US')}</b>
				<small>{t.label}</small>
			</span>
		{/each}
	</div>
	<div class="result" class:done={complete}>
		<span class="eq">=</span>
		<strong>{format(running)}</strong>
		<span class="rl">{complete ? resultLabel : `after ${shown} of ${terms.length} factors`}</span>
	</div>
</div>

<style>
	.fb {
		display: grid;
		gap: 1rem;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
	.term {
		display: grid;
		justify-items: center;
		min-width: 3.5rem;
		padding: 0.45rem 0.65rem;
		border-radius: 10px;
		background: var(--surface-2);
		animation: pop 420ms var(--ease) both;
	}
	.term b {
		font-size: 1.35rem;
		font-variant-numeric: tabular-nums;
	}
	.term small {
		font-size: var(--fs-sm);
		color: var(--text-muted);
	}
	.term.hl {
		background: color-mix(in srgb, var(--c-blue) 16%, var(--surface));
	}
	.term.newest {
		box-shadow: 0 0 0 3px var(--glow);
	}
	.x {
		font-size: 1.4rem;
		color: var(--text-faint);
	}
	.result {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 0.6rem;
		padding: 0.7rem 1rem;
		border-radius: 10px;
		background: var(--surface-2);
	}
	.result.done {
		background: color-mix(in srgb, var(--c-orange) 18%, var(--surface));
	}
	.eq {
		font-size: 1.6rem;
		color: var(--text-faint);
	}
	.result strong {
		font-size: 2rem;
		font-variant-numeric: tabular-nums;
	}
	.rl {
		color: var(--text-muted);
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: translateY(8px) scale(0.92);
		}
	}
</style>
