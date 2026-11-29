<!--
  One section: visualization stage + notes column. Loads the script into the player, applies focus/dimming
  to the anchored stage element and draws leader lines from notes to anchors (desktop).
-->
<script lang="ts">
	import { page } from '$app/state';
	import { player } from '$lib/player/player.svelte';
	import type { SectionScript } from '$lib/player/types';
	import { onDestroy, onMount, type Snippet } from 'svelte';
	import NotesPanel from './NotesPanel.svelte';

	interface Props {
		script: SectionScript;
		stage: Snippet;
		heading?: Snippet;
	}
	let { script, stage, heading }: Props = $props();

	let stageEl = $state<HTMLElement>();
	let gridEl = $state<HTMLElement>();
	let lines = $state<{ id: string; d: string }[]>([]);

	onMount(() => {
		player.load(script, decodeURIComponent(page.url.hash.slice(1)) || null);
	});
	onDestroy(() => player.unload(script));

	// Focus + dimming for anchored elements of visible notes.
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
		const t = setTimeout(apply, 60); // scene may render the anchor right after the beat change
		return () => clearTimeout(t);
	});

	// Leader lines (desktop only), recomputed for a short while after changes and on resize.
	function computeLines() {
		if (!gridEl || !stageEl || window.innerWidth < 1100) {
			lines = [];
			return;
		}
		const g = gridEl.getBoundingClientRect();
		const out: { id: string; d: string }[] = [];
		for (const n of player.visibleNotes) {
			if (!n.anchor) continue;
			const noteEl = gridEl.querySelector<HTMLElement>(`[data-note-id="${n.id}"]`);
			const target = stageEl.querySelector<HTMLElement | SVGElement>(`[data-anchor="${n.anchor}"]`);
			if (!noteEl || !target) continue;
			const a = noteEl.getBoundingClientRect();
			const b = target.getBoundingClientRect();
			if (b.width === 0 && b.height === 0) continue;
			const x1 = a.left - g.left - 2;
			const y1 = a.top - g.top + Math.min(24, a.height / 2);
			const x2 = Math.min(b.right, a.left - 12) - g.left;
			const y2 = Math.max(b.top, Math.min(b.bottom, a.top + 24)) - g.top;
			const mx = (x1 + x2) / 2;
			out.push({ id: n.id, d: `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}` });
		}
		lines = out;
	}
	$effect(() => {
		void player.visibleNotes;
		void player.beatIndex;
		let raf = 0;
		const t0 = performance.now();
		const loop = () => {
			computeLines();
			if (performance.now() - t0 < 1400) raf = requestAnimationFrame(loop);
		};
		raf = requestAnimationFrame(loop);
		window.addEventListener('resize', computeLines);
		return () => {
			cancelAnimationFrame(raf);
			window.removeEventListener('resize', computeLines);
		};
	});
</script>

<div class="section-grid" bind:this={gridEl}>
	<div class="stage-col">
		{#if heading}<div class="heading">{@render heading()}</div>{/if}
		<div class="stage" bind:this={stageEl} aria-label={player.beat?.label ?? player.beat?.title} role="group">
			{@render stage()}
		</div>
	</div>
	<div class="notes-col">
		<NotesPanel />
	</div>
	<svg class="leaders" aria-hidden="true">
		{#each lines as l (l.id)}<path d={l.d} />{/each}
	</svg>
</div>

<style>
	.section-grid {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr) var(--notes-w);
		gap: 1.25rem;
		padding: 1.25rem var(--gutter) calc(var(--playerbar-h) + var(--safe-bottom) + 1.5rem) 0.5rem;
		min-width: 0;
	}
	.stage-col {
		min-width: 0;
	}
	.heading {
		margin-bottom: 0.75rem;
	}
	.stage {
		position: relative;
		min-height: 420px;
		padding: clamp(0.75rem, 2vw, 1.25rem);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
		min-width: 0;
	}
	.notes-col {
		position: sticky;
		top: calc(var(--topbar-h) + var(--safe-top) + 1rem);
		align-self: start;
		max-height: calc(100dvh - var(--topbar-h) - var(--playerbar-h) - 2rem);
		overflow-y: auto;
		padding-right: 2px;
	}
	.leaders {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
		overflow: visible;
	}
	.leaders path {
		fill: none;
		stroke: var(--text-faint);
		stroke-width: 1.2;
		stroke-dasharray: 3 3;
	}
	@media (max-width: 1023px) {
		.section-grid {
			padding-left: var(--gutter);
		}
	}
	@media (max-width: 860px) {
		.section-grid {
			grid-template-columns: minmax(0, 1fr);
			gap: 0.75rem;
		}
		.stage-col {
			position: sticky;
			top: calc(var(--topbar-h) + var(--safe-top));
			z-index: 2;
			background: var(--bg);
			padding-top: 0.25rem;
		}
		.stage {
			min-height: 0;
			max-height: 58dvh;
			overflow: auto;
		}
		.notes-col {
			position: static;
			max-height: none;
		}
	}
</style>
