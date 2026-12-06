/* eslint-disable */
/**
 * GENERATED from schemas/site-data.schema.json by scripts/gen-types.mjs. Do not edit.
 */

/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "InternalsFile".
 */
export type InternalsFile = FileBase & {
	internals: {
		model: string;
		layer: number;
		heads: number[];
		sentence: string;
		tokens: Token[];
		embedding: {
			dims: number;
			values: Matrix;
			norms: number[];
			absmax: number;
		};
		embedding_map: {
			basis_tokens: number;
			sentence_xy: Matrix;
			explained_variance: number[];
			reference: {
				word: string;
				/**
				 * Word group the reference word belongs to (e.g. animals, cities).
				 */
				group?: string;
				id: number;
				xy: number[];
			}[];
		};
		qkv: {
			[k: string]: {
				kv_head: number;
				q: Matrix;
				k: Matrix;
				v: Matrix;
				q_norm: number[];
				k_norm: number[];
				v_norm: number[];
				attention: Matrix;
			};
		};
		qkv_dims: number;
		next_tokens: TopToken[][];
		presets: {
			[k: string]: Token[];
		};
		presets_text: {
			[k: string]: string;
		};
		long_attention?: {
			text: string;
			tokens: Token[];
			window: number[];
			heads: {
				[k: string]: Matrix;
			};
		} | null;
	};
	architectures: {
		[k: string]: Architecture;
	} | null;
};
/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "Matrix".
 */
export type Matrix = number[][];
/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "TokenizersFile".
 */
export type TokenizersFile = FileBase & {
	texts: {
		[k: string]: string;
	};
	provenance?: 'computed';
	tokenizers: {
		[k: string]: {
			repo: string;
			method: string;
			vocab_size: number;
			texts: {
				[k: string]: {
					ids: number[];
					pieces: string[];
					count: number;
				};
			};
		};
	};
};
/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "ContextLengthFile".
 */
export type ContextLengthFile = FileBase & {
	backends: {
		[k: string]: {
			decode_tokens: number;
			series: {
				model: string;
				variant: string;
				contrast: boolean;
				points: ContextPoint[];
			}[];
			kv_quant: {
				n_ctx: number;
				cache_type: string;
				decode_tps: Stat;
				decode_ms: Stat;
				kv_bytes: NumOrNull;
			}[];
		};
	};
};
/**
 * Median with interquartile range of repeated measurements, or a failure status.
 *
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "Stat".
 */
export type Stat =
	| {
			m: number;
			lo: number;
			hi: number;
			n: number;
			p95?: number;
	  }
	| {
			status: 'oom' | 'timeout' | 'error' | 'skipped' | 'missing';
			msg?: string;
	  };
/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "NumOrNull".
 */
export type NumOrNull = number | null;
/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "KvCacheFile".
 */
export type KvCacheFile = FileBase & {
	devices: {
		[k: string]: {
			dtype: string;
			weights_bytes: NumOrNull;
			gen_tokens: number;
			points: {
				prompt_len: number;
				use_cache: boolean;
				status: string;
				per_token_ms: number[];
				per_token_ms_stat: Stat;
				ttft_ms: Stat;
				total_s: Stat;
				peak_bytes: NumOrNull;
				cache_bytes: NumOrNull;
			}[];
		};
	};
};
/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "QuantizationFile".
 */
export type QuantizationFile = FileBase & {
	backends: {
		[k: string]: {
			memory_ctx: number;
			prefill_tokens: number;
			variants: {
				variant: string;
				file_bytes: NumOrNull;
				weights_bytes: NumOrNull;
				kv_bytes: NumOrNull;
				compute_bytes: NumOrNull;
				peak_rss_bytes: NumOrNull;
				prefill_tps: Stat;
				decode: {
					depth: number;
					tps: Stat;
					ms: Stat;
				}[];
			}[];
		};
	};
	quality: {
		backend: string;
		ctx: number;
		chunks: number;
		variants: {
			variant: string;
			ppl: NumOrNull;
			ppl_err: NumOrNull;
			kld: NumOrNull;
			kld_err: NumOrNull;
			same_top_pct: NumOrNull;
			status: string;
		}[];
	} | null;
	interval: {
		model: string;
		tensor: string;
		shape: number[];
		source_type: string;
		stored_types: {
			[k: string]: string;
		};
		tensor_absmax: number;
		provenance?: 'computed';
		blocks: {
			typical: QuantBlock;
			outlier: QuantBlock;
			calibration?: QuantBlock;
		};
		histograms: {
			[k: string]: Histogram;
		};
		tensor_error: {
			[k: string]: {
				rmse?: number;
				importance_weighted_mse?: number;
			};
		};
	} | null;
};
/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "SpeculativeFile".
 */
export type SpeculativeFile = FileBase & {
	backends: {
		[k: string]: {
			n_predict: number;
			pairs: {
				draft?: string;
				target?: string;
			}[];
			rows: {
				target: string;
				variant: string;
				mode: string;
				k: number;
				category: string;
				decode_tps: Stat;
				acceptance: Stat | null;
				accepted_per_step: Stat | null;
				tokens_per_step: Stat | null;
			}[];
			memory: {
				model: string;
				role: string;
				variant: string;
				target: string;
				metric: string;
				bytes: NumOrNull;
			}[];
			failures: unknown[];
		};
	};
	traces: {
		draft: string;
		target: string;
		k: number;
		provenance?: 'measured';
		traces: {
			mode: 'greedy' | 'sampling';
			temperature: number;
			category: string;
			prompt_index: number;
			prompt: string;
			k: number;
			steps: TraceStep[];
		}[];
		scenarios: {
			[k: string]: {
				trace: number;
				step: number;
			};
		};
		missing_scenarios: string[];
		validation: unknown[];
	} | null;
};
/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "BatchingFile".
 */
export type BatchingFile = FileBase & {
	kv_bytes_per_token: NumOrNull;
	backends: {
		[k: string]: {
			service_rate_rps?: NumOrNull;
			calibration?: {} | null;
			surface: {
				variant: string;
				prompt: number;
				batch: number;
				gen: number;
				decode_tps_total: Stat;
				decode_tps_per_seq: Stat;
				prefill_tps_total: Stat;
				step_ms: Stat;
			}[];
			replay: {
				technique: 'static' | 'dynamic' | 'ragged' | 'continuous';
				batch: number;
				load_factor: number;
				timeout_ms: number;
				rate_rps: number;
				ttft_s: Stat;
				e2e_s: Stat;
				queue_s: Stat;
				throughput_tps: NumOrNull;
				waste_fraction: NumOrNull;
				makespan_s: NumOrNull;
				kv_peak_used_tokens: NumOrNull;
				kv_peak_reserved_tokens: NumOrNull;
			}[];
			timelines: {
				key: {
					technique: 'static' | 'dynamic' | 'ragged' | 'continuous';
					batch: number;
					load_factor: number;
					timeout_ms: number;
					rate_rps?: number;
					model?: string;
					variant?: string;
					backend?: string;
					part?: string;
				};
				makespan: number;
				occupancy: {
					t: number[];
					used: number[];
					reserved: number[];
				};
				requests: TimelineRequest[];
			}[];
		};
	};
};

/**
 * Compact data files consumed by the site (Specification §6.2). One property per file in site/src/lib/data/.
 */
export interface SiteData {
	meta?: Meta;
	internals?: InternalsFile;
	tokenizers?: TokenizersFile;
	context_length?: ContextLengthFile;
	kv_cache?: KvCacheFile;
	quantization?: QuantizationFile;
	speculative?: SpeculativeFile;
	batching?: BatchingFile;
}
/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "Meta".
 */
export interface Meta {
	schema_version: 1;
	smoke: boolean;
	hardware: {
		cpu?: string;
		cores?: number;
		threads?: number;
		ram_gib?: number;
		os?: string;
		gpu?: {
			name?: string;
			backend?: string;
			vram_mib?: number;
		} | null;
	} | null;
	software: {
		llama_cpp?: string | null;
		python?: string | null;
		torch?: string | null;
		transformers?: string | null;
	} | null;
	models: {
		[k: string]: {
			repo: string;
			revision: string;
			role: string;
		};
	};
	gguf: {
		[k: string]: {
			sha256?: string;
			bytes?: number;
			llama_cpp?: string;
			source_revision?: string;
		};
	};
	runs: {
		[k: string]: RunRef[];
	};
}
/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "RunRef".
 */
export interface RunRef {
	run_id: string;
	experiment: string;
	part: string;
	backend: string;
	date: string;
	smoke: boolean;
	hardware: string;
}
/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "FileBase".
 */
export interface FileBase {
	schema_version: 1;
	runs: RunRef[];
}
/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "Token".
 */
export interface Token {
	id: number;
	text: string;
	raw: string;
	span: number[];
}
/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "TopToken".
 */
export interface TopToken {
	id: number;
	text: string;
	p: number;
}
/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "Architecture".
 */
export interface Architecture {
	model: string;
	repo: string;
	layers: number;
	hidden: number;
	heads: number;
	kv_heads: number;
	head_dim: number;
	vocab: number;
	intermediate?: number;
	max_position_embeddings?: number;
	tie_word_embeddings?: boolean;
	full_attention_layers: number;
	layer_types?: string[];
}
/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "ContextPoint".
 */
export interface ContextPoint {
	n_ctx: number;
	prefill_ms: Stat;
	prefill_tps: Stat;
	decode_ms: Stat;
	decode_tps: Stat;
	kv_bytes: NumOrNull;
	rs_bytes: NumOrNull;
	weights_bytes: NumOrNull;
	compute_bytes: NumOrNull;
	peak_rss_bytes: NumOrNull;
}
/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "QuantBlock".
 */
export interface QuantBlock {
	row: number;
	block: number;
	values: number[];
	int8: QuantBlockQ;
	int4: QuantBlockQ;
	per_tensor_int8: QuantBlockQ;
	per_tensor_int4: QuantBlockQ;
	stored?: {
		[k: string]: number[];
	};
	importance?: number[];
	weighted_error?: {
		rtn?: number;
		calibrated?: number;
		rtn_raw?: number;
		calibrated_raw?: number;
	};
}
/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "QuantBlockQ".
 */
export interface QuantBlockQ {
	q: number[];
	scale: number;
	dequant: number[];
}
/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "Histogram".
 */
export interface Histogram {
	edges: number[];
	counts: number[];
}
/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "TraceStep".
 */
export interface TraceStep {
	context_tail: string[];
	drafts: TraceDecision[];
	n_drafted: number;
	n_accepted: number;
	new_token: {
		token: string;
		id: number;
		kind: 'bonus' | 'correction';
	};
}
/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "TraceDecision".
 */
export interface TraceDecision {
	token: string;
	id: number;
	accepted: boolean;
	p_target: number;
	q_draft: number;
	r: number | null;
	target_top: TraceTop[];
	draft_top: TraceTop[];
}
/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "TraceTop".
 */
export interface TraceTop {
	token: string;
	id: number;
	p: number;
}
/**
 * This interface was referenced by `SiteData`'s JSON-Schema
 * via the `definition` "TimelineRequest".
 */
export interface TimelineRequest {
	i: number;
	arrival: number;
	dispatch: NumOrNull;
	first_token: NumOrNull;
	own_done: NumOrNull;
	delivered: NumOrNull;
	batch: number | null;
	prompt: number;
	out: number;
	sent_prompt: number;
	sent_out: number;
}
