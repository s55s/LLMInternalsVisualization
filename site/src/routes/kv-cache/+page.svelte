<script lang="ts">
	import SectionView from '$lib/components/SectionView.svelte';
	import { kvCache } from '$lib/content/kv-cache';
	import KvScene from '$lib/scenes/KvScene.svelte';
</script>

<svelte:head><title>KV-cache · LLM Internals Visualized</title></svelte:head>

<SectionView script={kvCache}>
	{#snippet stage()}<KvScene />{/snippet}
</SectionView>
