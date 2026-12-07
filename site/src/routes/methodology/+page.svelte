<script lang="ts">
	import SectionView from '$lib/components/SectionView.svelte';
	import { methodology } from '$lib/content/methodology';
	import MethodologyScene from '$lib/scenes/MethodologyScene.svelte';
</script>

<svelte:head><title>About the data · LLM Internals Visualized</title></svelte:head>

<SectionView script={methodology} document>
	{#snippet stage()}<MethodologyScene />{/snippet}
</SectionView>
