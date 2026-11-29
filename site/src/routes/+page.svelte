<script lang="ts">
	import SectionView from '$lib/components/SectionView.svelte';
	import { intro } from '$lib/content/intro';
	import IntroScene from '$lib/scenes/IntroScene.svelte';
</script>

<svelte:head>
	<title>LLM Internals Visualized: a measured guide to inference</title>
</svelte:head>

<SectionView script={intro}>
	{#snippet stage()}<IntroScene />{/snippet}
</SectionView>
