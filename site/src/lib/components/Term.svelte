<!-- Glossary term with a dotted underline; the definition opens on hover, focus or tap (§8.8). -->
<script lang="ts">
	import { term } from '$lib/content/glossary';
	import Popover from './Popover.svelte';

	let { id, label }: { id: string; label?: string } = $props();
	const t = $derived(term(id));
</script>

<!-- prettier-ignore -->
{#if t}<Popover label={`Definition: ${t.term}`} width={280}>{#snippet trigger()}<span class="term">{label ?? t.term}</span>{/snippet}<strong class="def-title">{t.term}</strong><p class="def">{t.def}</p></Popover>{:else}<span>{label ?? id}</span>{/if}

<style>
	.term {
		text-decoration: underline dotted;
		text-decoration-color: var(--text-faint);
		text-underline-offset: 3px;
		text-decoration-thickness: 1.5px;
	}
	.term:hover {
		text-decoration-color: var(--c-blue);
	}
	.def-title {
		display: block;
		margin-bottom: 0.25rem;
	}
	.def {
		margin: 0;
		color: var(--text-muted);
	}
</style>
