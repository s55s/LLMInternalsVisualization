<script lang="ts">
	import SectionView from '$lib/components/SectionView.svelte';
	import { speculative } from '$lib/content/speculative';
	import SpecScene from '$lib/scenes/SpecScene.svelte';
</script>

<svelte:head><title>Speculative decoding · LLM Internals Visualized</title></svelte:head>

<SectionView script={speculative}>
	{#snippet stage()}<SpecScene />{/snippet}
</SectionView>
