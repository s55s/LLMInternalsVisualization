<!-- Settings panel (§8.9): theme, motion, speed, hardware data, provenance badges, note size, shortcuts. -->
<script lang="ts">
	import { player } from '$lib/player/player.svelte';
	import { formatSpeed, SPEED_PRESETS } from '$lib/player/timing';
	import {
		settings,
		type HardwareView,
		type Motion,
		type NoteSize,
		type Theme
	} from '$lib/stores/settings.svelte';
	import Icon from './Icon.svelte';

	let { open, onClose, onShortcuts }: { open: boolean; onClose: () => void; onShortcuts: () => void } =
		$props();
	let panel = $state<HTMLElement>();

	function set<K extends 'theme' | 'motion' | 'hardware' | 'noteSize' | 'badges'>(
		key: K,
		v: (typeof settings)[K]
	) {
		(settings[key] as unknown) = v;
		settings.apply();
		settings.save();
	}
	$effect(() => {
		if (open) panel?.querySelector<HTMLElement>('button')?.focus();
	});
	const themes: [Theme, string][] = [
		['system', 'System'],
		['light', 'Light'],
		['dark', 'Dark']
	];
	const motions: [Motion, string][] = [
		['full', 'Full'],
		['reduced', 'Reduced']
	];
	const hws: [HardwareView, string][] = [
		['gpu', 'GPU'],
		['cpu', 'CPU'],
		['both', 'Both']
	];
	const sizes: [NoteSize, string][] = [
		['sm', 'Small'],
		['md', 'Medium'],
		['lg', 'Large']
	];
</script>

{#if open}
	<button class="scrim" type="button" aria-label="Close settings" onclick={onClose}></button>
	<div
		class="panel"
		role="dialog"
		aria-modal="true"
		aria-label="Settings"
		tabindex="-1"
		bind:this={panel}
		onkeydown={(e) => e.key === 'Escape' && onClose()}
	>
		<div class="head">
			<h2>Settings</h2>
			<button class="icon-btn" type="button" aria-label="Close" onclick={onClose}>
				<Icon name="close" />
			</button>
		</div>
		<div class="row">
			<span class="lbl" id="s-theme">Theme</span>
			<div class="seg" role="group" aria-labelledby="s-theme">
				{#each themes as [v, l] (v)}<button
						type="button"
						aria-pressed={settings.theme === v}
						onclick={() => set('theme', v)}
					>
						{l}
					</button>{/each}
			</div>
		</div>
		<div class="row">
			<span class="lbl" id="s-motion">Motion</span>
			<div class="seg" role="group" aria-labelledby="s-motion">
				{#each motions as [v, l] (v)}<button
						type="button"
						aria-pressed={settings.motion === v}
						onclick={() => set('motion', v)}
					>
						{l}
					</button>{/each}
			</div>
			{#if settings.systemReducedMotion}<p class="hint">
					Your system asks for reduced motion; animations are simplified.
				</p>{/if}
		</div>
		<div class="row">
			<span class="lbl" id="s-speed">Cinematic speed</span>
			<div class="seg" role="group" aria-labelledby="s-speed">
				{#each SPEED_PRESETS as s (s)}<button
						type="button"
						aria-pressed={settings.speed === s}
						onclick={() => player.setSpeed(s)}
					>
						{formatSpeed(s)}
					</button>{/each}
			</div>
			<p class="hint">Custom speeds (0.25×–3×) are in the speed menu of the player bar.</p>
		</div>
		<div class="row">
			<span class="lbl" id="s-hw">Hardware data</span>
			<div class="seg" role="group" aria-labelledby="s-hw">
				{#each hws as [v, l] (v)}<button
						type="button"
						aria-pressed={settings.hardware === v}
						onclick={() => set('hardware', v)}
					>
						{l}
					</button>{/each}
			</div>
		</div>
		<div class="row">
			<span class="lbl" id="s-badges">Provenance badges</span>
			<div class="seg" role="group" aria-labelledby="s-badges">
				<button type="button" aria-pressed={settings.badges} onclick={() => set('badges', true)}>Show</button>
				<button type="button" aria-pressed={!settings.badges} onclick={() => set('badges', false)}>
					Hide
				</button>
			</div>
			<p class="hint">
				Line styles keep showing provenance either way: solid = measured, thin = computed, dashed = inferred.
			</p>
		</div>
		<div class="row">
			<span class="lbl" id="s-notes">Note size</span>
			<div class="seg" role="group" aria-labelledby="s-notes">
				{#each sizes as [v, l] (v)}<button
						type="button"
						aria-pressed={settings.noteSize === v}
						onclick={() => set('noteSize', v)}
					>
						{l}
					</button>{/each}
			</div>
		</div>
		<button class="btn" type="button" onclick={onShortcuts}>
			<Icon name="keyboard" size={18} /> Keyboard shortcuts
		</button>
	</div>
{/if}

<style>
	.scrim {
		position: fixed;
		inset: 0;
		z-index: 55;
		border: 0;
		background: var(--scrim);
	}
	.panel {
		position: fixed;
		z-index: 56;
		top: calc(var(--topbar-h) + var(--safe-top) + 8px);
		right: var(--gutter);
		width: min(380px, calc(100vw - 2 * var(--gutter)));
		max-height: calc(100dvh - var(--topbar-h) - var(--playerbar-h) - 32px);
		overflow-y: auto;
		padding: 1rem;
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow);
		display: grid;
		gap: 0.9rem;
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	h2 {
		margin: 0;
		font-size: var(--fs-lg);
	}
	.row {
		display: grid;
		gap: 0.35rem;
	}
	.lbl {
		font-size: var(--fs-sm);
		font-weight: 600;
	}
	.hint {
		margin: 0;
		font-size: var(--fs-xs);
		color: var(--text-faint);
	}
</style>
