<!--
  One section: the visualization stage with the caption (current note) directly beneath it, in a single
  centered column so the eyes move up and down only. The anchored stage element of the current note is
  emphasized and everything else is dimmed.
-->
<script lang="ts">
	import { page } from '$app/state';
	import { player } from '$lib/player/player.svelte';
	import type { SectionScript } from '$lib/player/types';
	import { onDestroy, onMount, type Snippet } from 'svelte';
	import { byId } from '$lib/content/sections';
	import Icon from './Icon.svelte';
	import NotesPanel from './NotesPanel.svelte';
	import TitleCard from './TitleCard.svelte';

	interface Props {
		script: SectionScript;
		stage: Snippet;
		heading?: Snippet;
		/** Wide content (e.g. a document page) may use more width. */
		wide?: boolean;
	}
	let { script, stage, heading, wide = false }: Props = $props();

	let stageEl = $state<HTMLElement>();

	onMount(() => {
		player.load(script, decodeURIComponent(page.url.hash.slice(1)) || null);
	});
	onDestroy(() => player.unload(script));

	// Focus + dimming for the anchored element of the current note.
	$effect(() => {
		const anchors = player.visibleNotes.map((n) => n.anchor).filter(Boolean) as string[];
		const el = stageEl;
		if (!el) return;
		const apply = () => {
			el.querySelectorAll('.is-focus').forEach((n) => n.classList.remove('is-focus'));
			for (const a of anchors)
				el.querySelectorAll(`[data-anchor="${a}"]`).forEach((n) => n.classList.add('is-focus'));
			el.classList.toggle('has-focus', anchors.length > 0 && !!el.querySelector('.is-focus'));
		};
		apply();
		const t = setTimeout(apply, 80); // the scene may render the anchor right after the beat change
		return () => clearTimeout(t);
	});
</script>

<div class="column" class:wide>
	{#if player.section?.sideQuestOf}
		<button class="back" type="button" onclick={() => player.leaveSideQuest()}>
			<Icon name="chevronLeft" size={18} />
			Back to {byId(player.section.sideQuestOf).title}
			<span class="sqtag">side-quest</span>
		</button>
	{/if}
	{#if heading}<div class="heading">{@render heading()}</div>{/if}
	<div class="stage" bind:this={stageEl} aria-label={player.beat?.label ?? player.beat?.title} role="group">
		{#if player.beat?.card}
			{#key player.beat.id}<TitleCard {...player.beat.card} />{/key}
		{:else}
			<div class="beat-title" aria-hidden="true">{player.beat?.title ?? ''}</div>
			{@render stage()}
		{/if}
	</div>
	<NotesPanel />
</div>

<style>
	.column {
		width: min(100%, var(--column-w));
		margin: 0 auto;
		padding: 1rem var(--gutter) calc(var(--playerbar-h) + var(--safe-bottom) + 1.5rem);
		display: grid;
		gap: 0.9rem;
	}
	.column.wide {
		width: min(100%, 1100px);
	}
	.back {
		justify-self: start;
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		min-height: 40px;
		padding: 0.35rem 0.9rem 0.35rem 0.6rem;
		border: 1.5px solid color-mix(in srgb, var(--c-blue) 45%, var(--surface));
		border-radius: 999px;
		background: color-mix(in srgb, var(--c-blue) 12%, var(--surface));
		color: var(--text);
		font-size: var(--fs-md);
		font-weight: 600;
		cursor: pointer;
		transition: background-color var(--dur-fast) var(--ease);
	}
	.back:hover {
		background: color-mix(in srgb, var(--c-blue) 22%, var(--surface));
	}
	.sqtag {
		margin-left: 0.3rem;
		font-size: 0.7rem;
		font-weight: 650;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--text-muted);
	}
	.heading {
		margin-bottom: 0.25rem;
	}
	.stage {
		position: relative;
		min-height: var(--stage-min-h);
		padding: clamp(1rem, 2.4vw, 1.75rem);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
		min-width: 0;
		/* wide content (tables, diagrams) scrolls inside the stage, never the page */
		overflow-x: auto;
	}
	.beat-title {
		margin: -0.25rem 0 0.9rem;
		font-size: var(--fs-sm);
		font-weight: 650;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: var(--text-faint);
	}
	@media (max-width: 700px) {
		.stage {
			min-height: 0;
		}
	}
</style>
