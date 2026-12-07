<!--
  Accessible popover: opens on hover, focus or tap; closes on Escape, blur or outside click.
  Hover means a real mouse and focus means keyboard focus: a tap would otherwise open the panel through its
  emulated hover and its focus, and then close it again with its click, so it took two taps.
  The panel is moved to <body> while open and positioned with fixed coordinates, so no ancestor can clip or
  offset it (scroll boxes, the notes' gradient mask, transforms during animations).
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { onDestroy } from 'svelte';

	interface Props {
		label: string;
		trigger: Snippet;
		children: Snippet;
		class?: string;
		width?: number;
	}
	let { label, trigger, children, class: cls = '', width = 300 }: Props = $props();

	let open = $state(false);
	let btn = $state<HTMLButtonElement>();
	let pos = $state({ x: 0, y: 0, above: false });
	let closeTimer: ReturnType<typeof setTimeout> | null = null;
	const id = `pop-${Math.random().toString(36).slice(2, 9)}`;

	function place() {
		if (!btn) return;
		const r = btn.getBoundingClientRect();
		const vw = window.innerWidth;
		const x = Math.min(Math.max(8, r.left + r.width / 2 - width / 2), vw - width - 8);
		// the fixed player bar counts as the bottom edge of the usable area
		const floor = document.querySelector('.playerbar')?.getBoundingClientRect().top ?? window.innerHeight;
		const above = r.bottom + 200 > floor && r.top > 220;
		pos = { x, y: above ? r.top - 8 : r.bottom + 8, above };
	}
	function show() {
		if (closeTimer) clearTimeout(closeTimer);
		place();
		open = true;
	}
	function hideSoon() {
		if (closeTimer) clearTimeout(closeTimer);
		closeTimer = setTimeout(() => (open = false), 120);
	}
	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape' && open) {
			open = false;
			btn?.focus();
			e.stopPropagation();
		}
	}
	function onDocClick(e: MouseEvent) {
		if (open && btn && !btn.contains(e.target as Node) && !(e.target as HTMLElement).closest?.(`#${id}`)) {
			open = false;
		}
	}
	$effect(() => {
		if (!open) return;
		document.addEventListener('click', onDocClick, true);
		window.addEventListener('scroll', place, true);
		return () => {
			document.removeEventListener('click', onDocClick, true);
			window.removeEventListener('scroll', place, true);
		};
	});
	onDestroy(() => closeTimer && clearTimeout(closeTimer));

	/** Render the node as a direct child of <body> (escapes masks, overflow and transformed ancestors). */
	function portal(node: HTMLElement) {
		document.body.appendChild(node);
		return { destroy: () => node.remove() };
	}
</script>

<button
	bind:this={btn}
	type="button"
	class="pop-trigger {cls}"
	aria-label={label}
	aria-expanded={open}
	aria-controls={id}
	onpointerenter={(e) => e.pointerType === 'mouse' && show()}
	onpointerleave={(e) => e.pointerType === 'mouse' && hideSoon()}
	onfocus={() => btn?.matches(':focus-visible') && show()}
	onblur={hideSoon}
	onclick={(e) => {
		e.stopPropagation();
		if (open) open = false;
		else show();
	}}
	onkeydown={onKey}>{@render trigger()}</button
>{#if open}
	<div
		{id}
		role="tooltip"
		use:portal
		class="pop-panel"
		class:above={pos.above}
		style="left:{pos.x}px; top:{pos.y}px; width:{width}px"
		onmouseenter={show}
		onmouseleave={hideSoon}
	>
		{@render children()}
	</div>
{/if}

<style>
	.pop-trigger {
		all: unset;
		cursor: help;
		display: inline;
	}
	.pop-trigger:focus-visible {
		outline: 2px solid var(--focus-ring);
		outline-offset: 2px;
		border-radius: 3px;
	}
	.pop-panel {
		position: fixed;
		z-index: 60;
		max-width: calc(100vw - 16px);
		padding: 0.7rem 0.85rem;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
		box-shadow: var(--shadow);
		color: var(--text);
		font-size: var(--fs-sm);
		line-height: 1.5;
		text-align: left;
		animation: pop-in var(--dur-fast) var(--ease);
	}
	.pop-panel.above {
		transform: translateY(-100%);
	}
	@keyframes pop-in {
		from {
			opacity: 0;
		}
	}
</style>
