<script lang="ts">
	import SectionView from '$lib/components/SectionView.svelte';
	import { rtnVsCalibrated } from '$lib/content/rtn-vs-calibrated';
	import RtnScene from '$lib/scenes/RtnScene.svelte';
</script>

<svelte:head><title>Side-quest: RTN vs. calibrated · LLM Internals Visualized</title></svelte:head>

<SectionView script={rtnVsCalibrated}>
	{#snippet stage()}<RtnScene />{/snippet}
</SectionView>
