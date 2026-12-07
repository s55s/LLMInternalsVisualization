<script lang="ts">
	import { base } from '$app/paths';
	import { player } from '$lib/player/player.svelte';
	import { settings } from '$lib/stores/settings.svelte';
	import Icon from './Icon.svelte';

	let { onMenu, onSettings }: { onMenu: () => void; onSettings: () => void } = $props();

	function cycleTheme() {
		const dark =
			settings.theme === 'dark' ||
			(settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
		settings.theme = dark ? 'light' : 'dark';
		settings.apply();
		settings.save();
	}
</script>

<header class="topbar">
	<button class="icon-btn menu" type="button" aria-label="Sections" onclick={onMenu}>
		<Icon name="menu" />
	</button>
	<a class="brand" href="{base}/">
		<svg width="22" height="22" viewBox="0 0 32 32" aria-hidden="true">
			<rect width="32" height="32" rx="7" fill="var(--c-blue)" /><g fill="var(--bg)">
				<rect x="6" y="9" width="6" height="14" rx="2" /><rect
					x="13"
					y="13"
					width="6"
					height="10"
					rx="2"
					opacity=".8"
				/><rect x="20" y="6" width="6" height="17" rx="2" opacity=".6" />
			</g>
		</svg>
		<span class="name">LLM Internals <span class="thin">Visualized</span></span>
	</a>
	<div class="spacer"></div>
	<div class="seg mode" role="group" aria-label="Mode">
		<button type="button" aria-pressed={player.mode === 'explore'} onclick={() => player.setMode('explore')}>
			<Icon name="compass" size={16} /> <span class="lbl">Explore</span>
		</button>
		<button
			type="button"
			aria-pressed={player.mode === 'cinematic'}
			onclick={() => player.setMode('cinematic')}
		>
			<Icon name="film" size={16} /> <span class="lbl">Cinematic</span>
		</button>
	</div>
	<button class="icon-btn" type="button" aria-label="Toggle light/dark theme" onclick={cycleTheme}>
		<span class="sun"><Icon name="sun" /></span><span class="moon"><Icon name="moon" /></span>
	</button>
	<button class="icon-btn" type="button" aria-label="Settings" onclick={onSettings}>
		<Icon name="settings" />
	</button>
</header>

<style>
	.topbar {
		position: sticky;
		top: 0;
		z-index: 30;
		display: flex;
		align-items: center;
		gap: 0.4rem;
		height: calc(var(--topbar-h) + var(--safe-top));
		padding: var(--safe-top) var(--gutter) 0;
		border-bottom: 1px solid var(--border);
		background: color-mix(in srgb, var(--bg) 88%, transparent);
		backdrop-filter: blur(10px);
	}
	.brand {
		display: inline-flex;
		align-items: center;
		gap: 0.55rem;
		color: var(--text);
		text-decoration: none;
		font-weight: 650;
		letter-spacing: -0.01em;
	}
	.thin {
		font-weight: 450;
		color: var(--text-muted);
	}
	.spacer {
		flex: 1;
	}
	/* the two mode buttons always stay side by side (the shared .seg style may wrap); the name wraps instead */
	.mode {
		flex: none;
		flex-wrap: nowrap;
	}
	.mode button {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
	}
	.sun,
	.moon {
		display: grid;
		place-items: center;
		line-height: 0;
	}
	.moon {
		display: none;
	}
	:global(:root[data-theme='dark']) .sun {
		display: none;
	}
	:global(:root[data-theme='dark']) .moon {
		display: grid;
	}
	@media (prefers-color-scheme: dark) {
		:global(:root:not([data-theme='light'])) .sun {
			display: none;
		}
		:global(:root:not([data-theme='light'])) .moon {
			display: grid;
		}
	}
	@media (max-width: 420px) {
		.name {
			display: none;
		}
	}
	@media (max-width: 560px) {
		.name .thin,
		.lbl {
			display: none;
		}
		.name {
			font-size: var(--fs-sm);
		}
	}
</style>
