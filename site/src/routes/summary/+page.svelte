<script lang="ts">
	import SectionView from '$lib/components/SectionView.svelte';
	import { summary } from '$lib/content/summary';
	import SummaryScene from '$lib/scenes/SummaryScene.svelte';
</script>

<svelte:head><title>The trade-off map · LLM Internals Visualized</title></svelte:head>

<SectionView script={summary}>
	{#snippet stage()}<SummaryScene />{/snippet}
</SectionView>
