<!-- Section title card: marks the start of a new part and briefly closes the previous one. -->
<script lang="ts">
	interface Props {
		kicker: string;
		title: string;
		text: string;
		recap?: string;
	}
	let { kicker, title, text, recap }: Props = $props();
</script>

<div class="card">
	<span class="kicker">{kicker}</span>
	<h1>{title}</h1>
	<p class="lead">{text}</p>
	{#if recap}
		<p class="recap"><span>Previously</span>{recap}</p>
	{/if}
</div>

<style>
	.card {
		display: grid;
		justify-items: center;
		align-content: center;
		gap: 0.6rem;
		min-height: calc(var(--stage-min-h) - 4rem);
		text-align: center;
		animation: in 700ms var(--ease) both;
	}
	.kicker {
		font-size: var(--fs-sm);
		font-weight: 700;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--c-blue);
	}
	h1 {
		margin: 0;
		font-size: clamp(2rem, 5vw, 3rem);
	}
	.lead {
		max-width: 38ch;
		margin: 0;
		font-size: var(--fs-xl);
		color: var(--text-muted);
		animation: in 700ms var(--ease) 350ms both;
	}
	.recap {
		max-width: 48ch;
		margin: 1.2rem 0 0;
		padding: 0.7rem 1rem;
		border-radius: var(--radius);
		background: var(--surface-2);
		color: var(--text-muted);
		font-size: var(--fs-md);
		animation: in 700ms var(--ease) 800ms both;
	}
	.recap span {
		display: block;
		margin-bottom: 0.2rem;
		font-size: 0.72rem;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--text-faint);
	}
	@keyframes in {
		from {
			opacity: 0;
			transform: translateY(10px);
		}
	}
</style>
