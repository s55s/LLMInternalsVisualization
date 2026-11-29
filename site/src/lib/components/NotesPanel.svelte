<!-- Notes column: directed notes, definition cards (cinematic), side-quest prompt and junction card (§8.8, §9.4). -->
<script lang="ts">
	import { term } from '$lib/content/glossary';
	import { byId } from '$lib/content/sections';
	import { player } from '$lib/player/player.svelte';
	import { fly, fade } from 'svelte/transition';
	import Icon from './Icon.svelte';
	import Rich from './Rich.svelte';

	const beat = $derived(player.beat);
	const junction = $derived(beat?.junction ? byId(beat.junction.sideQuest) : null);
	const keyPoints = $derived(
		(player.script?.beats ?? []).flatMap((b) => (b.notes ?? []).filter((n) => n.kind === 'key'))
	);
</script>

<aside class="notes" aria-label="Notes">
	<div class="live" aria-live="polite">
		{#each player.visibleNotes as n (n.id)}
			<div
				class="note {n.kind ?? 'info'}"
				data-note-id={n.id}
				data-anchor-target={n.anchor}
				in:fly={{ y: 10, duration: 260 }}
				out:fade={{ duration: 120 }}
			>
				{#if n.kind === 'key'}<span class="kicker">Key point</span>{/if}
				<p><Rich text={n.text} /></p>
			</div>
		{/each}
	</div>

	{#each player.definitionCards as id (id)}
		{@const t = term(id)}
		{#if t}
			<div class="defcard" in:fly={{ x: 16, duration: 260 }} out:fade={{ duration: 150 }}>
				<span class="kicker">Definition</span>
				<strong>{t.term}</strong>
				<p>{t.def}</p>
			</div>
		{/if}
	{/each}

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

	{#if keyPoints.length && player.beatIndex === player.beatCount - 1}
		<details class="keypoints">
			<summary>Key points of this section</summary>
			<ul>
				{#each keyPoints as k (k.id)}<li><Rich text={k.text} /></li>{/each}
			</ul>
		</details>
	{/if}
</aside>

<style>
	.notes {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
		min-width: 0;
		font-size: calc(var(--fs-md) * var(--note-scale));
	}
	.live {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
	}
	.note {
		position: relative;
		padding: 0.75rem 0.9rem;
		border: 1px solid var(--border);
		border-left: 3px solid var(--border-strong);
		border-radius: var(--radius);
		background: var(--surface);
		box-shadow: var(--shadow-sm);
	}
	.note p {
		margin: 0;
	}
	.note.key {
		border-left-color: var(--key);
		background: color-mix(in srgb, var(--c-blue) 7%, var(--surface));
	}
	.note.data {
		border-left-color: var(--text-muted);
	}
	.kicker {
		display: block;
		font-size: 0.68rem;
		font-weight: 650;
		letter-spacing: 0.07em;
		text-transform: uppercase;
		color: var(--text-faint);
		margin-bottom: 0.2rem;
	}
	.defcard {
		padding: 0.65rem 0.85rem;
		border: 1px dashed var(--border-strong);
		border-radius: var(--radius);
		background: var(--surface-2);
		font-size: 0.92em;
	}
	.defcard p {
		margin: 0.2rem 0 0;
		color: var(--text-muted);
	}
	.sq-prompt {
		display: flex;
		gap: 0.75rem;
		align-items: center;
		width: 100%;
		padding: 0.7rem 0.85rem;
		border: 1.5px solid var(--c-blue);
		border-radius: var(--radius);
		background: color-mix(in srgb, var(--c-blue) 9%, var(--surface));
		text-align: left;
		cursor: pointer;
	}
	.sq-prompt > span {
		display: grid;
	}
	.ring {
		flex: none;
		width: 36px;
		height: 36px;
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
		gap: 0.7rem;
		padding: 0.8rem 0.9rem;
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
	.resume {
		align-self: flex-start;
	}
	.keypoints {
		padding: 0.6rem 0.8rem;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
		font-size: 0.92em;
	}
	.keypoints summary {
		cursor: pointer;
		font-weight: 600;
	}
	.keypoints ul {
		margin: 0.5rem 0 0;
		padding-left: 1.1rem;
	}
</style>
