<script lang="ts">
	import Icon from './Icon.svelte';

	let { open, onClose }: { open: boolean; onClose: () => void } = $props();
	let dlg = $state<HTMLElement>();
	$effect(() => {
		if (open) dlg?.focus();
	});
	const rows: [string[], string][] = [
		[['Space'], 'Play / pause — or take the side-quest while its prompt is shown'],
		[['←', '→'], 'Previous / next beat'],
		[['Shift', '←/→'], 'Previous / next section'],
		[['[', ']'], 'Slower / faster'],
		[['Esc'], 'Close popovers and panels, or leave a side-quest'],
		[['?'], 'Show this help']
	];
</script>

{#if open}
	<button class="scrim" type="button" aria-label="Close" onclick={onClose}></button>
	<div
		class="dlg"
		role="dialog"
		aria-modal="true"
		aria-label="Keyboard shortcuts"
		tabindex="-1"
		bind:this={dlg}
		onkeydown={(e) => e.key === 'Escape' && onClose()}
	>
		<div class="head">
			<h2>Keyboard shortcuts</h2>
			<button class="icon-btn" type="button" aria-label="Close" onclick={onClose}>
				<Icon name="close" />
			</button>
		</div>
		<dl>
			{#each rows as [keys, what] (what)}
				<dt>
					{#each keys as k (k)}<kbd>{k}</kbd>
					{/each}
				</dt>
				<dd>{what}</dd>
			{/each}
		</dl>
		<p class="hint">Shortcuts are disabled while typing in a text field.</p>
	</div>
{/if}

<style>
	.scrim {
		position: fixed;
		inset: 0;
		z-index: 57;
		border: 0;
		background: var(--scrim);
	}
	.dlg {
		position: fixed;
		z-index: 58;
		left: 50%;
		top: 50%;
		transform: translate(-50%, -50%);
		width: min(460px, calc(100vw - 2 * var(--gutter)));
		padding: 1rem 1.1rem;
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		background: var(--surface);
		box-shadow: var(--shadow);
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
	dl {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 0.5rem 1rem;
		margin: 0.75rem 0;
	}
	dt {
		white-space: nowrap;
	}
	dd {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--fs-sm);
	}
	.hint {
		margin: 0;
		font-size: var(--fs-xs);
		color: var(--text-faint);
	}
</style>
