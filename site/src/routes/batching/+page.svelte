<script lang="ts">
	import SectionView from '$lib/components/SectionView.svelte';
	import { batching } from '$lib/content/batching';
	import BatchScene from '$lib/scenes/BatchScene.svelte';
</script>

<svelte:head><title>Batching · LLM Internals Visualized</title></svelte:head>

<SectionView script={batching}>
	{#snippet stage()}<BatchScene />{/snippet}
</SectionView>
