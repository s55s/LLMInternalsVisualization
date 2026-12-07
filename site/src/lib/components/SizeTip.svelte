<!--
  A small tip for desktop windows too short for the fitted layout (§8.8): suggests fullscreen or zooming out.
  It floats under the top bar, so it doesn't change the layout, and goes away when dismissed, after a while,
  or when the window becomes tall enough. Once gone, it stays hidden for the rest of the visit.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';
	import Icon from './Icon.svelte';

	/** Below this page height many figures have to shrink to 70%, and a few scroll. */
	const SHORT_QUERY = '(min-width: 701px) and (max-height: 849px)';
	const KEY = 'llmvis:size-tip-dismissed';
	const AUTO_HIDE_MS = 20_000;

	let short = $state(false);
	let dismissed = $state(true);
	let mac = $state(false);
	const show = $derived(short && !dismissed);

	function dismiss() {
		dismissed = true;
		try {
			sessionStorage.setItem(KEY, '1');
		} catch {
			/* storage unavailable: hidden for this page view only */
		}
	}

	onMount(() => {
		try {
			dismissed = sessionStorage.getItem(KEY) === '1';
		} catch {
			dismissed = false;
		}
		mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
		const mq = window.matchMedia(SHORT_QUERY);
		short = mq.matches;
		const onChange = () => (short = mq.matches);
		mq.addEventListener('change', onChange);
		return () => mq.removeEventListener('change', onChange);
	});

	// Counts as seen once it has been on screen for a while.
	$effect(() => {
		if (!show) return;
		const t = setTimeout(dismiss, AUTO_HIDE_MS);
		return () => clearTimeout(t);
	});
</script>

{#if show}
	<div class="tip" role="status" transition:fade={{ duration: 200 }}>
		<p>
			This tutorial works best in a larger window. Try fullscreen (<kbd>{mac ? 'Ctrl+⌘+F' : 'F11'}</kbd>) or
			zooming out (<kbd>{mac ? '⌘ −' : 'Ctrl + −'}</kbd>).
		</p>
		<button class="close" type="button" aria-label="Dismiss" onclick={dismiss}>
			<Icon name="close" size={16} />
		</button>
	</div>
{/if}

<style>
	.tip {
		position: fixed;
		top: calc(var(--topbar-h) + var(--safe-top) + 8px);
		right: var(--gutter);
		z-index: 45;
		display: flex;
		align-items: flex-start;
		gap: 0.4rem;
		max-width: 340px;
		padding: 0.6rem 0.4rem 0.6rem 0.85rem;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
		box-shadow: var(--shadow);
		font-size: var(--fs-sm);
		line-height: 1.45;
		color: var(--text-muted);
	}
	p {
		margin: 0;
	}
	kbd {
		font-family: var(--font-mono);
		font-size: 0.9em;
		color: var(--text);
		white-space: nowrap;
	}
	.close {
		display: grid;
		place-items: center;
		flex: none;
		width: 28px;
		height: 28px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: transparent;
		color: var(--text-faint);
		cursor: pointer;
	}
	.close:hover,
	.close:focus-visible {
		background: var(--surface-2);
		color: var(--text);
	}
</style>
