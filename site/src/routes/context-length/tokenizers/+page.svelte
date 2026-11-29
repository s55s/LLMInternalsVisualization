<script lang="ts">
	import SectionView from '$lib/components/SectionView.svelte';
	import { tokenizers } from '$lib/content/tokenizers';
	import TokenizersScene from '$lib/scenes/TokenizersScene.svelte';
</script>

<svelte:head><title>Side-quest: tokenization methods · LLM Internals Visualized</title></svelte:head>

<SectionView script={tokenizers}>
	{#snippet stage()}<TokenizersScene />{/snippet}
</SectionView>
