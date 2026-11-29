<script lang="ts">
	import '@fontsource-variable/inter/wght.css';
	import '@fontsource-variable/jetbrains-mono/wght.css';
	import 'katex/dist/katex.min.css';
	import '$lib/styles/global.css';
	import PlayerBar from '$lib/components/PlayerBar.svelte';
	import SectionRail from '$lib/components/SectionRail.svelte';
	import SettingsPanel from '$lib/components/SettingsPanel.svelte';
	import ShortcutHelp from '$lib/components/ShortcutHelp.svelte';
	import TopBar from '$lib/components/TopBar.svelte';
	import { nextMain, prevMain } from '$lib/content/sections';
	import meta from '$lib/data/meta.json';
	import { player } from '$lib/player/player.svelte';
	import { nextSpeed } from '$lib/player/timing';
	import { settings } from '$lib/stores/settings.svelte';
	import { gsap } from 'gsap';
	import { onMount, type Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
	let railOpen = $state(false);
	let settingsOpen = $state(false);
	let helpOpen = $state(false);

	onMount(() => {
		settings.apply();
		player.restoreVisited();
		gsap.globalTimeline.timeScale(settings.speed);
		const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
		settings.systemReducedMotion = mq.matches;
		const onMq = () => (settings.systemReducedMotion = mq.matches);
		mq.addEventListener('change', onMq);
		const onVis = () => player.onVisibilityChange(document.hidden);
		document.addEventListener('visibilitychange', onVis);
		return () => {
			mq.removeEventListener('change', onMq);
			document.removeEventListener('visibilitychange', onVis);
		};
	});

	function isTyping(e: KeyboardEvent): boolean {
		const t = e.target as HTMLElement | null;
		if (!t) return false;
		const tag = t.tagName;
		return (
			t.isContentEditable ||
			tag === 'TEXTAREA' ||
			tag === 'SELECT' ||
			(tag === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes((t as HTMLInputElement).type))
		);
	}

	function onKeydown(e: KeyboardEvent) {
		if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isTyping(e)) return;
		const id = player.script?.id ?? 'intro';
		switch (e.key) {
			case ' ':
				// During a side-quest window Space always takes the side-quest (§9.4); otherwise a focused
				// button keeps its native Space behavior.
				if (!player.windowOpen && (e.target as HTMLElement)?.tagName === 'BUTTON') return;
				e.preventDefault();
				player.space();
				break;
			case 'ArrowRight':
				if ((e.target as HTMLInputElement)?.type === 'range') return;
				e.preventDefault();
				if (e.shiftKey) {
					const n = nextMain(id);
					if (n) player.navigate(n.path);
				} else player.next();
				break;
			case 'ArrowLeft':
				if ((e.target as HTMLInputElement)?.type === 'range') return;
				e.preventDefault();
				if (e.shiftKey) {
					const p = prevMain(id);
					if (p) player.navigate(p.path);
				} else player.prev();
				break;
			case '[':
				player.setSpeed(nextSpeed(settings.speed, -1));
				break;
			case ']':
				player.setSpeed(nextSpeed(settings.speed, 1));
				break;
			case 'Escape':
				if (helpOpen || settingsOpen || railOpen) {
					helpOpen = settingsOpen = railOpen = false;
				} else if (player.isSideQuest) player.leaveSideQuest();
				break;
			case '?':
				helpOpen = !helpOpen;
				break;
		}
	}
</script>

<svelte:window onkeydown={onKeydown} />

<a class="skip" href="#main">Skip to content</a>
<TopBar onMenu={() => (railOpen = !railOpen)} onSettings={() => (settingsOpen = !settingsOpen)} />
{#if meta.smoke}
	<div class="smoke" role="note">
		Preview data: these numbers come from quick smoke runs (1 repetition, tiny grids), not the final
		measurements.
	</div>
{/if}
<div class="shell">
	<SectionRail open={railOpen} onClose={() => (railOpen = false)} />
	<main id="main" tabindex="-1">
		{@render children()}
	</main>
</div>
<PlayerBar />
<SettingsPanel
	open={settingsOpen}
	onClose={() => (settingsOpen = false)}
	onShortcuts={() => {
		settingsOpen = false;
		helpOpen = true;
	}}
/>
<ShortcutHelp open={helpOpen} onClose={() => (helpOpen = false)} />

<style>
	.shell {
		display: grid;
		grid-template-columns: var(--rail-w) minmax(0, 1fr);
		max-width: 1680px;
		margin: 0 auto;
	}
	main {
		min-width: 0;
		outline: none;
	}
	.skip {
		position: absolute;
		left: -999px;
		top: 0;
		z-index: 100;
		padding: 0.5rem 0.75rem;
		background: var(--surface);
	}
	.skip:focus {
		left: 8px;
		top: 8px;
	}
	.smoke {
		padding: 0.35rem var(--gutter);
		background: color-mix(in srgb, var(--c-orange) 14%, var(--bg));
		color: var(--text);
		font-size: var(--fs-xs);
		text-align: center;
		border-bottom: 1px solid var(--border);
	}
	@media (max-width: 1023px) {
		.shell {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
