<!--
  One section: the visualization stage with the caption (current note) directly beneath it, in a single
  centered column so the eyes move up and down only. The anchored stage element of the current note is
  emphasized and everything else is dimmed.

  On desktop-sized windows the column fits between the top bar and the player bar, so the page never scrolls:
  the caption gets a fixed-height slot at the bottom (the stage doesn't jump when a note arrives) and the
  stage takes the rest. A scene taller than its room is scaled down as a whole, like an image fitted into a
  box. Small or short windows keep the normal page flow.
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
		/** A long document scrolls with the page instead of fitting the window. */
		document?: boolean;
	}
	let { script, stage, heading, wide = false, document: isDocument = false }: Props = $props();

	let stageEl = $state<HTMLElement>();

	/** Keep in sync with the `.fit` media query below. */
	const FIT_QUERY = '(min-width: 701px) and (min-height: 600px)';
	/** Below this, text in a scaled scene gets too small; the rest scrolls inside the stage. */
	const MIN_SCALE = 0.7;
	let fits = $state(false);
	/** Padding of the room (and pulled back with a negative margin): the highlight outline around a note's
	 *  target reaches 9px outside it, and the room clips at its padding edge. Keep in sync with the CSS. */
	const ROOM_PAD = 10;
	let roomBox = $state(0);
	const room = $derived(Math.max(0, roomBox - 2 * ROOM_PAD));
	let natural = $state(0);
	const scale = $derived(
		fits && !isDocument && room > 0 && natural > room ? Math.max(MIN_SCALE, room / natural) : 1
	);

	onMount(() => {
		player.load(script, decodeURIComponent(page.url.hash.slice(1)) || null);
		const mq = window.matchMedia(FIT_QUERY);
		fits = mq.matches;
		const onChange = () => (fits = mq.matches);
		mq.addEventListener('change', onChange);
		return () => mq.removeEventListener('change', onChange);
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

<div class="column" class:wide class:fit={!isDocument}>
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
			<div class="room" bind:clientHeight={roomBox}>
				<!-- the box takes the scaled height, so the unscaled layout box doesn't make the room scroll -->
				<div
					class="scene-box"
					class:scaled={scale < 1}
					style:height={scale < 1 ? `${natural * scale}px` : undefined}
				>
					<div
						class="scene"
						bind:offsetHeight={natural}
						style:transform={scale < 1 ? `scale(${scale})` : undefined}
					>
						{@render stage()}
					</div>
				</div>
			</div>
		{/if}
	</div>
	<div class="caption-slot"><NotesPanel /></div>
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
	.scene {
		transform-origin: top center;
	}
	.scene-box.scaled {
		overflow: clip;
		/* room for the highlight outline (see ROOM_PAD) */
		overflow-clip-margin: 10px;
	}
	@media (max-width: 700px) {
		.stage {
			min-height: 0;
		}
	}
	/* Keep in sync with FIT_QUERY. */
	@media (min-width: 701px) and (min-height: 600px) {
		.column.fit {
			--caption-h: clamp(8rem, 28dvh, 16rem);
			/* the notes box: the caption slot minus the note dots above it */
			--notes-max: calc(var(--caption-h) - 1.6rem);
			height: calc(100dvh - var(--topbar-h) - var(--safe-top) - var(--playerbar-h) - var(--safe-bottom));
			padding-block: 0.75rem;
			display: flex;
			flex-direction: column;
			gap: 0.75rem;
		}
		.fit > * {
			flex: none;
		}
		.fit .stage {
			flex: 1 1 0;
			min-height: 0;
			display: flex;
			flex-direction: column;
			padding-block: 1rem;
			overflow: hidden;
		}
		.fit .beat-title {
			flex: none;
		}
		.fit .room {
			flex: 1 1 0;
			min-height: 0;
			/* wide content scrolls sideways; vertically only when even the smallest scale is not enough */
			overflow: auto;
			/* room for the highlight outline at the edges, without changing the layout (see ROOM_PAD) */
			padding: 10px;
			margin: -10px;
			/* visuals size themselves against the room (cqh) instead of the window, leaving space for
			   their controls and captions; whatever is still too tall gets scaled */
			container-type: size;
			--viz-max-h: max(220px, calc(100cqh - 6.5rem));
			--viz-tall-max-h: max(260px, calc(100cqh - 3.4rem));
		}
		.fit .caption-slot {
			height: var(--caption-h);
		}
	}
</style>
