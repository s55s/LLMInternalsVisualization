<script lang="ts">
	import SectionView from '$lib/components/SectionView.svelte';
	import { contextLength } from '$lib/content/context-length';
	import ContextScene from '$lib/scenes/ContextScene.svelte';
</script>

<svelte:head><title>Context length · LLM Internals Visualized</title></svelte:head>

<SectionView script={contextLength}>
	{#snippet stage()}<ContextScene />{/snippet}
</SectionView>
