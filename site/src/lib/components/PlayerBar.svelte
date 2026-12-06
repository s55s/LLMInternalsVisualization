<!-- Player bar (§8.9): prev / play-pause / next, beat scrubber, speed menu, mode and side-quest indicator. -->
<script lang="ts">
	import { player } from '$lib/player/player.svelte';
	import { formatSpeed, SPEED_MAX, SPEED_MIN, SPEED_PRESETS, SPEED_STEP } from '$lib/player/timing';
	import { settings } from '$lib/stores/settings.svelte';
	import Icon from './Icon.svelte';

	let speedOpen = $state(false);
	let custom = $state(settings.speed);
	const isPreset = $derived((SPEED_PRESETS as readonly number[]).includes(settings.speed));
	/** Explore mode: the beat has played to its end, so the play button replays it from the start. */
	const ended = $derived(player.mode === 'explore' && !player.playing && player.progress >= 1);

	function onScrub(e: Event) {
		player.goto(Number((e.currentTarget as HTMLInputElement).value));
	}
</script>

<div class="playerbar" role="region" aria-label="Playback">
	<div class="controls">
		<button
			class="icon-btn"
			type="button"
			aria-label="Previous beat"
			onclick={() => player.prev()}
			disabled={player.beatIndex === 0}
		>
			<Icon name="prev" />
		</button>
		<button
			class="play"
			type="button"
			aria-label={player.playing ? 'Pause' : ended ? 'Replay' : 'Play'}
			onclick={() => player.toggle()}
		>
			<Icon name={player.playing ? 'pause' : ended ? 'replay' : 'play'} size={22} />
		</button>
		<button class="icon-btn" type="button" aria-label="Next beat" onclick={() => player.next()}>
			<Icon name="next" />
		</button>
	</div>

	<div class="scrub">
		<div class="where">
			<span class="sec">{player.section?.title ?? ''}</span>
			{#if player.beat}<span class="beat">· {player.beat.title}</span>{/if}
			<span class="count">{player.beatIndex + 1}/{player.beatCount}</span>
		</div>
		<div class="track">
			<input
				type="range"
				min="0"
				max={Math.max(0, player.beatCount - 1)}
				step="1"
				value={player.beatIndex}
				oninput={onScrub}
				aria-label="Beat"
				aria-valuetext={player.beat?.title}
			/>
			<div class="ticks" aria-hidden="true">
				{#each player.script?.beats ?? [] as b, i (b.id)}
					<span
						class="tick"
						class:done={i < player.beatIndex}
						class:cur={i === player.beatIndex}
						class:jn={!!b.junction}
					>
						{#if i === player.beatIndex}<span class="fill" style="width:{player.progress * 100}%"></span>{/if}
					</span>
				{/each}
			</div>
		</div>
	</div>

	<div class="right">
		{#if player.isSideQuest}
			<button class="btn small sq" type="button" onclick={() => player.leaveSideQuest()}>
				<Icon name="chevronLeft" size={16} /> Back to main path
			</button>
		{/if}
		<div class="speed">
			<button
				class="btn small"
				type="button"
				aria-haspopup="true"
				aria-expanded={speedOpen}
				onclick={() => (speedOpen = !speedOpen)}
			>
				{formatSpeed(settings.speed)}
			</button>
			{#if speedOpen}
				<div class="menu" role="menu">
					<div class="presets">
						{#each SPEED_PRESETS as s (s)}
							<button
								type="button"
								role="menuitemradio"
								aria-checked={settings.speed === s}
								onclick={() => {
									player.setSpeed(s);
									speedOpen = false;
								}}
							>
								{formatSpeed(s)}
							</button>
						{/each}
					</div>
					<label class="custom">
						<span>Custom {isPreset ? '' : `(${formatSpeed(settings.speed)})`}</span>
						<input
							type="range"
							min={SPEED_MIN}
							max={SPEED_MAX}
							step={SPEED_STEP}
							bind:value={custom}
							oninput={() => player.setSpeed(custom)}
						/>
						<input
							class="num"
							type="number"
							min={SPEED_MIN}
							max={SPEED_MAX}
							step={SPEED_STEP}
							bind:value={custom}
							onchange={() => player.setSpeed(custom)}
							aria-label="Custom speed"
						/>
					</label>
				</div>
			{/if}
		</div>
		<span class="mode-pill" class:cine={player.mode === 'cinematic'}>
			{player.mode === 'cinematic' ? 'Cinematic' : 'Explore'}
		</span>
	</div>
</div>

<style>
	.playerbar {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		z-index: 40;
		display: grid;
		grid-template-columns: auto 1fr auto;
		align-items: center;
		gap: 0.75rem;
		height: calc(var(--playerbar-h) + var(--safe-bottom));
		padding: 0 var(--gutter) var(--safe-bottom);
		border-top: 1px solid var(--border);
		background: color-mix(in srgb, var(--bg) 92%, transparent);
		backdrop-filter: blur(10px);
	}
	.controls {
		display: flex;
		align-items: center;
		gap: 0.2rem;
	}
	.play {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border: 0;
		border-radius: 50%;
		background: var(--c-blue);
		color: var(--bg);
		cursor: pointer;
	}
	.icon-btn:disabled {
		opacity: 0.35;
		cursor: default;
	}
	.scrub {
		min-width: 0;
		display: grid;
		gap: 0.2rem;
	}
	.where {
		display: flex;
		gap: 0.35rem;
		font-size: var(--fs-xs);
		color: var(--text-muted);
		white-space: nowrap;
		overflow: hidden;
	}
	.where .sec {
		font-weight: 600;
		color: var(--text);
	}
	.where .beat {
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.where .count {
		margin-left: auto;
		font-variant-numeric: tabular-nums;
	}
	.track {
		position: relative;
		height: 18px;
	}
	.track input {
		position: absolute;
		inset: 0;
		width: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
		z-index: 1;
	}
	.track input:focus-visible + .ticks {
		outline: 2px solid var(--focus-ring);
		outline-offset: 3px;
		border-radius: 3px;
	}
	.ticks {
		position: absolute;
		inset: 6px 0;
		display: flex;
		gap: 3px;
	}
	.tick {
		position: relative;
		flex: 1;
		border-radius: 3px;
		background: var(--surface-3);
		overflow: hidden;
	}
	.tick.done {
		background: color-mix(in srgb, var(--c-blue) 55%, var(--surface-3));
	}
	.tick.jn {
		background-image: repeating-linear-gradient(90deg, transparent 0 3px, var(--border-strong) 3px 5px);
	}
	.tick .fill {
		position: absolute;
		inset: 0 auto 0 0;
		background: var(--c-blue);
	}
	.right {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.small {
		min-height: 32px;
		padding: 0.2em 0.6em;
		font-size: var(--fs-sm);
		font-variant-numeric: tabular-nums;
	}
	.speed {
		position: relative;
	}
	.menu {
		position: absolute;
		right: 0;
		bottom: calc(100% + 8px);
		width: 240px;
		padding: 0.6rem;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
		box-shadow: var(--shadow);
	}
	.presets {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 4px;
	}
	.presets button {
		min-height: 32px;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--surface);
		cursor: pointer;
		font-variant-numeric: tabular-nums;
	}
	.presets button[aria-checked='true'] {
		border-color: var(--c-blue);
		color: var(--c-blue);
		font-weight: 600;
	}
	.custom {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 0.3rem 0.5rem;
		align-items: center;
		margin-top: 0.6rem;
		font-size: var(--fs-xs);
		color: var(--text-muted);
	}
	.custom span {
		grid-column: 1 / -1;
	}
	.custom .num {
		width: 4.2rem;
		padding: 0.2rem 0.3rem;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg);
		color: var(--text);
	}
	.mode-pill {
		font-size: var(--fs-xs);
		padding: 0.15rem 0.5rem;
		border-radius: 999px;
		background: var(--surface-2);
		color: var(--text-muted);
	}
	.mode-pill.cine {
		background: color-mix(in srgb, var(--c-blue) 18%, var(--surface));
		color: var(--text);
	}
	.sq {
		border-color: color-mix(in srgb, var(--c-blue) 45%, var(--surface));
		background: color-mix(in srgb, var(--c-blue) 12%, var(--surface));
	}
	@media (max-width: 640px) {
		.playerbar {
			gap: 0.4rem;
		}
		.where .beat,
		.mode-pill {
			display: none;
		}
		.sq {
			font-size: 0;
			padding: 0.2em;
		}
	}
</style>
