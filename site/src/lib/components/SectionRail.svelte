<!-- Section rail (desktop) / bottom sheet (mobile) with progress per section and side-quest branches. -->
<script lang="ts">
	import { base } from '$app/paths';
	import { page } from '$app/state';
	import { SECTIONS } from '$lib/content/sections';
	import { player } from '$lib/player/player.svelte';

	let { open = false, onClose }: { open?: boolean; onClose: () => void } = $props();

	const current = $derived(page.url.pathname.replace(base, '').replace(/\/$/, '') || '/');
	function progressOf(id: string): number {
		const v = player.visited[id]?.length ?? 0;
		const total = player.script?.id === id ? player.beatCount : Math.max(v, 1);
		return Math.min(1, v / Math.max(total, 1));
	}
</script>

<nav class="rail" class:open aria-label="Sections">
	<ol>
		{#each SECTIONS as s (s.id)}
			{@const active = current === s.path}
			<li class:sq={!!s.sideQuestOf} class:meta={!s.cinematic}>
				<a
					href="{base}{s.path === '/' ? '/' : s.path + '/'}"
					aria-current={active ? 'page' : undefined}
					onclick={onClose}
				>
					<span class="num">{s.number}</span>
					<span class="t">
						{#if s.sideQuestOf}<span class="tag">Side-quest</span>{/if}
						{s.title}
						<span class="bar" aria-hidden="true"><span style="width:{progressOf(s.id) * 100}%"></span></span>
					</span>
				</a>
			</li>
		{/each}
	</ol>
</nav>
{#if open}
	<button class="scrim" type="button" aria-label="Close sections" onclick={onClose}></button>
{/if}

<style>
	.rail {
		position: sticky;
		top: calc(var(--topbar-h) + var(--safe-top));
		align-self: start;
		height: calc(100dvh - var(--topbar-h) - var(--safe-top) - var(--playerbar-h) - var(--safe-bottom));
		overflow-y: auto;
		padding: 1rem 0.5rem 1rem var(--gutter);
	}
	ol {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: 2px;
	}
	a {
		display: flex;
		gap: 0.6rem;
		padding: 0.45rem 0.55rem;
		border-radius: var(--radius-sm);
		color: var(--text-muted);
		text-decoration: none;
		font-size: var(--fs-sm);
		line-height: 1.35;
	}
	a:hover {
		background: var(--surface-2);
		color: var(--text);
	}
	a[aria-current='page'] {
		background: var(--surface);
		color: var(--text);
		box-shadow: var(--shadow-sm);
		font-weight: 600;
	}
	.num {
		flex: none;
		width: 1.6rem;
		color: var(--text-faint);
		font-variant-numeric: tabular-nums;
		font-family: var(--font-mono);
		font-size: var(--fs-xs);
		padding-top: 0.15rem;
	}
	.t {
		display: grid;
		gap: 0.2rem;
		flex: 1;
	}
	.sq a {
		margin-left: 1.1rem;
		border-left: 2px dashed var(--border-strong);
		border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
	}
	.meta {
		margin-top: 0.75rem;
		padding-top: 0.5rem;
		border-top: 1px solid var(--border);
	}
	.tag {
		font-size: 0.68rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--text-faint);
		font-weight: 600;
	}
	.bar {
		display: block;
		height: 3px;
		border-radius: 2px;
		background: var(--surface-3);
		overflow: hidden;
	}
	.bar span {
		display: block;
		height: 100%;
		background: var(--c-blue);
		transition: width var(--dur) var(--ease);
	}
	.scrim {
		display: none;
	}
	@media (max-width: 1023px) {
		.rail {
			position: fixed;
			z-index: 50;
			left: 0;
			right: 0;
			bottom: 0;
			top: auto;
			height: auto;
			max-height: 75dvh;
			padding: 1rem var(--gutter) calc(1rem + var(--safe-bottom));
			border-top: 1px solid var(--border);
			border-radius: var(--radius-lg) var(--radius-lg) 0 0;
			background: var(--bg);
			box-shadow: var(--shadow);
			transform: translateY(105%);
			transition: transform var(--dur) var(--ease);
		}
		.rail.open {
			transform: none;
		}
		.scrim {
			display: block;
			position: fixed;
			inset: 0;
			z-index: 45;
			border: 0;
			background: var(--scrim);
		}
	}
</style>
