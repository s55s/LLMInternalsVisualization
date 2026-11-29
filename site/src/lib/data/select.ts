/** Typed selectors over the generated data files. */
import { med, pickBackend } from './helpers';
import type { ContextLengthFile, ContextPoint } from './types';

export function backendsOf(file: { backends: Record<string, unknown> }): string[] {
	return Object.keys(file.backends ?? {});
}

export function chooseBackend(
	file: { backends: Record<string, unknown> },
	want: 'gpu' | 'cpu'
): string | null {
	return pickBackend(backendsOf(file), want);
}

export function contextSeries(
	file: ContextLengthFile,
	backend: string | null,
	model: string,
	variant: string
): ContextPoint[] {
	if (!backend) return [];
	const s = file.backends[backend]?.series.find((x) => x.model === model && x.variant === variant);
	return s?.points ?? [];
}

/** Point with n_ctx closest to target (on a log scale). */
export function nearestPoint(points: ContextPoint[], target: number): ContextPoint | null {
	let best: ContextPoint | null = null;
	let bd = Infinity;
	for (const p of points) {
		const d = Math.abs(Math.log2(p.n_ctx) - Math.log2(target));
		if (d < bd) {
			bd = d;
			best = p;
		}
	}
	return best;
}

/** Timeline numbers for the intro: TTFT (prefill) and per-token decode time at a context size. */
export function timelineAt(file: ContextLengthFile, backend: string | null, target = 1024) {
	const p = nearestPoint(contextSeries(file, backend, 'qwen3-1.7b', 'f16'), target);
	if (!p) return null;
	return {
		n: p.n_ctx,
		prefillMs: med(p.prefill_ms),
		decodeMs: med(p.decode_ms),
		weights: p.weights_bytes,
		kv: p.kv_bytes,
		compute: p.compute_bytes
	};
}
