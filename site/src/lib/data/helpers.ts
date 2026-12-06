/** Helpers for the generated site data: stats, backend selection, formatting, computed formulas. */
import type { Architecture, RunRef, Stat } from './types';

export type OkStat = Extract<Stat, { m: number }>;

export function ok(s: Stat | null | undefined): s is OkStat {
	return !!s && 'm' in s;
}

export function med(s: Stat | null | undefined): number | null {
	return ok(s) ? s.m : null;
}

export function statusOf(s: Stat | null | undefined): string | null {
	if (!s) return 'missing';
	return 'status' in s ? s.status : null;
}

/** Choose the data key for a hardware view: 'gpu' → first non-CPU backend present. */
export function pickBackend(keys: string[], want: 'gpu' | 'cpu'): string | null {
	if (want === 'cpu') return keys.includes('cpu') ? 'cpu' : (keys[0] ?? null);
	return keys.find((k) => k !== 'cpu') ?? (keys.includes('cpu') ? 'cpu' : null);
}

export function backendLabel(key: string): string {
	const map: Record<string, string> = {
		cpu: 'CPU',
		vulkan: 'GPU (Vulkan)',
		metal: 'GPU (Metal)',
		rocm: 'GPU (ROCm)',
		cuda: 'GPU (CUDA)',
		gpu: 'GPU'
	};
	return map[key] ?? key;
}

export function runsFor(runs: RunRef[], backend?: string | null, part?: string): RunRef[] {
	return runs.filter(
		(r) =>
			(!backend || r.backend === backend || (r.backend === 'cpu' && backend === 'cpu')) &&
			(!part || r.part === part)
	);
}

// ------------------------------------------------------------------ formatting

export function fmtBytes(b: number | null | undefined, digits = 1): string {
	if (b == null || !Number.isFinite(b)) return '–';
	const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
	let v = b;
	let i = 0;
	while (Math.abs(v) >= 1024 && i < units.length - 1) {
		v /= 1024;
		i++;
	}
	return `${v.toFixed(v >= 100 || i === 0 ? 0 : digits)} ${units[i]}`;
}

export function fmtMs(ms: number | null | undefined): string {
	if (ms == null || !Number.isFinite(ms)) return '–';
	if (ms === 0) return '0';
	if (ms >= 1000) return `${(ms / 1000).toFixed(ms >= 10000 ? 0 : 1)} s`;
	if (ms >= 10) return `${ms.toFixed(0)} ms`;
	return `${ms.toFixed(1)} ms`;
}

export function fmtNum(v: number | null | undefined, digits = 0): string {
	if (v == null || !Number.isFinite(v)) return '–';
	return v.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

export function fmtTokens(n: number): string {
	if (n >= 1024 && n % 1024 === 0) return `${n / 1024}K`;
	return fmtNum(n);
}

export function fmtPct(v: number | null | undefined, digits = 0): string {
	if (v == null || !Number.isFinite(v)) return '–';
	return `${(v * 100).toFixed(digits)}%`;
}

// ------------------------------------------------------------------ computed formulas (provenance: computed)

export const BYTES_PER_ELEMENT: Record<string, number> = {
	f32: 4,
	f16: 2,
	bf16: 2,
	q8_0: 34 / 32, // 32 int8 values + one fp16 scale per block
	q4_0: 18 / 32 // 32 int4 values (16 bytes) + one fp16 scale per block
};

/** KV-cache bytes per token: 2 (K and V) × layers-with-attention × KV heads × head_dim × bytes/element. */
export function kvBytesPerToken(a: Architecture, cacheType = 'f16'): number {
	return 2 * a.full_attention_layers * a.kv_heads * a.head_dim * (BYTES_PER_ELEMENT[cacheType] ?? 2);
}

export function kvBytes(a: Architecture, tokens: number, batch = 1, cacheType = 'f16'): number {
	return kvBytesPerToken(a, cacheType) * tokens * batch;
}

/** Published configurations of well-known larger open models, for Computed comparisons (§5.6). */
export const REFERENCE_MODELS: { name: string; source: string; arch: Architecture }[] = [
	{
		name: 'Llama 3.1 8B',
		source: 'meta-llama/Llama-3.1-8B config.json',
		arch: {
			model: 'llama-3.1-8b',
			repo: 'meta-llama/Llama-3.1-8B',
			layers: 32,
			hidden: 4096,
			heads: 32,
			kv_heads: 8,
			head_dim: 128,
			vocab: 128256,
			full_attention_layers: 32
		}
	},
	{
		name: 'Qwen3 32B',
		source: 'Qwen/Qwen3-32B config.json',
		arch: {
			model: 'qwen3-32b',
			repo: 'Qwen/Qwen3-32B',
			layers: 64,
			hidden: 5120,
			heads: 64,
			kv_heads: 8,
			head_dim: 128,
			vocab: 151936,
			full_attention_layers: 64
		}
	},
	{
		name: 'Llama 3.1 70B',
		source: 'meta-llama/Llama-3.1-70B config.json',
		arch: {
			model: 'llama-3.1-70b',
			repo: 'meta-llama/Llama-3.1-70B',
			layers: 80,
			hidden: 8192,
			heads: 64,
			kv_heads: 8,
			head_dim: 128,
			vocab: 128256,
			full_attention_layers: 80
		}
	}
];

/** Least-squares line y = a + b·x (used for clearly-labelled Inferred extrapolation). */
export function linearFit(xs: number[], ys: number[]): { a: number; b: number } | null {
	const n = xs.length;
	if (n < 2) return null;
	const mx = xs.reduce((s, x) => s + x, 0) / n;
	const my = ys.reduce((s, y) => s + y, 0) / n;
	let sxy = 0;
	let sxx = 0;
	for (let i = 0; i < n; i++) {
		sxy += (xs[i] - mx) * (ys[i] - my);
		sxx += (xs[i] - mx) ** 2;
	}
	if (sxx === 0) return null;
	const b = sxy / sxx;
	return { a: my - b * mx, b };
}
