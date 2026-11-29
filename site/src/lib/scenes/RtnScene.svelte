<script lang="ts">
	import Provenance from '$lib/components/Provenance.svelte';
	import { backendLabel, fmtBytes, fmtNum, med } from '$lib/data/helpers';
	import quantData from '$lib/data/quantization.json';
	import type { QuantizationFile } from '$lib/data/types';
	import { player } from '$lib/player/player.svelte';
	import { fade } from 'svelte/transition';

	const Q = quantData as unknown as QuantizationFile;
	const IV = Q.interval;
	const isDemo = !!IV?.blocks.calibration;
	const blk = IV?.blocks.calibration ?? IV?.blocks.typical;
	const p = $derived(player.params);
	const view = $derived(String(p.view));
	const show = $derived(String(p.show));
	const weighted = $derived(Boolean(p.weighted));

	const vals = blk?.values ?? [];
	const rtn = blk?.stored?.['q4_0'] ?? blk?.int4.dequant ?? [];
	const cal = blk?.stored?.['q4_0-imat'] ?? null;
	const imp = blk?.importance ?? null;
	const impMax = imp ? Math.max(...imp) : 1;
	const eR = vals.map((v, i) => (rtn[i] ?? v) - v);
	const eC = cal ? vals.map((v, i) => cal[i] - v) : null;
	const eMax = Math.max(1e-9, ...eR.map(Math.abs), ...(eC ?? []).map(Math.abs));
	const W = blk?.weighted_error;
	const te = IV?.tensor_error ?? {};
	const tg =
		te['q4_0']?.importance_weighted_mse && te['q4_0-imat']?.importance_weighted_mse
			? 1 - te['q4_0-imat'].importance_weighted_mse / te['q4_0'].importance_weighted_mse
			: null;
	const tensorGain = tg == null ? '–' : `${(tg * 100).toFixed(0)}%`;

	const H = 70;
	const y = (e: number) => H / 2 - (e / eMax) * (H / 2 - 4);
	const qual = (v: string) => Q.quality?.variants.find((x) => x.variant === v);
	const gpu = Object.keys(Q.backends).find((b) => b !== 'cpu') ?? Object.keys(Q.backends)[0];
	const vOf = (v: string) => (gpu ? Q.backends[gpu].variants.find((x) => x.variant === v) : undefined);
</script>

{#snippet errRow(errs: number[], label: string, anchor: string, cls: string)}
	<div class="erow" data-anchor={anchor}>
		<span class="el">{label}</span>
		<svg
			viewBox="0 0 {32 * 14} {H}"
			width="100%"
			preserveAspectRatio="none"
			role="img"
			aria-label="{label}: rounding error per weight"
		>
			<line x1="0" x2={32 * 14} y1={H / 2} y2={H / 2} class="zero" />
			{#each errs as e, i (i)}
				{@const w = weighted && imp ? 3 + 8 * (imp[i] / impMax) : 6}
				<rect
					class={cls}
					x={i * 14 + 7 - w / 2}
					width={w}
					y={Math.min(y(e), H / 2)}
					height={Math.max(1, Math.abs(y(e) - H / 2))}
					rx="1.5"
				/>
			{/each}
		</svg>
	</div>
{/snippet}

<div class="rtn">
	{#if !blk}
		<p class="fine">No quantization data available.</p>
	{:else if view === 'errors'}
		<div class="pane" in:fade>
			<p class="cap">
				One block of 32 real weights ({IV?.tensor}, row {blk.row}, block {blk.block}), quantized to INT4 (Q4_0
				format)
			</p>
			{#if isDemo}<p class="fine">
					This block was chosen because calibration changed it the most. Across the whole tensor the
					importance-weighted error drops by {tensorGain}.
				</p>{/if}
			{#if weighted && imp}
				<div class="erow" data-anchor="importance">
					<span class="el">Importance</span>
					<div class="heat">
						{#each imp as v, i (i)}<span
								style="--a:{Math.pow(v / impMax, 0.6)}"
								title="channel {blk.block * 32 + i}: {v.toExponential(2)}"
							></span>{/each}
					</div>
				</div>
			{/if}
			{@render errRow(eR, 'RTN error', 'err-rtn', 'r')}
			{#if show === 'both' && eC}
				{@render errRow(eC, 'Calibrated error', 'err-cal', 'c')}
			{/if}
			{#if show === 'both' && W}
				<div class="totals" data-anchor="totals">
					<div>
						<span>Plain squared error</span><strong>RTN {W.rtn_raw?.toExponential(2)}</strong><strong>
							calibrated {W.calibrated_raw?.toExponential(2)}
						</strong>
					</div>
					<div>
						<span>Importance-weighted error</span><strong class="win">
							RTN {W.rtn?.toExponential(2)}
						</strong><strong class="win">calibrated {W.calibrated?.toExponential(2)}</strong>
					</div>
				</div>
			{/if}
			<p class="fine">
				{weighted ? 'Bar width = importance of the input channel. ' : ''}Bars above the line: rounded up;
				below: rounded down.
				<Provenance
					kind="computed"
					method="Dequantized values read back from the real Q4_0 and Q4_0+imatrix GGUF files, compared with the FP16 weights; importance from the imatrix file (mean squared activation per input channel)."
				/>
			</p>
		</div>
	{:else}
		<div class="pane" in:fade data-anchor="result">
			<table class="qt">
				<thead>
					<tr>
						<th></th><th>File size</th><th>Decode ({gpu ? backendLabel(gpu) : ''})</th><th>
							Perplexity ↓
						</th><th>KL divergence ↓</th><th>Tensor error (importance-weighted) ↓</th>
					</tr>
				</thead>
				<tbody>
					{#each [['q4_0', 'INT4 RTN'], ['q4_0-imat', 'INT4 calibrated']] as [v, l] (v)}
						<tr>
							<th>{l}</th>
							<td>{fmtBytes(vOf(v)?.file_bytes)}</td>
							<td>{fmtNum(med(vOf(v)?.decode[0]?.tps), 0)} tok/s</td>
							<td>{qual(v)?.ppl?.toFixed(3) ?? '–'}</td>
							<td>{qual(v)?.kld?.toFixed(4) ?? '–'}</td>
							<td>{te[v]?.importance_weighted_mse?.toExponential(2) ?? '–'}</td>
						</tr>
					{/each}
				</tbody>
			</table>
			<p class="fine">
				<Provenance
					kind="measured"
					method="File size, llama-bench decode speed and llama-perplexity results for both files."
					runs={Q.runs}
				/>
				<Provenance
					kind="computed"
					method="Mean importance-weighted squared error over the whole tensor {IV?.tensor}."
				/>
				{#if !qual('q4_0-imat')}Quality numbers for the calibrated file appear after the full experiment run.{/if}
			</p>
		</div>
	{/if}
</div>

<style>
	.pane {
		display: grid;
		gap: 0.8rem;
		min-width: 0;
	}
	.cap {
		margin: 0;
		font-size: var(--fs-sm);
		font-weight: 600;
	}
	.fine {
		margin: 0;
		font-size: var(--fs-xs);
		color: var(--text-faint);
	}
	.erow {
		display: grid;
		grid-template-columns: 8rem 1fr;
		gap: 0.75rem;
		align-items: center;
	}
	.el {
		font-size: var(--fs-sm);
		font-weight: 600;
	}
	svg {
		height: 70px;
		max-width: 640px;
	}
	.zero {
		stroke: var(--border-strong);
	}
	rect.r {
		fill: var(--c-vermillion);
	}
	rect.c {
		fill: var(--c-blue);
	}
	.heat {
		display: grid;
		grid-template-columns: repeat(32, 1fr);
		gap: 1px;
		height: 22px;
		max-width: 640px;
	}
	.heat span {
		border-radius: 2px;
		background: color-mix(in srgb, var(--c-orange) calc(var(--a) * 100%), var(--surface-2));
	}
	.totals {
		display: grid;
		gap: 0.3rem;
		font-size: var(--fs-sm);
	}
	.totals div {
		display: grid;
		grid-template-columns: 14rem 1fr 1fr;
		gap: 0.5rem;
	}
	.totals strong {
		font-family: var(--font-mono);
		font-weight: 500;
	}
	.totals .win {
		font-weight: 700;
	}
	.qt {
		border-collapse: collapse;
		font-size: var(--fs-sm);
		width: 100%;
	}
	.qt th,
	.qt td {
		padding: 0.45rem 0.5rem;
		border-bottom: 1px solid var(--border);
		text-align: right;
	}
	.qt th:first-child {
		text-align: left;
	}
	.qt thead th {
		font-size: var(--fs-xs);
		color: var(--text-faint);
	}
	@media (max-width: 600px) {
		.erow,
		.totals div {
			grid-template-columns: 1fr;
		}
		.qt {
			font-size: var(--fs-xs);
		}
	}
</style>
