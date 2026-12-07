<!--
  Tokens as rounded chips with IDs underneath; leading spaces shown subtly as “·”. The compact `inline` size
  runs the tokens on like text and marks the boundaries with alternating tints (for comparing many rows).
-->
<script lang="ts">
	import { dur } from '$lib/player/motion';
	import { fly } from 'svelte/transition';

	export interface Chip {
		text: string;
		id?: number;
		/** Visual group (e.g. the same word split into several tokens). */
		group?: number;
	}
	interface Props {
		tokens: Chip[];
		showIds?: boolean;
		/** Number of tokens visible (for step-by-step reveal); default all. */
		visible?: number;
		highlight?: number[];
		anchor?: string;
		stagger?: number;
		size?: 'inline' | 'sm' | 'md';
		mono?: boolean;
	}
	let {
		tokens,
		showIds = true,
		visible,
		highlight = [],
		anchor,
		stagger = 40,
		size = 'md',
		mono = true
	}: Props = $props();
	const shown = $derived(tokens.slice(0, visible ?? tokens.length));

	function display(t: string): { lead: boolean; body: string } {
		const lead = t.startsWith(' ');
		const body = (lead ? t.slice(1) : t).replace(/\n/g, '⏎');
		return { lead, body: body === '' ? '␣' : body };
	}
</script>

<div class="chips {size}" class:mono data-anchor={anchor}>
	{#each shown as t, i (i + ':' + t.text)}
		{@const d = display(t.text)}
		<span
			class="chip"
			class:hl={highlight.includes(i)}
			class:grp={t.group !== undefined && t.group % 2 === 1}
			in:fly={{ y: 8, duration: dur(260), delay: dur(Math.min(i, 40) * stagger) }}
		>
			<span class="txt">
				{#if d.lead}<span class="sp" aria-hidden="true">·</span>{/if}{d.body}
			</span>
			{#if showIds && t.id !== undefined}<span class="id">{t.id}</span>{/if}
		</span>
	{/each}
</div>

<style>
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: flex-start;
	}
	.chip {
		display: inline-grid;
		justify-items: center;
		gap: 1px;
		padding: 0.35rem 0.65rem 0.25rem;
		border: 1px solid var(--border-strong);
		border-radius: 8px;
		background: var(--surface-2);
		line-height: 1.25;
		transition:
			background-color var(--dur) var(--ease),
			border-color var(--dur) var(--ease),
			transform var(--dur) var(--ease);
	}
	.chip.grp {
		background: var(--surface-3);
	}
	.chip.hl {
		border-color: var(--c-blue);
		background: color-mix(in srgb, var(--c-blue) 14%, var(--surface));
		transform: translateY(-2px);
	}
	.mono .txt {
		font-family: var(--font-mono);
	}
	.txt {
		white-space: pre;
		font-size: 1.15rem;
	}
	.sm .txt {
		font-size: 0.95rem;
	}
	.sm .chip {
		padding: 0.1rem 0.35rem;
	}
	.sm {
		gap: 5px;
	}
	.inline {
		gap: 2px 0;
	}
	.inline .chip {
		padding: 0.05rem 0.1rem;
		border: none;
		border-radius: 3px;
		background: color-mix(in srgb, var(--c-blue) 16%, var(--surface));
	}
	.inline .chip:nth-child(even) {
		background: color-mix(in srgb, var(--c-orange) 20%, var(--surface));
	}
	.inline .txt {
		font-size: 0.92rem;
	}
	.sp {
		color: var(--text-faint);
		margin-right: 1px;
	}
	.id {
		font-size: 0.78rem;
		color: var(--text-faint);
		font-family: var(--font-mono);
		font-variant-numeric: tabular-nums;
	}
</style>
