<script lang="ts">
	import SectionView from '$lib/components/SectionView.svelte';
	import { quantization } from '$lib/content/quantization';
	import QuantScene from '$lib/scenes/QuantScene.svelte';
</script>

<svelte:head><title>Quantization · LLM Internals Visualized</title></svelte:head>

<SectionView script={quantization}>
	{#snippet stage()}<QuantScene />{/snippet}
</SectionView>
