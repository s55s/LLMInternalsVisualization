<script lang="ts">
	import Provenance from '$lib/components/Provenance.svelte';
	import { fmtNum } from '$lib/data/helpers';
	import tokData from '$lib/data/tokenizers.json';
	import type { TokenizersFile } from '$lib/data/types';
	import { player } from '$lib/player/player.svelte';
	import TokenChips from '$lib/viz/TokenChips.svelte';
	import { fade } from 'svelte/transition';

	const T = tokData as unknown as TokenizersFile;
	const order = ['qwen3-bpe', 'gpt2-bpe', 'bert-wp', 't5-unigram', 'byt5-bytes'].filter(
		(k) => T.tokenizers[k]
	);
	const shortName: Record<string, string> = {
		'qwen3-bpe': 'Qwen3',
		'gpt2-bpe': 'GPT-2',
		'bert-wp': 'BERT',
		't5-unigram': 'T5',
		'byt5-bytes': 'ByT5'
	};
	const p = $derived(player.params);
	const view = $derived(String(p.view));
	const focus = $derived(String(p.focus));
	const textKey = $derived(String(p.text ?? 'sample'));
	const texts = Object.keys(T.texts);

	function pieces(k: string, tk: string) {
		const e = T.tokenizers[k].texts[tk];
		return (e?.pieces ?? []).map((s) => ({ text: s.replace(/^Ġ/, ' ').replace(/Ċ/g, '\n') }));
	}
	const maxCount = Math.max(...order.flatMap((k) => texts.map((t) => T.tokenizers[k].texts[t]?.count ?? 0)));
</script>

<div class="tk">
	{#if view === 'rows'}
		<div class="pane" in:fade>
			<div class="seg" role="group" aria-label="Text">
				{#each texts as t (t)}<button
						type="button"
						aria-pressed={textKey === t}
						onclick={() => player.userInteracted({ text: t })}
					>
						{t}
					</button>{/each}
			</div>
			<p class="sentence">“{T.texts[textKey]}”</p>
			<div class="rows" data-anchor="rows">
				{#each order.filter((k) => focus === 'all' || focus === k) as k (k)}
					{@const tz = T.tokenizers[k]}
					<div class="row" class:solo={focus !== 'all'} data-anchor="row-{k}" in:fade>
						<div class="meta">
							<strong>{shortName[k]}</strong>
							<span>{tz.method}</span>
							<span>
								<span class="n">{tz.texts[textKey]?.count ?? 0} tokens</span> · vocab {fmtNum(tz.vocab_size)}
							</span>
						</div>
						{#key textKey}<TokenChips
								tokens={pieces(k, textKey)}
								showIds={false}
								size={focus === 'all' ? 'inline' : 'md'}
								stagger={focus === 'all' ? 6 : 40}
							/>{/key}
					</div>
				{/each}
			</div>
			<p class="fine">
				<Provenance
					kind="computed"
					compact
					method="Each text tokenized with the tokenizer files of the named model (pinned revisions); pieces shown as the tokenizer reports them."
				/>
			</p>
		</div>
	{:else if view === 'counts'}
		<div class="pane" in:fade data-anchor="counts">
			<div class="head">
				<strong>Tokens needed per text</strong><Provenance
					kind="computed"
					method="Token counts from the real tokenizers (no special tokens)."
				/>
			</div>
			<div class="ct" style:--cols={order.length}>
				<span></span>
				{#each order as k (k)}<span class="ch">{shortName[k]}</span>{/each}
				{#each texts as t (t)}
					<span class="gl">{t}</span>
					{#each order as k (k)}
						{@const c = T.tokenizers[k].texts[t]?.count ?? 0}
						<span class="cell">
							<span class="bv">{c}</span>
							<span class="bar" style="width:{(c / maxCount) * 100}%" class:bytes={k === 'byt5-bytes'}></span>
						</span>
					{/each}
				{/each}
			</div>
		</div>
	{:else}
		<div class="pane" in:fade>
			<table class="pc">
				<thead><tr><th>Method</th><th>Used by</th><th>Advantages</th><th>Drawbacks</th></tr></thead>
				<tbody>
					<tr>
						<th>Byte-level BPE</th><td>GPT-2/4, Llama 3, Qwen</td><td>
							No unknown tokens; efficient on common text
						</td><td>Merges mirror the training data; uneven efficiency across languages</td>
					</tr>
					<tr>
						<th>WordPiece</th><td>BERT</td><td>Simple; good for its training language</td><td>
							Unknown tokens possible; weaker on new scripts
						</td>
					</tr>
					<tr>
						<th>Unigram (SentencePiece)</th><td>T5, many multilingual models</td><td>
							Probabilistic; spaces are just symbols; multilingual
						</td><td>More complex training</td>
					</tr>
					<tr>
						<th>Byte / character level</th><td>ByT5</td><td>Universal; nothing to learn</td><td>
							Several times longer sequences → more compute and memory
						</td>
					</tr>
				</tbody>
			</table>
		</div>
	{/if}
</div>

<style>
	.pane {
		display: grid;
		gap: 0.8rem;
	}
	.seg button {
		text-transform: capitalize;
	}
	.sentence {
		margin: 0;
		font-style: italic;
		color: var(--text-muted);
	}
	.rows {
		display: grid;
		gap: 0.6rem;
	}
	.row {
		display: grid;
		grid-template-columns: 10.5rem 1fr;
		gap: 0.75rem;
		padding: 0.55rem 0.6rem;
		border-radius: var(--radius);
		background: var(--surface-2);
		transition: opacity var(--dur) var(--ease);
	}
	.row.solo {
		grid-template-columns: 1fr;
		padding: 1rem 1.1rem;
	}
	.row.solo .meta {
		font-size: var(--fs-lg);
	}
	.meta {
		display: grid;
		align-content: start;
		font-size: var(--fs-sm);
	}
	.meta span {
		color: var(--text-muted);
		font-size: var(--fs-xs);
	}
	.meta .n {
		color: var(--text);
		font-variant-numeric: tabular-nums;
	}
	.fine {
		margin: 0;
		font-size: var(--fs-xs);
		color: var(--text-faint);
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	/* texts × tokenizers: each cell has the count and a bar on one scale for the whole table */
	.ct {
		display: grid;
		grid-template-columns: 6rem repeat(var(--cols), minmax(0, 1fr));
		gap: 0.5rem 0.9rem;
		align-items: end;
	}
	.ch {
		font-size: var(--fs-xs);
		font-weight: 600;
		color: var(--text-muted);
	}
	.gl {
		font-size: var(--fs-sm);
		text-transform: capitalize;
		color: var(--text-muted);
	}
	.cell {
		display: grid;
		gap: 3px;
		font-size: var(--fs-sm);
	}
	.bar {
		height: 8px;
		border-radius: 3px;
		background: var(--c-blue);
		transition: width 600ms var(--ease);
	}
	.bar.bytes {
		background: repeating-linear-gradient(
			135deg,
			var(--c-orange) 0 4px,
			color-mix(in srgb, var(--c-orange) 45%, var(--surface)) 4px 7px
		);
	}
	.bv {
		font-variant-numeric: tabular-nums;
	}
	.pc {
		border-collapse: collapse;
		font-size: var(--fs-sm);
	}
	.pc th,
	.pc td {
		padding: 0.5rem 0.6rem;
		border-bottom: 1px solid var(--border);
		text-align: left;
		vertical-align: top;
	}
	.pc thead th {
		font-size: var(--fs-xs);
		color: var(--text-faint);
	}
	@media (max-width: 600px) {
		.row {
			grid-template-columns: 1fr;
		}
	}
</style>
