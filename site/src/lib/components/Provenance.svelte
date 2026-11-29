<!--
  Provenance badge (Specification §3): ● Measured, ◆ Computed, ◌ Inferred. The popover shows the method,
  source runs, hardware and date, and for Inferred values the assumptions. Never relies on color alone.
-->
<script lang="ts">
	import type { Provenance } from '$lib/player/types';
	import type { RunRef } from '$lib/data/types';
	import { settings } from '$lib/stores/settings.svelte';
	import Popover from './Popover.svelte';

	interface Props {
		kind: Provenance;
		method: string;
		runs?: RunRef[];
		assumptions?: string;
		compact?: boolean;
	}
	let { kind, method, runs = [], assumptions, compact = false }: Props = $props();

	const META = {
		measured: { glyph: '●', label: 'Measured' },
		computed: { glyph: '◆', label: 'Computed' },
		inferred: { glyph: '◌', label: 'Inferred' }
	} as const;
	const m = $derived(META[kind]);
	const smoke = $derived(runs.some((r) => r.smoke));
</script>

{#if settings.badges}
	<Popover label={`${m.label}: ${method}`} width={320}>
		{#snippet trigger()}<span class="badge {kind}" class:compact><span aria-hidden="true">{m.glyph}</span>{#if !compact}&nbsp;{m.label}{/if}</span>{/snippet}
		<div class="pv">
			<strong class="title {kind}">{m.glyph} {m.label}</strong>
			<p>{method}</p>
			{#if assumptions}
				<p class="assume"><strong>Assumptions:</strong> {assumptions}</p>
			{/if}
			{#if runs.length}
				<ul>
					{#each runs as r (r.run_id)}
						<li>
							<span class="hw">{r.hardware}</span>
							<span class="meta">
								{r.date} · <code>{r.run_id.split('_').slice(-1)[0]}</code>{#if r.smoke}
									· smoke run{/if}
							</span>
						</li>
					{/each}
				</ul>
			{/if}
			{#if smoke}
				<p class="warn">
					Preview data from a quick smoke run (1 repetition, tiny grid), not the final measurements.
				</p>
			{/if}
		</div>
	</Popover>
{/if}

<style>
	.badge {
		display: inline-flex;
		align-items: center;
		gap: 0.1em;
		padding: 0.05em 0.5em;
		border: 1px solid currentColor;
		border-radius: 999px;
		font-size: var(--fs-xs);
		font-weight: 550;
		line-height: 1.5;
		white-space: nowrap;
		vertical-align: middle;
	}
	.badge.compact {
		padding: 0 0.35em;
	}
	.measured {
		color: var(--text-muted);
	}
	.computed {
		color: var(--computed);
	}
	.inferred {
		color: var(--inferred);
		border-style: dashed;
	}
	.pv p {
		margin: 0.35rem 0 0;
		color: var(--text-muted);
	}
	.title {
		font-size: var(--fs-sm);
	}
	ul {
		margin: 0.5rem 0 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: 0.25rem;
	}
	li {
		display: grid;
		font-size: var(--fs-xs);
	}
	.hw {
		color: var(--text);
	}
	.meta {
		color: var(--text-faint);
	}
	.warn {
		color: var(--c-vermillion) !important;
		font-size: var(--fs-xs);
	}
	.assume {
		font-size: var(--fs-xs);
	}
</style>
