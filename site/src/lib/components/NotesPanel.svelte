<!--
  Caption under the stage (§8.7): one note at a time, large and centered in the reading column. Dots show
  the note sub-steps of the current beat (clickable in Explore mode). Definition cards sit inside the note that
  introduces the term; the side-quest prompt, the junction card and "resume" appear right below, so the eyes
  never leave the column. In a window-fitted column (SectionView) the notes box gets the caption slot's
  height minus whatever those extras take.
-->
<script lang="ts">
	import { term } from '$lib/content/glossary';
	import { byId } from '$lib/content/sections';
	import { player } from '$lib/player/player.svelte';
	import { cubicOut } from 'svelte/easing';
	import { fade, fly } from 'svelte/transition';
	import { tick, untrack } from 'svelte';
	import Icon from './Icon.svelte';
	import Rich from './Rich.svelte';

	const beat = $derived(player.beat);
	const notes = $derived(beat?.notes ?? []);
	const junction = $derived(beat?.junction ? byId(beat.junction.sideQuest) : null);
	/** Newest note first; earlier notes of the beat sit below it in the scroller. */
	const stack = $derived(player.noteIndex < 0 ? [] : notes.slice(0, player.noteIndex + 1).reverse());

	/*
	 * The scroller is tall enough for the newest note and the whole note before it, so both stay readable after
	 * a push-down. If there are earlier notes still, a short peek of the next one shows below (under the fade);
	 * the rest is reached by scrolling (scrollbar hidden). Gradient masks fade whichever edge has more content
	 * beyond it, and a small arrow marks that scrolling is possible.
	 */
	const PEEK = 34;

	/**
	 * The push-down: like svelte's `flip`, but it only moves the note. `flip` also scales a note whose size
	 * changed, which stretches the text like a bitmap.
	 */
	function slide(
		_node: Element,
		{ from, to }: { from: DOMRect; to: DOMRect },
		{ duration }: { duration: number }
	) {
		const dx = from.left - to.left;
		const dy = from.top - to.top;
		return {
			duration,
			easing: cubicOut,
			css: (_t: number, u: number) => `transform: translate(${u * dx}px, ${u * dy}px)`
		};
	}

	/** Definition cards stay with the note that introduced them, also once it is pushed down. */
	let defsByNote = $state<Record<string, string[]>>({});
	$effect(() => {
		void beat?.id;
		defsByNote = {};
	});
	$effect(() => {
		const id = notes[player.noteIndex]?.id;
		const cards = player.definitionCards;
		if (id && cards.length) untrack(() => (defsByNote = { ...defsByNote, [id]: cards }));
	});
	let scroller = $state<HTMLElement>();
	let firstH = $state(0);
	let secondH = $state(0);
	let gap = $state(0);
	let atTop = $state(true);
	let atBottom = $state(true);
	let extrasH = $state(0);
	const boxH = $derived.by(() => {
		if (firstH <= 0) return undefined;
		if (stack.length < 2 || secondH <= 0) return firstH;
		return firstH + gap + secondH + (stack.length > 2 ? gap + PEEK : 0);
	});

	/*
	 * Edges are judged against where the box is heading, not its state mid-transition: the height it grows or
	 * shrinks to, and only the notes that stay (leaving notes still take up room while they fade out).
	 * Otherwise the arrow and the fade flash until the animations have settled.
	 */
	function updateEdges() {
		const box = scroller;
		if (!box) return;
		const max = parseFloat(getComputedStyle(box).maxHeight);
		const h = boxH === undefined ? box.clientHeight : Math.min(boxH, Number.isFinite(max) ? max : Infinity);
		const kept = stack
			.map((n) => box.querySelector<HTMLElement>(`[data-note="${n.id}"]`))
			.filter((el): el is HTMLElement => !!el);
		const content = kept.reduce((sum, el) => sum + el.offsetHeight, 0) + Math.max(0, kept.length - 1) * gap;
		atTop = box.scrollTop <= 1;
		atBottom = box.scrollTop + h >= content - 1;
	}
	$effect(updateEdges); // re-judge whenever the target height changes

	// Measure the two newest notes (their heights change with the text, the font scale and the viewport).
	$effect(() => {
		const box = scroller;
		const els = stack
			.slice(0, 2)
			.map((n) => box?.querySelector<HTMLElement>(`[data-note="${n.id}"]`))
			.filter((el): el is HTMLElement => !!el);
		if (!box || !els.length) {
			firstH = secondH = 0;
			return;
		}
		const measure = () => {
			firstH = els[0].offsetHeight;
			secondH = els[1]?.offsetHeight ?? 0;
			gap = parseFloat(getComputedStyle(box).rowGap) || 0;
			updateEdges();
		};
		const ro = new ResizeObserver(measure);
		for (const el of els) ro.observe(el);
		return () => ro.disconnect();
	});

	// A new note always starts at the top of the scroller.
	$effect(() => {
		void player.noteIndex;
		void beat?.id;
		if (!scroller) return;
		scroller.scrollTo({ top: 0, behavior: 'smooth' });
		tick().then(updateEdges);
		const t = setTimeout(updateEdges, 700); // after the push-down animation settles
		return () => clearTimeout(t);
	});

	function scrollDown() {
		scroller?.scrollBy({ top: Math.max(60, (scroller.clientHeight ?? 0) * 0.8), behavior: 'smooth' });
	}

	// Cinematic: keep the caption in view when a new note arrives (only scrolls if it is off-screen).
	let captionEl = $state<HTMLElement>();
	$effect(() => {
		void player.noteIndex;
		if (player.mode !== 'cinematic' || !captionEl) return;
		tick().then(() => {
			const r = captionEl!.getBoundingClientRect();
			const bar = document.querySelector('.playerbar')?.getBoundingClientRect().top ?? window.innerHeight;
			if (r.bottom > bar - 8) window.scrollBy({ top: r.bottom - bar + 24, behavior: 'smooth' });
		});
	});
</script>

<section class="caption" aria-label="Notes" bind:this={captionEl}>
	{#if notes.length > 1}
		<div class="dots" role="group" aria-label="Notes of this step">
			{#each notes as n, i (n.id)}
				<button
					type="button"
					class="dot"
					class:on={i === player.noteIndex}
					class:seen={i < player.noteIndex}
					aria-label="Note {i + 1} of {notes.length}"
					aria-current={i === player.noteIndex ? 'step' : undefined}
					disabled={player.mode === 'cinematic' && player.playing}
					onclick={() => player.pickNote(i)}
				></button>
			{/each}
		</div>
	{/if}

	<div class="notes-wrap">
		<div
			class="live"
			class:fade-top={!atTop}
			class:fade-bottom={!atBottom}
			style:height={boxH === undefined ? undefined : `${boxH}px`}
			style:max-height={extrasH > 0 ? `calc(var(--notes-max, 55vh) - ${extrasH}px - 0.6rem)` : undefined}
			aria-live="polite"
			bind:this={scroller}
			onscroll={updateEdges}
		>
			{#each stack as n, k (n.id)}
				<div
					class="note {n.kind ?? 'info'}"
					class:prev={k > 0}
					data-note={n.id}
					animate:slide={{ duration: 550 }}
					in:fly={{ y: -16, duration: 450, delay: 150 }}
					out:fade={{ duration: 250 }}
					onoutroend={updateEdges}
				>
					{#if n.kind === 'key'}<span class="kicker">Key point</span>{/if}
					<p><Rich text={n.text} /></p>
					{#each defsByNote[n.id] ?? [] as id (id)}
						{@const t = term(id)}
						{#if t}
							<div class="defcard" in:fly={{ y: 8, duration: 280 }}>
								<span class="kicker">Definition</span>
								<strong>{t.term}</strong>
								<span class="def">{t.def}</span>
							</div>
						{/if}
					{/each}
				</div>
			{/each}
		</div>
		{#if !atBottom}
			<button
				class="more"
				type="button"
				aria-label="Scroll to earlier notes"
				title="Earlier notes"
				onclick={scrollDown}
				transition:fade={{ duration: 200 }}
			>
				<Icon name="chevronDown" size={18} />
			</button>
		{/if}
	</div>

	<div class="extras" bind:offsetHeight={extrasH}>
		{#if player.windowOpen && player.sideQuestWindow}
			{@const sq = byId(player.sideQuestWindow.sideQuest)}
			<button
				class="sq-prompt"
				type="button"
				onclick={() => player.enterSideQuest()}
				transition:fade={{ duration: 150 }}
			>
				<svg class="ring" viewBox="0 0 36 36" aria-hidden="true">
					<circle cx="18" cy="18" r="15" class="bg" />
					<circle
						cx="18"
						cy="18"
						r="15"
						class="fg"
						style="stroke-dashoffset:{(1 - player.windowRemaining) * 94.25}"
					/>
				</svg>
				<span>
					<span class="kicker">Side-quest · {sq.minutes} min</span>
					<strong>{sq.title}</strong>
					<span class="how">
						<span class="kb">Press <kbd>Space</kbd> to take it</span><span class="tap">Tap to take it</span>
					</span>
				</span>
			</button>
		{/if}

		{#if junction && player.mode === 'explore'}
			<div class="junction">
				<Icon name="branch" />
				<div>
					<span class="kicker">Optional side-quest · {junction.minutes} min</span>
					<strong>{junction.title}</strong>
					<div class="actions">
						<button class="btn primary" type="button" onclick={() => player.enterSideQuest(junction.id)}>
							Take the side-quest
						</button>
						<button class="btn" type="button" onclick={() => player.next()}>Skip</button>
					</div>
				</div>
			</div>
		{/if}

		{#if player.interrupted}
			<button class="btn primary resume" type="button" onclick={() => player.resumeCinematic()}>
				<Icon name="play" size={16} /> Resume cinematic
			</button>
		{/if}
	</div>
</section>

<style>
	.caption {
		display: grid;
		gap: 0.6rem;
		justify-items: center;
		min-height: 6rem;
		font-size: calc(var(--fs-note) * var(--note-scale));
	}
	.notes-wrap {
		position: relative;
		width: 100%;
	}
	.live {
		--ft: 0px;
		--fb: 0px;
		/* a little side room so the current note's shadow is not clipped */
		width: calc(100% + 12px);
		margin-inline: -6px;
		padding-inline: 6px;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-width: none;
		/* two long notes on a small screen would push the stage away; beyond this, scrolling takes over */
		max-height: var(--notes-max, 55vh);
		/* same duration as the push-down (animate:slide), so the box grows with the notes */
		transition: height 550ms var(--ease);
		/* gradient fade over whichever edge has more content beyond it */
		-webkit-mask-image: linear-gradient(
			to bottom,
			transparent 0,
			#000 var(--ft),
			#000 calc(100% - var(--fb)),
			transparent 100%
		);
		mask-image: linear-gradient(
			to bottom,
			transparent 0,
			#000 var(--ft),
			#000 calc(100% - var(--fb)),
			transparent 100%
		);
	}
	.live::-webkit-scrollbar {
		display: none;
	}
	.live.fade-top {
		--ft: 28px;
	}
	.live.fade-bottom {
		--fb: 40px;
	}
	.more {
		position: absolute;
		right: 0.4rem;
		bottom: 0.1rem;
		display: grid;
		place-items: center;
		width: 26px;
		height: 26px;
		padding: 0;
		border: none;
		border-radius: 50%;
		background: transparent;
		color: var(--text-faint);
		cursor: pointer;
		animation: nudge 2.4s var(--ease) infinite;
	}
	.more:hover,
	.more:focus-visible {
		color: var(--text-muted);
		background: var(--surface-2);
	}
	@keyframes nudge {
		0%,
		70%,
		100% {
			transform: translateY(0);
		}
		85% {
			transform: translateY(3px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.more {
			animation: none;
		}
	}
	.note {
		flex: none;
		width: 100%;
		padding: 0.9rem 1.2rem;
		border-left: 4px solid var(--border-strong);
		border-radius: var(--radius);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
		line-height: 1.55;
	}
	.note p {
		margin: 0;
	}
	/* earlier notes: full contrast (the scroller's gradient does the fading), only the card is quieter */
	.note.prev {
		box-shadow: none;
		background: var(--surface-2);
	}
	.note.key {
		border-left-color: var(--key);
		background: color-mix(in srgb, var(--c-blue) 8%, var(--surface));
	}
	.note.data {
		border-left-color: var(--text-muted);
	}
	.kicker {
		display: block;
		font-size: 0.72rem;
		font-weight: 650;
		letter-spacing: 0.07em;
		text-transform: uppercase;
		color: var(--text-faint);
		margin-bottom: 0.25rem;
	}
	.dots {
		display: flex;
		gap: 0.45rem;
	}
	.dot {
		width: 10px;
		height: 10px;
		padding: 0;
		border: 1.5px solid var(--border-strong);
		border-radius: 50%;
		background: transparent;
		cursor: pointer;
	}
	.dot.seen {
		background: var(--border-strong);
	}
	.dot.on {
		background: var(--c-blue);
		border-color: var(--c-blue);
		transform: scale(1.2);
	}
	.dot:disabled {
		cursor: default;
	}
	.defcard {
		margin-top: 0.6rem;
		padding: 0.5rem 0.8rem;
		border: 1px dashed var(--border-strong);
		border-radius: var(--radius-sm);
		background: var(--surface-2);
		font-size: 0.85em;
		line-height: 1.45;
	}
	.extras {
		display: grid;
		gap: 0.6rem;
		justify-items: center;
		width: 100%;
	}
	.extras:empty {
		display: none;
	}
	.defcard strong {
		margin-right: 0.4rem;
	}
	.def {
		color: var(--text-muted);
	}
	.sq-prompt {
		display: flex;
		gap: 0.85rem;
		align-items: center;
		width: 100%;
		padding: 0.8rem 1rem;
		border: 1.5px solid var(--c-blue);
		border-radius: var(--radius);
		background: color-mix(in srgb, var(--c-blue) 9%, var(--surface));
		text-align: left;
		cursor: pointer;
		font-size: 0.95em;
	}
	.sq-prompt > span {
		display: grid;
	}
	.ring {
		flex: none;
		width: 40px;
		height: 40px;
		transform: rotate(-90deg);
	}
	.ring circle {
		fill: none;
		stroke-width: 3;
	}
	.ring .bg {
		stroke: var(--surface-3);
	}
	.ring .fg {
		stroke: var(--c-blue);
		stroke-dasharray: 94.25;
		transition: stroke-dashoffset 60ms linear;
	}
	.how {
		font-size: var(--fs-sm);
		color: var(--text-muted);
	}
	.tap {
		display: none;
	}
	@media (hover: none) and (pointer: coarse) {
		.kb {
			display: none;
		}
		.tap {
			display: inline;
		}
	}
	.junction {
		display: flex;
		gap: 0.8rem;
		width: 100%;
		padding: 0.9rem 1rem;
		border: 1px dashed var(--border-strong);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text-muted);
	}
	.junction strong {
		display: block;
		color: var(--text);
		margin-bottom: 0.5rem;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
</style>
