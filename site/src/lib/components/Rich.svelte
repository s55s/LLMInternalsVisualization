<!-- Renders the inline-markdown subset used in notes and section text. Math HTML is prerendered at build time.
     Bold and italic text is parsed again, so it can hold a glossary term (e.g. **[[ragged|Ragged]]**).
     Kept on few lines on purpose: whitespace inside inline elements would render as visible spaces. -->
<script lang="ts">
	import { parseInline } from '$lib/content/markdown';
	import math from 'virtual:math';
	import Rich from './Rich.svelte';
	import Term from './Term.svelte';

	let { text }: { text: string } = $props();
	const nodes = $derived(parseInline(text));
</script>

<!-- KaTeX HTML is generated at build time from this repository's own content (virtual:math), never from user input. -->
<!-- eslint-disable svelte/no-at-html-tags -->
<!-- prettier-ignore -->
{#each nodes as n, i (i)}{#if n.t === 'text'}{n.v}{:else if n.t === 'b'}<strong><Rich text={n.v} /></strong>{:else if n.t === 'i'}<em><Rich text={n.v} /></em>{:else if n.t === 'code'}<code>{n.v}</code>{:else if n.t === 'term'}<Term id={n.id} label={n.v} />{:else if n.t === 'math'}{#if math[n.v]}{@html math[n.v]}{:else}<code>{n.v}</code>{/if}{/if}{/each}
