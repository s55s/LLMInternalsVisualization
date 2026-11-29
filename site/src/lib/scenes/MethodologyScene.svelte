<!-- About the data (§8.9): provenance kinds, hardware, versions, experiments, reproduction, licenses. -->
<script lang="ts">
	import Provenance from '$lib/components/Provenance.svelte';
	import { fmtBytes } from '$lib/data/helpers';
	import metaData from '$lib/data/meta.json';
	import type { Meta } from '$lib/data/types';

	const M = metaData as unknown as Meta;
	const hw = M.hardware;
	const sw = M.software;
	const experiments: [string, string, string][] = [
		[
			'Context length',
			'llama.cpp (llama-bench, memory readout)',
			'Prefill time for N prompt tokens, decode time per token at depth N, KV and recurrent-state buffer sizes; N from 256 to 32K (16K on CPU). KV-cache types F16/Q8_0/Q4_0 at long contexts. Qwen3.5-2B as the hybrid contrast.'
		],
		[
			'KV-cache',
			'Transformers (explicit greedy loop)',
			'Per-token latency with use_cache on and off for several prompt lengths; cache tensor sizes and peak memory. Without a cache every step re-runs the whole sequence.'
		],
		[
			'Quantization',
			'llama.cpp (llama-quantize, llama-bench, llama-perplexity)',
			'F16, Q8_0, Q4_0, Q4_0 with importance matrix, Q4_K_M: file size, buffers, prefill/decode speed; perplexity and KL divergence on WikiText-2 test against saved F16 logits. Interval data computed from the real weights, verified bit-for-bit against llama.cpp.'
		],
		[
			'Speculative decoding',
			'llama-server with a draft model; Transformers reference implementation',
			'Speedup and acceptance for k = 1…16, 0.6B → 1.7B and 0.6B → 4B, three prompt categories, greedy and sampling. Step-by-step traces from the reference implementation (greedy output checked identical to the target alone).'
		],
		[
			'Batching',
			'llama-batched-bench; llama-server + async client',
			'Step cost vs. batch size. Replay of a seeded 64-request trace (Poisson arrivals, load relative to measured capacity) under static, dynamic, ragged and continuous admission. Padding is emulated with real filler tokens and forced lengths.'
		],
		[
			'Model internals',
			'Transformers, CPU, FP32',
			'Tokens, embeddings, Q/K/V projections and attention weights of layer 14 for the sample sentence; top-10 next-token probabilities.'
		],
		[
			'Tokenizers',
			'Transformers tokenizers',
			'The sample texts tokenized by Qwen3, GPT-2, BERT, T5 and ByT5 tokenizers (pinned revisions).'
		]
	];
</script>

<article class="meth">
	<section>
		<h2>Three kinds of numbers</h2>
		<dl class="kinds">
			<dt><Provenance kind="measured" method="Directly observed in a recorded experiment run." /></dt>
			<dd>
				Observed in an experiment on the reference machine, including values read out of the real model
				(embeddings, attention weights, draft tokens). Charts: solid lines, filled markers, the interquartile
				range as a band.
			</dd>
			<dt><Provenance kind="computed" method="Exact calculation from known inputs." /></dt>
			<dd>
				Calculated exactly from known quantities: model configuration, a formula, the real weights. Not a
				measurement, but exact if the inputs are right. Charts: thin lines, diamond markers.
			</dd>
			<dt><Provenance kind="inferred" method="Estimate or extrapolation." /></dt>
			<dd>
				Estimated, extrapolated or composed from measurements; it can be wrong, and its method and assumptions
				are listed in the badge. Charts: dashed lines, hollow markers.
			</dd>
		</dl>
	</section>

	<section>
		<h2>Reference machine and software</h2>
		{#if M.smoke}<p class="warn">
				The data currently shown comes from quick smoke runs (1 repetition, tiny grids). Final measurements
				replace it after the full experiment run.
			</p>{/if}
		<table>
			<tbody>
				<tr><th>CPU</th><td>{hw?.cpu} ({hw?.cores} cores / {hw?.threads} threads)</td></tr>
				<tr><th>RAM</th><td>{hw?.ram_gib} GiB</td></tr>
				<tr>
					<th>GPU</th><td>
						{hw?.gpu ? `${hw.gpu.name}, ${hw.gpu.vram_mib} MiB, ${hw.gpu.backend} backend` : '–'}
					</td>
				</tr>
				<tr><th>OS</th><td>{hw?.os}</td></tr>
				<tr><th>llama.cpp</th><td>{sw?.llama_cpp} (prebuilt release binaries)</td></tr>
				<tr>
					<th>Python / PyTorch / Transformers</th><td>{sw?.python} / {sw?.torch} / {sw?.transformers}</td>
				</tr>
			</tbody>
		</table>
		<h3>Models (pinned revisions)</h3>
		<table>
			<thead><tr><th>Role</th><th>Model</th><th>Revision</th></tr></thead>
			<tbody>
				{#each Object.entries(M.models) as [id, m] (id)}
					<tr>
						<td>{m.role}</td><td>
							<a href="https://huggingface.co/{m.repo}" rel="noopener">{m.repo}</a>
						</td><td><code>{m.revision.slice(0, 10)}</code></td>
					</tr>
				{/each}
			</tbody>
		</table>
		{#if Object.keys(M.gguf).length}
			<h3>GGUF files (produced locally, SHA-256)</h3>
			<div class="scroll">
				<table>
					<tbody>
						{#each Object.entries(M.gguf) as [k, g] (k)}
							<tr><td>{k}</td><td>{fmtBytes(g.bytes)}</td><td><code>{g.sha256?.slice(0, 16)}…</code></td></tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>

	<section>
		<h2>Experiments</h2>
		<p>
			Every measurement follows the same protocol: pinned versions, warm-up runs that are discarded, 5
			measured repetitions (median and interquartile range reported), greedy decoding unless sampling is
			studied, fixed seeds, physical-core thread counts and full GPU offload. Failed configurations (out of
			memory, timeouts) are recorded and shown as such.
		</p>
		{#each experiments as [name, engine, what] (name)}
			<div class="exp">
				<h3>{name}</h3>
				<p class="eng">{engine}</p>
				<p>{what}</p>
			</div>
		{/each}
	</section>

	<section>
		<h2>Reproduce it yourself</h2>
		<pre><code
				>python scripts/bootstrap.py            # site + experiments setup (Windows, Linux, macOS)
cd experiments
uv run llmvis-exp prepare              # download, convert, quantize (~30 GB)
uv run llmvis-exp run all --backend all
uv run llmvis-exp export               # writes site/src/lib/data/*.json
cd ../site && npm run dev</code
			></pre>
	</section>

	<section>
		<h2>Licenses and attribution</h2>
		<ul>
			<li>Qwen3 and Qwen3.5 models: Apache-2.0 (Alibaba Qwen team).</li>
			<li>WikiText-2 (Salesforce/wikitext): CC BY-SA 4.0. Used for calibration and evaluation text.</li>
			<li>
				Tokenizers of GPT-2 (MIT), BERT (Apache-2.0), T5 and ByT5 (Apache-2.0), used for the tokenization
				comparison only.
			</li>
			<li>llama.cpp: MIT. This project's code: MIT.</li>
		</ul>
	</section>
</article>

<style>
	.meth {
		display: grid;
		gap: 1.5rem;
		max-width: 820px;
	}
	h2 {
		font-size: var(--fs-xl);
	}
	h3 {
		font-size: var(--fs-md);
		margin-top: 1rem;
	}
	.kinds {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 0.6rem 1rem;
		margin: 0;
	}
	dd {
		margin: 0;
		color: var(--text-muted);
	}
	table {
		border-collapse: collapse;
		font-size: var(--fs-sm);
		width: 100%;
	}
	th,
	td {
		padding: 0.35rem 0.5rem;
		border-bottom: 1px solid var(--border);
		text-align: left;
		vertical-align: top;
	}
	th {
		color: var(--text-muted);
		font-weight: 600;
		white-space: nowrap;
	}
	.scroll {
		overflow-x: auto;
	}
	.exp {
		padding: 0.6rem 0.8rem;
		border-left: 3px solid var(--border-strong);
		margin: 0.6rem 0;
	}
	.exp h3 {
		margin: 0;
	}
	.exp p {
		margin: 0.2rem 0 0;
		font-size: var(--fs-sm);
	}
	.eng {
		color: var(--text-faint);
		font-size: var(--fs-xs) !important;
	}
	pre {
		overflow-x: auto;
		padding: 0.8rem;
		border-radius: var(--radius);
		background: var(--surface-2);
		font-size: var(--fs-sm);
	}
	.warn {
		color: var(--c-vermillion);
		font-size: var(--fs-sm);
	}
</style>
