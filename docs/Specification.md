# LLMVis: Specification

**A visual, measured guide to LLM inference internals**

| | |
|---|---|
| Status | Draft v1.0, the concretized version of [Specification Prompt.md](Specification%20Prompt.md) |
| Date | 2026-11-29 |
| Purpose | Project documentation **and** the source prompt for implementation |

This document uses three requirement levels. **MUST** marks a hard requirement. **SHOULD** marks a strong default: deviate only for a documented reason. **COULD** marks an optional item. When this spec and the original prompt disagree, this spec wins. Section 15 records the decisions this spec makes.

---

## 1. Goals and non-goals

### 1.1 Goals

1. A web-based, animated tutorial on five inference topics: **context length**, **KV-cache**, **quantization (INT8/INT4)**, **speculative decoding** and **batching**.
2. Every topic MUST show its **latency vs. memory trade-off** using **measured data**. The data comes from repeatable offline experiments on small local models chosen in advance (§4).
3. Every number, chart and claim backed by data MUST show its **provenance**: *Measured*, *Computed* or *Inferred* (§3). Anything not directly measured MUST be visibly annotated as such.
4. There are two ways to use the same interface. **Explore mode** is free, interactive traversal. **Cinematic mode** is a hands-free guided playback with configurable speed (§9).
5. The site is light, mobile-friendly, theme-aware (light/dark), safe for color-blind viewers and hostable on **GitHub Pages**.
6. The repository is easy to set up on Windows, Linux and macOS. The experiments run on CPU and GPU. VS Code can launch debugging with one button (F5).

### 1.2 Non-goals (v1)

- No in-browser model inference. The site plays back pre-measured data. The only exception is the lazily loaded tokenizer (§8.1).
- No server-side component. The site is fully static.
- No audio narration and no localization. Content is English only.
- No training. Quantization-aware training (QAT) gets at most a one-sentence mention.

### 1.3 Target audience

**Developers with little ML background.** They are comfortable with programming and basic linear algebra (vectors, matrix multiplication) but new to transformer internals.

- Explanations build intuition first. Math appears when it helps, in short inline formulas, and longer derivations sit in expandable "Details" blocks.
- Every technical term gets a glossary definition (§8.7) the first time it appears.

---

## 2. Repository layout

```
/
├─ README.md                  Quick start for site-only and full (experiments) setup
├─ docs/
│  ├─ Specification Prompt.md
│  ├─ Specification.md        (this file)
│  └─ methodology.md          Generated/maintained description of experiments (mirrors §5)
├─ scripts/
│  └─ bootstrap.py            One-command cross-platform setup (§11)
├─ experiments/               Python package + configs (§5)
│  ├─ pyproject.toml          Managed by uv; uv.lock committed
│  ├─ configs/                One YAML per experiment + models.yaml + hardware profiles
│  ├─ llmvis_exp/
│  │  ├─ cli.py               `llmvis-exp <command>` entry point
│  │  ├─ env.py               Hardware/software environment capture
│  │  ├─ models.py            Download (pinned revisions), GGUF conversion, quantization
│  │  ├─ engines/llamacpp.py  Wrappers around pinned llama.cpp binaries + log/JSON parsers
│  │  ├─ engines/hf.py        Transformers runner (device selection, timing, memory)
│  │  ├─ experiments/         internals.py, context_length.py, kv_cache.py,
│  │  │                       quantization.py, speculative.py, batching.py, tokenizers.py
│  │  ├─ stats.py             Repetition, warm-up, summary statistics
│  │  └─ export.py            Results → site data (§6)
│  ├─ tests/                  pytest: parsers (with captured log fixtures), schemas, stats
│  ├─ results/                Committed raw results, one JSON per run (§6.1)
│  └─ .cache/                 (git-ignored) models, GGUFs, llama.cpp binaries, datasets, logs
├─ schemas/                   JSON Schemas shared by Python (validation) and site (types)
├─ site/                      SvelteKit app (§7)
│  ├─ package.json, package-lock.json, svelte.config.js, vite.config.ts
│  ├─ src/lib/player/         Timeline/beat engine, cinematic controller
│  ├─ src/lib/viz/            Reusable visualization primitives
│  ├─ src/lib/charts/         Lightweight SVG chart components
│  ├─ src/lib/content/        Section scripts (beats + notes), glossary
│  ├─ src/lib/data/           Generated data files (committed) + generated TS types
│  ├─ src/routes/             One route per section/side-quest
│  └─ tests/                  Vitest unit tests, Playwright e2e
├─ .vscode/                   launch.json, tasks.json, extensions.json, settings.json
└─ .github/workflows/         ci.yml (lint/test), deploy.yml (GitHub Pages)
```

Committing the generated site data matters. It means **building and developing the site never requires Python, models or a GPU.**

---

## 3. Data provenance model

Every data-backed element (chart series, number, table cell, claim in a note) carries exactly one provenance kind:

| Kind | Meaning | Example | Visual treatment |
|---|---|---|---|
| **Measured** | Directly observed in a recorded experiment run on the reference hardware. This includes values read out of the real model (embeddings, attention weights, draft/target tokens). | Decode tokens/s at 4K context on GPU; Qwen3-1.7B attention weights for the sample sentence | Solid lines, filled markers, badge `● Measured` |
| **Computed** | Calculated exactly and deterministically from known quantities (model config, a formula, real weights). It isn't a measurement, but it can't be wrong if the inputs are right. | KV-cache bytes = 2 × layers × kv_heads × head_dim × tokens × bytes/elem; quantizing a real weight block in NumPy | Solid thin lines, badge `◆ Computed` |
| **Inferred** | Estimated, extrapolated, modeled or composed from measurements. It can be wrong. | Decode speed of a 70B model extrapolated from bandwidth scaling; no-cache latency composed from measured prefill times | Dashed lines, hollow markers, hatched areas, badge `◌ Inferred` |

Requirements:

- The difference between kinds MUST never rely on color alone. Use line style, marker fill, badge glyph and text.
- Each badge MUST open a popover (hover, focus or tap) showing the **method** (one or two sentences), the **source run ID(s)**, the **hardware/backend** and the **date**. For Inferred values it MUST also state the **assumptions**.
- A global setting "Show provenance badges" (default on) MAY hide the badges. Line and marker styling always stays.
- The `/methodology` page explains the three kinds and lists every experiment (§8.9).

---

## 4. Models

### 4.1 Selection

| Role | Model (Hugging Face) | Why |
|---|---|---|
| **Main model** (all sections) | `Qwen/Qwen3-1.7B-Base` | Standard dense transformer with GQA, modern, Apache-2.0, not gated, fast on CPU and GPU |
| **Draft model** (speculative decoding) | `Qwen/Qwen3-0.6B-Base` | Same tokenizer/vocabulary as the targets |
| **Second target** (speculative decoding, size-ratio comparison) | `Qwen/Qwen3-4B-Base` | Shows how speedup depends on the draft/target cost ratio. FP16 plus a 32K-token KV cache fits in 16 GB of VRAM |
| **Contrast model** (Context-length aside only, §8.1 beat 8) | `Qwen/Qwen3.5-2B-Base` | Hybrid architecture: 3 Gated DeltaNet layers per 1 full-attention layer. Shows how newer models limit KV growth. Text-only use (the vision tower is not converted) |

- **Base** (non-instruct) models are used for Qwen3. This allows plain text completion with no chat template and keeps behavior deterministic.
- Exact HF **revision SHAs** MUST be pinned in `experiments/configs/models.yaml` the first time they are downloaded. Every derived GGUF file's SHA-256 is recorded too.
- The implementation MUST read architecture numbers (layers, heads, KV heads, head_dim, hidden size, vocab) from each model's `config.json` and never hard-code them. Expected values for Qwen3-1.7B, as a sanity check: 28 layers, hidden 2048, 16 query heads, 8 KV heads, head_dim 128, vocab ≈152K. That gives an FP16 KV cache of ≈112 KiB per token.

### 4.2 Derived artifacts

All GGUF files are produced locally from the pinned safetensors with the pinned llama.cpp (`convert_hf_to_gguf.py`, `llama-quantize`, `llama-imatrix`). They are never downloaded from third parties.

| Artifact ID | Format | Purpose |
|---|---|---|
| `f16` | GGUF F16 | Baseline (the "unquantized" reference) |
| `q8_0` | GGUF Q8_0 | **INT8**: block-wise (32 weights/block), symmetric, one FP16 scale per block, round-to-nearest |
| `q4_0` | GGUF Q4_0 | **INT4, RTN**: block-wise round-to-nearest with no calibration |
| `q4_0-imat` | GGUF Q4_0 + importance matrix | **INT4, calibrated PTQ**: same format, but rounding/scale choice is weighted by an importance matrix computed on calibration text |
| `q4_k_m` | GGUF Q4_K_M | COULD: "what people actually use" reference point, labelled as a mixed-precision K-quant |

Quantized variants are produced for the main model. Draft and second-target models need `f16` and `q8_0` (§5.8).

### 4.3 Datasets

- **Calibration:** a fixed slice of WikiText-2 (raw) `train`, about 100K tokens. The slice definition is stored in config.
- **Evaluation (perplexity/KL):** WikiText-2 (raw) `test`, which never overlaps calibration.
- **Prompt text** for latency experiments: deterministic slices of the WikiText-2 `test` split cut to the exact token counts needed, plus a small hand-written set (§5.8) for speculative decoding.
- License attribution (CC BY-SA) goes on the methodology page.

---

## 5. Experiments

### 5.1 Engines and roles

| Engine | Used for | Why |
|---|---|---|
| **llama.cpp** (pinned release, prebuilt binaries) | All latency/throughput/memory measurements for context length, quantization, speculative decoding and batching; perplexity/KL | Fast, consistent across platforms, one engine for CPU and every GPU vendor (Vulkan/Metal/ROCm/CUDA). Its quantization formats are real INT8/INT4 |
| **Hugging Face Transformers** (PyTorch) | (a) Reading out **model internals** for visualizations (tokens, embeddings, Q/K/V, attention weights, next-token probabilities); (b) **KV-cache on/off** timing (`use_cache=False/True`); (c) **speculative decoding traces** from a reference implementation; (d) tokenizer comparisons | Gives direct access to tensors and the cache switch, and is the reference implementation for algorithms |

### 5.2 Backends and hardware

- **Reference machine:** Ryzen 5 9600X (6C/12T), 32 GB RAM, Radeon RX 9070 XT (16 GB). The published site data comes from this machine.
- **llama.cpp backends:** `cpu` (all OSes), `vulkan` (Windows/Linux, default GPU backend for AMD/NVIDIA/Intel), `metal` (macOS), and optionally `rocm`/`hip` or `cuda` where prebuilt binaries exist. The bootstrap downloads the matching prebuilt release asset for the pinned tag.
- **PyTorch devices:** `cpu` always. GPU is used when available: `cuda` (NVIDIA or ROCm builds), `mps` (macOS), `xpu`. On the reference machine, a ROCm-enabled PyTorch build (Linux, WSL or AMD's Windows build) is used if one installs. Otherwise the Transformers *timing* experiments run on CPU only, and the GPU no-cache curve is shown as **Inferred** (composed from llama.cpp measurements, §5.5). The environment report MUST state which case applied.
- **The site shows CPU and GPU results.** A global "Hardware" toggle (§8.8) switches between them, and some charts show both.

### 5.3 Measurement protocol (all experiments)

1. **Pinning:** llama.cpp release tag, Python lock file (`uv.lock`), model revisions and GGUF hashes are recorded in every result file.
2. **Environment capture** (`env.py`): OS and version, CPU model/cores/threads, RAM, GPU model/VRAM/driver, backend, engine versions, Python/PyTorch versions, power profile if detectable, timestamp.
3. **Determinism:** greedy decoding (temperature 0) unless an experiment explicitly studies sampling, in which case seeds are fixed. `ignore_eos` with a fixed `n_predict` gives exact output lengths.
4. **Threads:** CPU runs use `threads = physical cores` (6 on the reference machine), configurable and recorded. GPU runs fully offload layers (`-ngl 999`).
5. **Repetitions:** at least 2 warm-up runs (discarded), then **5 measured repetitions** (configurable). Store all raw samples and summarize as median, p25, p75, min and max. Charts show the median with p25–p75 as a band or error bar.
6. **Isolation:** one experiment process at a time. Before each GPU configuration the harness checks that no other llama.cpp/PyTorch process from the harness is still alive.
7. **Memory metrics:**
   - *llama.cpp:* per-device buffer sizes reported by the engine (model weights, KV cache, recurrent state, compute buffers), parsed from the verbose (`-v`) log of a short `llama-completion` run with the pinned version (lines such as `KV buffer size = … MiB`; the parser is tested against captured output). Process peak RSS is sampled with `psutil` while the tool runs.
   - *PyTorch:* `torch.cuda.max_memory_allocated` / `reset_peak_memory_stats` (or the MPS/XPU equivalents) on GPU, and `psutil` peak RSS / tracemalloc deltas on CPU.
   - Memory values always state what they include (weights / KV / activations / total).
8. **Smoke mode:** every experiment supports `--smoke`, which uses a tiny parameter grid and 1 repetition and finishes in under about 3 minutes on CPU. CI and tests use it.
9. **Failures:** if a configuration runs out of memory or times out, record it as `status: "oom" | "timeout" | "error"` with the message, and don't abort the run. The site shows these points as "did not fit" markers (that itself is a Measured fact).

### 5.4 Experiment: model internals (`internals`)

Runs Transformers on CPU (FP32), so results are deterministic. Output feeds the visualizations in §8.1–8.2.

- **Sample sentence** (default, configurable). It must include a common word, a rare word that splits into several tokens, a number, punctuation and a contraction:
  `"Researchers didn't expect the quantized transformer to answer 1,234 questions so unbelievably fast!"`
- **Additional preset texts** (for the tokenization explorer): a code line, a German or Hungarian sentence, an emoji/Unicode example, a long number.
- **Record:**
  - Tokens: IDs, strings and byte spans.
  - Input embeddings: the full vectors, stored at reduced precision. The site shows the first 64 dimensions plus a 2D PCA projection; the projection is fitted on a small fixed set of reference words in five groups (animals, cities, numbers, colours, royalty), so the groups land in clearly separate regions and every label stays readable. Each group has its own dot colour and a soft background around its dots and labels.
  - For one representative layer (configurable, default the middle layer) and two heads: Q, K and V vectors (first 32 dimensions plus norms) and attention weights after the causal mask and softmax. Use eager attention to get the weights.
  - Top-10 next-token probabilities after the sentence prefix at each position.
- **Size budget:** the exported internals data is ≤ 150 KB gzip.

### 5.5 Experiment: KV-cache (`kv_cache`)

**Question:** how does generation time per token change with and without a KV cache, and what does the cache cost in memory?

- **Engine:** Transformers, main model. CPU in FP32 and BF16 if supported. GPU in FP16 when available.
- **Grid:** prompt length ∈ {32, 128, 512, 2048} × generated tokens = 256, run with `use_cache ∈ {true, false}`.
- **Metrics:** per-token latency for each generated position (a time series), total time, time to first token (TTFT), and peak memory split into weights vs. extra.
- **llama.cpp composition (Inferred, GPU and CPU):** the "no cache" cost of generating token *n* ≈ prefill time for *n* tokens, taken from the context-length experiment (§5.6). Plotted as a dashed series so it can be compared with the Transformers measurement where both exist.
- **Computed series:** KV bytes vs. tokens for the f16 / q8_0 / q4_0 cache types (formula from config). The measured KV buffer sizes from §5.6 are overlaid to validate it.

### 5.6 Experiment: context length (`context_length`)

**Question:** how do prefill time, decode speed and memory scale with context length?

- **Engine:** llama.cpp (`llama-bench -o json` for timings; a short `llama-cli`/`llama-completion` run with `-c N` for memory readouts).
- **Models:** main model `f16` and `q4_0`. Contrast model (Qwen3.5-2B) `f16` for the aside.
- **Grid:** context N ∈ {256, 512, 1K, 2K, 4K, 8K, 16K, 32K}. On CPU the default cap is 16K (configurable) to keep runtime reasonable.
  - Prefill: `pp = N`.
  - Decode: `tg = 128` at depth N (`-d N` or equivalent).
- **Metrics:** prefill tokens/s and total prefill time; decode tokens/s and ms/token at depth N; KV buffer bytes (and recurrent-state bytes for the contrast model); total memory.
- **KV-cache quantization subset:** at N ∈ {4K, 16K, 32K}, cache types `-ctk/-ctv` ∈ {f16, q8_0, q4_0}. This feeds both the Context-length and Quantization sections (memory saved vs. speed impact).
- **Inferred extrapolations** (site-side, from config + measurements):
  - KV memory at 128K context and for well-known larger open models. This is Computed from published configs and labelled with the config source.
  - Expected decode slowdown at contexts beyond the measured range. This is Inferred by fitting the measured decode-time-vs-depth curve; the fit is linear in N, and the formula is shown in the popover.

### 5.7 Experiment: quantization (`quantization`)

**Question:** what do INT8/INT4 weights save in memory, what do they do to speed, and what do they cost in quality?

- **Engine:** llama.cpp.
- **Variants:** `f16`, `q8_0`, `q4_0`, `q4_0-imat` (plus optional `q4_k_m`) of the main model.
- **Metrics per variant and backend:**
  - File size and weight buffer size.
  - Prefill tokens/s (pp512) and decode tokens/s (tg128 at depth 512 and 4K).
  - Peak memory.
  - **Quality:** WikiText-2 test perplexity (`llama-perplexity`, fixed context 512, a fixed number of chunks) and **mean KL divergence vs. f16 logits** (`--kl-divergence`, with the f16 base logits saved once). Every variant, F16 included, is scored in KL-divergence mode against the same saved F16 logits, so all perplexities are computed identically (`Mean PPL(Q)`). Quality is measured once per variant, because it doesn't depend on hardware within numerical noise; the backend used is recorded.
- **Interval-transformation data (Computed):** from real weights of the main model, using one fixed tensor (default: the middle layer's `attn_q` or `ffn_down`):
  - one 32-value block with a typical distribution and one with an outlier;
  - per-tensor vs. per-block absmax scaling;
  - the INT8 and INT4 integer grids, quantized ints, dequantized values and per-value error;
  - histograms of the full tensor before and after quantization.
  - This is computed in NumPy with exactly the same rounding rules as Q8_0 and Q4_0. A unit test compares the result against llama.cpp's dequantized values for the same block.
- **Side-quest data (RTN vs. calibrated):** for the same block, the importance weights (mean squared activation per input channel from the imatrix) and the resulting weighted error under RTN vs. calibrated. Plus the measured perplexity/KL difference between `q4_0` and `q4_0-imat`.

### 5.8 Experiment: speculative decoding (`speculative`)

**Question:** when does drafting with a small model speed up generation, and what does it cost?

- **Timing (llama.cpp):** `llama-server` with `-md <draft> --spec-type draft-simple --spec-draft-n-max k --spec-draft-n-min k --spec-draft-p-min 0` (the prebuilt releases do not ship `llama-speculative`). Decode speed and draft statistics (`draft_n`, `draft_n_accepted`) come from the server's `timings`.
  - Pairs: 0.6B → 1.7B and 0.6B → 4B, both in `q8_0` (and `f16` on GPU).
  - Baseline: the same target without a draft.
  - Draft length k ∈ {1, 2, 4, 8, 16}.
  - Prompt categories: **predictable** (code continuation, a repetitive list), **medium** (encyclopedic prose) and **unpredictable** (creative continuation), with 3 prompts each, all committed to config.
  - Modes: greedy, plus sampling at temperature 0.8 with a fixed seed.
  - Metrics: end-to-end tokens/s, speedup vs. baseline, **acceptance rate**, mean accepted tokens per verification step, and memory overhead (draft weights + draft KV).
- **Traces (Transformers reference implementation, CPU):** a clear Python implementation of speculative decoding, both the greedy check and the standard speculative-sampling acceptance (accept with probability min(1, p_target/p_draft), otherwise resample from the normalized residual max(0, p_target − p_draft)). It records each step: context, draft tokens with draft probabilities, target probabilities for each draft position, accept/reject decisions, the correction token and the bonus token.
  - The traces MUST include real examples of: **(a)** all k drafts accepted plus a bonus token, **(b)** partial acceptance, **(c)** the first draft rejected (the worst case: one target pass yields only one token) and **(d)** a probabilistic acceptance in sampling mode where p_target < p_draft but the draft is still accepted.
  - If a scenario doesn't occur with the default prompts, search the configured prompt pool deterministically until it does. The trace is still Measured.
  - The reference implementation MUST be validated: greedy speculative output == greedy target-only output, token for token.

### 5.9 Experiment: batching (`batching`)

**Question:** how do static, dynamic, continuous and ragged batching trade latency, throughput and memory?

**Definitions used throughout the project:**

| Technique | Batch formation | Execution |
|---|---|---|
| **Static** | Wait until exactly B requests are queued (the remainder is flushed at the end of the trace) | **Padded:** all prompts padded to the longest in the batch, and all sequences run until the longest output finishes. No admission until the whole batch completes |
| **Dynamic** | Dispatch when B requests are queued **or** the oldest has waited T ms | Padded, run to completion like static |
| **Ragged** (padding-free / packed) | Same as dynamic | **No padding:** variable-length sequences are packed into one flat token batch, each sequence stops at its own length, and its KV memory is freed at once. Slots are **not** refilled until the batch finishes. This isolates the effect of removing padding |
| **Continuous** (iteration-level / in-flight) | New requests join **at any decode step** when a slot is free | Ragged packing plus per-step admission. This is what llama.cpp's server does natively |

**Two measurement parts:**

1. **Step-cost surface** (`llama-batched-bench`, main model `q8_0` and `f16`):
   - Batch size B ∈ {1, 2, 4, 8, 16, 32}, prompt ∈ {128, 1024}, generation 128.
   - Metrics: prefill and decode tokens/s, per-step latency.
   - This shows the key intuition that decode is memory-bandwidth-bound, so bigger batches raise throughput at little per-step cost until the hardware is saturated.
2. **Workload replay** (`llama-server` + Python async client):
   - **Trace:** 64 requests with a fixed seed. Prompt lengths are log-uniform in [32, 1024] tokens and output lengths log-uniform in [16, 256] tokens (exact, via `ignore_eos` + `n_predict`). Arrivals follow a Poisson process at rates λ ∈ {0.5, 1, 2, 4} × μ, where μ = 1 / (mean single-request latency) is measured in a calibration step. That makes load levels comparable across hardware.
   - **Server:** `-np B` slots, a context sized for the worst case, and a unified KV cache where supported. B ∈ {4, 8, 16}, T ∈ {50, 250} ms.
   - **Static/dynamic/ragged** are carried out by the client gating admission. Padding is reproduced faithfully: prompts are left-padded with filler tokens to the batch maximum, and outputs are forced to the batch-maximum length. The extra tokens are counted as **waste**.
   - **Continuous** sends requests on arrival and lets the server schedule.
   - **Metrics:** per request (arrival, admission, first token, finish), giving TTFT, end-to-end latency (p50/p95) and queueing delay; overall throughput (useful tokens/s); waste fraction; and KV occupancy over time (sampled from the server metrics endpoint every 100 ms, in tokens and bytes).
   - **The per-request timelines are exported** and drive the batching animation directly. The visualization replays real recorded schedules, time-scaled.
   - **Method note on the site:** padding is *emulated* by computing real filler tokens. This matches the compute and memory of padded execution, but it isn't a padded-tensor implementation. Shown in the popover.

### 5.10 Experiment: tokenizer comparison (`tokenizers`, side-quest)

- Tokenize the sample sentence and presets with representative tokenizers (downloading only the tokenizer files):
  - byte-level BPE (Qwen3, GPT-2);
  - WordPiece (`bert-base-uncased`);
  - Unigram/SentencePiece (`t5-small`);
  - byte-level (`google/byt5-small`).
- Record tokens, token counts and vocabulary sizes. Mark this **Computed** (deterministic).

### 5.11 CLI

```
llmvis-exp env                         # print/save environment report
llmvis-exp prepare [--models ...]      # download, convert, quantize, imatrix (idempotent, hash-checked)
llmvis-exp run <experiment|all> [--backend cpu|gpu|all] [--smoke] [--reps N]
llmvis-exp export                      # results → site/src/lib/data (+ validation)
llmvis-exp report                      # human-readable Markdown summary of latest runs
```

Running `all` on the reference machine SHOULD finish in a few hours unattended. Progress is printed with ETA, and interrupted runs resume per configuration.

---

## 6. Data pipeline

### 6.1 Raw results

`experiments/results/<experiment>/<run_id>.json` (committed), validated against `schemas/result.schema.json`:

```jsonc
{
  "schema_version": 1,
  "experiment": "context_length",
  "run_id": "2026-12-01T10-22-03Z_gpu-vulkan_ab12cd",
  "environment": { /* §5.3 item 2, incl. engine versions, model revisions, GGUF sha256 */ },
  "parameters": { /* the resolved config */ },
  "records": [
    {
      "config": { "model": "qwen3-1.7b", "variant": "f16", "backend": "vulkan", "n_ctx": 4096 },
      "metric": "decode_tps", "unit": "tokens/s",
      "status": "ok",
      "samples": [41.2, 41.0, 41.5, 41.1, 41.3],
      "summary": { "median": 41.2, "p25": 41.1, "p75": 41.3, "min": 41.0, "max": 41.5 }
    }
  ],
  "artifacts": { /* traces/timelines, or paths to sidecar files */ }
}
```

### 6.2 Site data

- `llmvis-exp export` picks the configured "published" run per experiment and backend, and writes compact, schema-versioned files to `site/src/lib/data/<experiment>.json`, one file per section.
- Each file includes the provenance metadata (run IDs, hardware summary, date) used by badges.
- TypeScript types are generated from `schemas/` (for example with `json-schema-to-typescript`) and committed. No runtime validation library ships to the browser. A Vitest test validates the data files against the schemas.
- **Budget:** each section's data is ≤ 100 KB gzip (internals ≤ 150 KB). Data loads lazily with the section's code chunk.

---

## 7. Site technology stack

| Concern | Choice | Rationale |
|---|---|---|
| Framework | **Svelte 5 + SvelteKit 2** (2.70, the maintained 2.x line; SvelteKit 3 was deliberately not adopted yet) with `@sveltejs/adapter-static` (every route prerendered), TypeScript 5.9, Vite 7 | Compiles away the framework (small runtime), fine-grained reactivity without virtual-DOM overhead, stable and well-designed, and first-class static output for GitHub Pages. One app means global player/cinematic state works across sections |
| Animation orchestration | **GSAP 3** (core + only the plugins needed), wrapped by the project's own player engine (§9) | Timelines with labels, `timeScale` for speed control, seek/reverse/scrub and reliable 60fps transforms. That's exactly what beat-based explore and cinematic playback need. Free for all use (including plugins) |
| Micro-interactions | Svelte built-in `transition` / `tweened` / `spring` | No extra cost for small UI motion |
| Rendering | **SVG** for diagrams and charts (< about 1,000 elements). **Canvas 2D** for dense views (embedding heatmaps, large KV grids, batching timelines with many cells) | SVG is accessible, themeable with CSS variables and crisp. Canvas keeps dense scenes at 60fps on mobile |
| Charts | Own small SVG components built on tree-shaken `d3-scale`, `d3-shape`, `d3-array` | Full control over provenance styling and animation; avoids a heavy chart library |
| Math | **KaTeX** rendered **at build time** (HTML + CSS only, no runtime JS) | Crisp formulas with zero runtime cost |
| Styling | Plain CSS with custom properties (design tokens) and Svelte scoped styles | No CSS framework weight; theming through tokens |
| Fonts | Self-hosted, subset variable fonts: one sans (for example Inter), one mono (for example JetBrains Mono), `font-display: swap` | No third-party requests |
| Tokenizer (lazy) | A lightweight JS tokenizer library compatible with HF `tokenizer.json`, plus the Qwen3 `tokenizer.json` (served compressed). Loaded **only** when someone uses "Try your own text" | Keeps the initial load light |
| Tooling | Vite, ESLint, Prettier, `svelte-check`, Vitest, Playwright | Standard and stable |
| Runtime | Node.js current LTS (22+), npm with committed lockfile | Least friction across OSes |

**Performance budgets** (enforced in CI where practical):

- Initial route: ≤ 120 KB JS gzip, ≤ 30 KB CSS gzip, and fonts ≤ 100 KB total. Every section beyond the first loads lazily.
- Lighthouse (mobile emulation): Performance ≥ 90, Accessibility ≥ 95.
- Animations hold 60fps on a mid-range phone. Animate only `transform`/`opacity` (SVG attributes through GSAP are fine for small element counts), batch Canvas draws in `requestAnimationFrame`, and pause offscreen or hidden-tab animations.
- `prefers-reduced-motion` is honored: motion becomes crossfades/instant state changes, and the reading holds in cinematic mode are kept.

**Browser support:** the last 2 versions of Chrome, Edge, Firefox and Safari (iOS/macOS 16.4+).

---

## 8. Content: sections, beats and visualizations

### 8.0 Structure and flow

| Order | Route | Title | Contains |
|---|---|---|---|
| 0 | `/` | Introduction | Landing page, mode choice (Explore / Cinematic), what "inference" is, prefill vs. decode, the two metrics (latency, memory) |
| 1 | `/context-length` | Context length | §8.1 |
| 1a | `/context-length/tokenizers` | *Side-quest:* Tokenization methods | §8.1.1 |
| 2 | `/kv-cache` | KV-cache | §8.2 |
| 3 | `/quantization` | Quantization | §8.3 |
| 3a | `/quantization/rtn-vs-calibrated` | *Side-quest:* RTN vs. calibrated quantization | §8.3.1 |
| 4 | `/speculative-decoding` | Speculative decoding | §8.4 |
| 5 | `/batching` | Batching | §8.5 |
| 6 | `/summary` | The trade-off map | §8.6 |
| — | `/methodology` | About the data | §8.9 (not part of cinematic playback) |

Each section is a **script** of ordered **beats** (§9.1). Each beat has a visual state, an animation into that state, zero or more **notes** and optional **interactive controls**. Every section MUST end with a **trade-off panel**: a measured latency vs. memory chart for that technique with an interactive configuration selector, plus a two- or three-sentence takeaway.

**Story thread:** prefill/decode and the cost of context (1) → caching avoids recomputation but costs memory (2) → that memory and the weights can be shrunk (3) → decode is memory-bound, so idle compute can verify guesses (4) → idle compute can serve many users at once (5) → putting it all together (6).

**Intro beats (0):** latency is introduced from the user's side first: you wait for the answer to start (time to first token), then it streams in token by token (time per token), because the model writes one token at a time (animated tokens appearing after a short wait). Then the cause: *prefill* processes the prompt in parallel (the time to first token), *decode* produces one token per step (the time per token), shown on a measured timeline for a real prompt on GPU and CPU with both latencies marked. Memory is defined (weights + KV cache + activations), with a measured memory breakdown bar for the main model. Then the mode selection.

### 8.1 Context length: tokenization and context

**Beats:**

1. **Text to tokens:** the sample sentence (§5.4) visibly splits into tokens. Chips show token strings with token IDs below; leading spaces (`Ġ`/`▁`) are shown subtly. The rare word ("unbelievably") splits into several chips, and a note explains why.
2. **Why subword tokens** (the main reason): a toggle-style animation compares the same sentence split by **characters** (very long sequence), **whole words** (huge vocabulary, unknown words) and **subwords** (balanced).
   - A small Computed chart shows sequence length vs. vocabulary size.
   - Note: sequence length directly drives compute and memory (covered later in the section), and vocabulary size drives the size of the embedding and output layers. Subwords balance the two, and byte-level fallback means no input is ever "unknown".
3. **Side-quest junction** → `/context-length/tokenizers` (§8.1.1).
4. **Try your own text** (interactive; Explore mode only, though cinematic shows a ghost demo with a preset): a text field tokenized live by the lazily loaded tokenizer, plus a token count.
5. **Context window:** tokens line up on a "tape". The context window is the maximum number of tokens the model can attend to (32,768 for Qwen3-1.7B, from config). The prompt and the generated tokens share it.
6. **How the model processes context:** the causal attention mask as a growing triangle; each token looks at all previous tokens.
   - Uses the **real attention weights** (Measured, §5.4) for the sample sentence: one head, with an option to pick a second.
   - Prefill handles all positions in parallel; decode adds one row at a time.
7. **What growing context costs** (measured charts, CPU/GPU toggle):
   - prefill time vs. N (super-linear growth from attention);
   - decode ms/token vs. depth (grows linearly);
   - KV memory vs. N (linear, Measured, with the Computed formula line).
   - An Inferred extension to 128K and to larger example models is dashed and badged.
8. **Aside: how newer models avoid this** (collapsible panel; skipped in cinematic, see §9.4):
   - Qwen3.5-2B's hybrid layout (3 linear-attention layers with a fixed-size state per 1 full-attention layer).
   - Measured KV/state memory and decode speed vs. context for Qwen3.5-2B vs. Qwen3-1.7B.
   - A note on what is traded away (exact recall over the full context in the linear layers).
9. **Trade-off panel:** latency (TTFT and ms/token) vs. memory as context grows. Selector: N, CPU/GPU, f16/q4_0.

#### 8.1.1 Side-quest: tokenization methods

Covers the most common methods, each with its idea, a mini animation on the sample sentence (Computed tokenizations, §5.10), advantages and drawbacks:

| Method | Used by (examples) | Pros | Cons |
|---|---|---|---|
| Byte-level BPE | GPT-2/4, Llama 3, Qwen | No unknown tokens, efficient on common text | Merges reflect training data; uneven across languages |
| WordPiece | BERT | Simple, good for its training language | Unknown tokens possible, worse on new scripts |
| Unigram LM (SentencePiece) | T5, many multilingual models | Probabilistic, handles spaces as a symbol, multilingual | Training more complex |
| Byte/character-level | ByT5 | Universal, no vocabulary learning | ~3–5× longer sequences → more compute/memory |

Ends with a token-count comparison chart for the presets across the four tokenizers. Length target: 2–4 minutes at 1×.

### 8.2 KV-cache

Picks up directly from the tokenized sample sentence.

**Beats:**

1. **Token embeddings:** each token ID looks up a row of the embedding matrix (vocab × hidden: 151,936 × 2,048 for the main model, from config). Vectors show as color strips (first 64 dimensions, Measured), with a diverging, color-blind-safe colormap. A 2D PCA map (Measured, projected) shows that similar tokens sit near each other.
2. **Into a layer:** the stack of 28 layers appears briefly. Zoom into one attention block.
3. **Q, K, V projections:** X·W_Q, X·W_K, X·W_V shown as matrix multiplications with real shapes. The diagram labels each vector with its intuition: Query = "what am I looking for?", Key = "what do I contain?", Value = "what do I pass on?".
   - **GQA** note: 16 query heads share 8 KV heads, which halves the cache (Computed).
   - A one-line mention that positions are encoded by rotating Q and K (RoPE).
4. **Attention:** QKᵀ/√d scores, causal mask, softmax and weighted sum of V, all with real values (Measured) for the chosen head.
5. **Generating the next token without a cache:** append a token. The animation highlights that K and V for **all previous tokens are recomputed**, and the redundant work grows step by step (a counter of recomputed rows).
6. **The insight:** the K and V of past tokens never change (causal mask). So store them.
7. **With a KV cache:** only the new token's q, k, v are computed. k and v are appended to the cache, and q attends over the cached K and V. The work per step stays constant (apart from attention over the cache).
8. **Measured comparison:** per-token latency vs. position, with/without cache, for each prompt length (Transformers, CPU, plus GPU if available; Inferred llama.cpp composition otherwise). A memory bar shows the cache's cost.
9. **What the cache costs:** formula build-up (2 × layers × KV heads × head_dim × bytes × tokens × batch), animated term by term. Interactive sliders (context length, batch size, cache precision) give the Computed size, with Measured points overlaid. An example for larger models (Computed from public configs) shows why memory becomes the bottleneck.
10. **Trade-off panel:** cache on/off × prompt length → latency vs. memory.

**Bridge to Quantization:** "The cache and the weights are just numbers in memory. What if each number took fewer bits?"

### 8.3 Quantization

**Beats:**

1. **Bytes per number:** FP16 (2 bytes) vs. INT8 (1) vs. INT4 (0.5). Measured weight memory for f16/q8_0/q4_0 shown as shrinking blocks.
2. **Interval transformation (core visual):** a real 32-value weight block (Computed from real weights) as dots on a continuous number line [−absmax, +absmax].
   - The interval **maps** onto the integer grid: 255 levels in [−127, 127] for INT8, and 16 levels in [−8, 7] for INT4.
   - Dots **snap** to the nearest level (rounding), and the scale factor is shown.
   - Dequantize back: show the error as small vertical ticks. Toggle INT8/INT4 to see the grid coarsen.
3. **Why blocks:** the same tensor with one **outlier**. Per-tensor scaling crushes most values into few levels; per-block scaling (32 values, one scale each) keeps precision. Note the overhead: an FP16 scale per block, so Q4_0 is effectively 4.5 bits per weight (Computed).
4. **How computation changes:** a matmul walkthrough. Weights stay packed as int4/int8 in memory and are dequantized on the fly (scale × int) inside the dot product. On CPU, activations are also quantized to int8 for integer dot products. Decode is **memory-bandwidth-bound**: fewer bytes read means faster tokens.
5. **Measured trade-offs** (CPU/GPU toggle): decode tokens/s, prefill tokens/s, memory, and quality (perplexity and KL divergence vs. f16) for each variant. Note that prefill (compute-bound) and decode (memory-bound) benefit differently.
6. **KV-cache quantization:** the same idea applied to the cache (`f16`/`q8_0`/`q4_0`). Measured memory and speed at 4K/16K/32K connect back to §8.2.
7. **Side-quest junction** → `/quantization/rtn-vs-calibrated` (§8.3.1).
8. **Trade-off panel:** variant × backend → latency vs. memory, with quality as a third channel (marker size, plus a label; never color alone).

#### 8.3.1 Side-quest: RTN vs. calibrated PTQ

1. **Round-to-nearest (RTN):** what we just saw. Every weight's error counts equally.
2. **Calibration:** run sample text through the model and record how strongly each input channel is activated (the importance matrix, Computed from the measured imatrix). An animated heat strip shows it.
3. **Weighted error:** the same block, but now the error on important weights counts more. The calibrated quantizer picks scales and rounding that reduce *important* error, even if raw error grows elsewhere. Shown as a side-by-side interval visual with the error bars scaled by importance.
4. **Measured result:** `q4_0` vs. `q4_0-imat`. Identical size and speed (Measured), better perplexity/KL (Measured). Mention that GPTQ and AWQ are popular calibrated methods built on the same principle.
5. Length target: 2–4 minutes at 1×.

### 8.4 Speculative decoding

**Beats:**

1. **The opportunity:** a measured fact from §5.9's step-cost surface. Processing several tokens in one forward pass costs about the same as one during decode, so the GPU has spare compute.
2. **The idea:** a small **draft** model (0.6B) guesses k tokens quickly, and the big **target** model checks all k in **one** pass.
3. **Step-by-step** using recorded traces (Measured). Each step is a beat sequence: draft proposes token by token (fast, small) → target verifies in parallel (one wide pass) → compare position by position → accept the matching prefix → the target supplies the correction token (or a bonus token if all were accepted).
   - Each step gets its own moment: the drafts appear about a second apart, then the target's pass, the ✓/✗ decision and the committed tokens (with the result line) follow 2–3 seconds apart. The steps run on the beat's clock, so they stop when playback pauses, and each note appears with the step it describes. A note picked from the dots shows at least the steps that note describes.
4. **Outcome scenarios** (a selector in Explore mode; all four play in sequence in cinematic):
   - (a) all accepted plus a bonus token;
   - (b) partial acceptance;
   - (c) first token rejected: the draft's work is wasted, but the output is still correct, with a progress of exactly one token;
   - (d) sampling mode: the acceptance probability min(1, p/q), with an animated probability bar and residual resampling. A **Details** block explains why the output distribution stays identical to the target's.
   - Accept/reject marks use **shape + text + color** (✓/✗, solid/struck-through), never color alone.
5. **What drives speedup:** interactive k slider × prompt category (predictable / medium / unpredictable) × target (1.7B / 4B) × backend. Shows the Measured speedup, acceptance rate and accepted tokens per step. Key insights: a too-large k wastes work when acceptance is low; a bigger draft/target cost ratio gives a bigger win; CPU and GPU behave differently.
6. **Memory cost:** draft weights + draft KV cache (Measured), shown as an extra block on the memory bar.
7. **Trade-off panel:** baseline vs. best-k per category → latency vs. memory.

### 8.5 Batching

**Beats:**

1. **Why batch:** the measured step-cost surface. Decode tokens/s per sequence stays nearly flat as batch size grows, while total throughput rises, because weights are read once per step for all sequences. Where it saturates is marked from the data.
2. **The request stream:** a recorded workload (§5.9) shown as arriving request cards of different lengths.
3. **Static batching:** replay of the recorded timeline as a Gantt-style chart (slots × time).
   - Padding appears as **hatched** cells; idle finished sequences appear as hatched "dead" cells.
   - The queue grows while the batch fills.
   - A live KV-memory gauge shows memory reserved at batch × max length.
4. **Dynamic batching:** the same stream; the batch leaves at B requests or after T ms. TTFT improves at low load, but padding waste remains.
5. **Ragged batching:** the same formation, no padding. Packed sequences show as a flat token strip with boundaries, and the hatched area disappears. Memory follows actual lengths. Slots still idle until the batch ends.
6. **Continuous batching:** a finished sequence's slot is refilled at the next step and the timeline becomes dense. This gives the best TTFT and throughput under load; KV occupancy stays high but bounded.
7. **Comparison** (interactive): technique × load λ × max batch B (× T for dynamic) × backend → Measured TTFT p50/p95, end-to-end p50/p95, throughput, waste fraction and peak KV memory. The replay speed control affects the visualization only.
8. **Trade-off panel:** technique → latency (p95) vs. memory (peak KV) at the selected load.

### 8.6 Summary: the trade-off map

- One interactive chart of the latency and memory effect of every technique relative to the main model's f16 baseline on the selected backend: context growth, KV-cache, Q8_0/Q4_0, KV-cache quantization, speculative decoding (best k), and continuous batching (shown as per-request latency, plus throughput as a secondary readout).
- Each point links back to its section. Every point carries provenance.
- A short "combining techniques" note. Combinations that weren't measured are marked **Inferred**, or simply not plotted.

### 8.7 Definitions and directed notes

- **Glossary** (`src/lib/content/glossary.ts`): token, tokenizer, vocabulary, embedding, context window, prefill, decode, TTFT, inter-token latency, throughput, attention, causal mask, query/key/value, head, GQA, KV-cache, quantization, scale, zero-point, block, RTN, calibration, importance matrix, perplexity, KL divergence, draft model, target model, acceptance rate, batch, padding, ragged, continuous batching, memory-bound, compute-bound, Measured/Computed/Inferred.
- **In-text terms** are marked with a subtle dotted underline. Hover, focus or tap opens a definition popover.
- **First occurrence in cinematic mode:** a compact definition card appears inside the note that introduces the term, below its text, and adds to that note's reading time. It stays with the note when the note is pushed down.
- **Directed notes (captions):** notes are shown as a caption directly **under** the visualization, in the same reading column.
  - **Notes are sub-steps.** They appear in sequence, each with its own reading time. Dots above the caption show the sub-steps; in Explore mode they are clickable, and a note picked this way stays until the visitor picks another, presses play or leaves the beat (the beat's note schedule no longer overrides it). A new note enters at the top and pushes the earlier ones down smoothly inside a scroll box that is tall enough for the current note and the whole previous one (plus a short peek when there are more, capped by the caption area), so two notes stay readable after a push-down. Earlier notes of the beat are reached by scrolling; the box has no visible scrollbar, a gradient fades whichever edge has more content beyond it, and a small arrow marks that scrolling is possible. A new note scrolls the box back to the top.
  - The caption never covers the figure. On desktop it has a fixed-height area below the stage (§8.8); on phones and short windows it is part of the page flow, and in Cinematic mode the page scrolls just enough to keep a newly arrived note in view.
  - When a note appears, its anchored element is emphasized with a crisp outline (no blur), and the rest of the scene dims.
  - Notes are short: one idea each, at most three per beat. A beat with several charts or panels is split into several beats, one primary visual each.
  - Notes can be `info` (default), `key` (a core takeaway, styled more prominently) or `data` (shows the provenance badge).
- **Section title cards:** every part and side-quest opens with a card (kicker such as "Part 2 of 5", title, one line on what it covers, and a short "Previously" line closing the last topic).
- **Side-quests** show a light-blue "Back to <section>" button above the figure (and in the player bar).
- **Interactive figures only change themselves:** e.g. hovering an attention-map row shows a tooltip next to that row; rows are not buttons.
- **Calculations are animated step by step** with real values where they exist: the Q/K/V projection (vector × matrix laid out as on paper, with the matrix top right, the input row bottom left and the result in their junction; schematic weights, labelled as such), attention (dot products → softmax → weighted sum of values), the KV-cache formula (factor by factor with a running product), and INT4 dequantize-and-multiply.

### 8.8 Global UI

- **Layout (all sizes): one centered reading column** (about 980 px wide), so the eyes move up and down only.
  - Top to bottom: the step title, the visualization stage, the caption (current note).
  - **Desktop windows (wider than 700 px and at least 600 px tall) never scroll the page.** The column fits between the top bar and the player bar. The caption gets a fixed-height area at the bottom (so the stage doesn't move when a note arrives), and the stage takes the rest. Visualizations size themselves against the stage's height; a scene that is still too tall is scaled down as a whole, to at most 70%, and beyond that scrolls inside the stage. Dense views get compact layouts so they stay readable on a window about 950 px tall. Long documents (Methodology) scroll as a page.
  - Phones and short windows keep the page flow: stage, then caption, with the page scrolling.
  - A desktop window shorter than 850 px (where many figures shrink to their 70% minimum) gets a small tip under the top bar suggesting fullscreen or zooming out, with the platform's shortcuts. It floats over the page without changing the layout, and goes away when dismissed, after 20 seconds, or when the window becomes tall enough; after that it stays hidden for the rest of the visit (`sessionStorage`).
  - Wide content scrolls inside the stage, never the page.
  - The section list is a drawer, opened from the menu button in the top bar.
  - Bottom: the **player bar**, fixed, with safe-area insets. The top bar holds the menu, title, mode switch, theme toggle and settings.
  - Text and visual elements are large: 17 px body text, about 19 px captions, 13–15 px chart text. Touch targets are ≥ 44px.
  - Each beat shows only the controls it needs in Cinematic mode; Explore mode shows all of them.
- **Player bar:** previous beat, play/pause (in Explore mode it turns into a replay button once the beat has finished), next beat, a beat scrubber with section markers, the current speed (opens the speed menu), mode (Explore/Cinematic) and the side-quest indicator.
- **Settings panel** (one click from anywhere):
  - theme (system / light / dark);
  - motion (full / reduced);
  - cinematic speed;
  - hardware data (GPU / CPU / both);
  - provenance badges on/off;
  - note size;
  - keyboard shortcut list.
  - Settings persist in `localStorage` (in a try/catch; the site works without it).
- **Keyboard:**
  - `Space`: play/pause, or *enter side-quest* during a side-quest window (§9.4).
  - `←` / `→`: previous / next beat.
  - `Shift+←` / `Shift+→`: previous / next section.
  - `[` / `]`: slower / faster.
  - `Esc`: close a popover or leave a side-quest.
  - `?`: shortcut help.
  - Shortcuts are disabled while focus is in a text field.
- **Deep links:** `/<section>#<beat-id>` restores the beat. The browser back/forward buttons move between sections.
- **Accessibility:**
  - All controls are keyboard reachable with visible focus rings.
  - Visualizations have text alternatives: each beat carries a concise `aria-label`, and each chart has a "View data as table" toggle.
  - Notes live in an `aria-live="polite"` region.
  - Contrast meets WCAG AA (4.5:1 for text, 3:1 for graphical elements).

### 8.9 Methodology page

- The provenance kinds (§3).
- Reference hardware and backends.
- Exact software versions, model revisions and hashes, all read from the published runs.
- One short subsection per experiment (question, method, grid, metrics, caveats).
- "Reproduce it yourself" commands.
- Dataset and model licenses with attribution.

---

## 9. Player engine, Explore and Cinematic modes

### 9.1 Section scripts

Sections are authored as typed TypeScript data plus Svelte scene components:

```ts
// src/lib/content/kv-cache.ts (illustrative)
export const script: SectionScript = {
  id: 'kv-cache',
  title: 'KV-cache',
  beats: [
    {
      id: 'embeddings',
      scene: 'Embeddings',              // Svelte scene component state key
      enter: (tl, s) => { /* add GSAP tweens to timeline tl for this beat */ },
      notes: [
        { id: 'emb-1', anchor: 'emb-matrix', kind: 'info', at: 0.4,
          text: 'Each token ID selects one row of the **embedding matrix**…' },
      ],
      controls: ['tokenPicker'],         // interactive controls available in this beat
      ghost: [ /* scripted control interactions shown in cinematic mode */ ],
      minHoldMs: 1500,
    },
    { id: 'sq-tokenizers', junction: { sideQuest: 'context-length/tokenizers' } },
  ],
};
```

- Each beat's animation is a GSAP timeline segment labelled with the beat ID, so seek, reverse and scrub work at beat granularity.
- A beat's visual end state MUST be reachable **directly** (without playing earlier beats), for deep links and fast navigation.
- Note text supports a Markdown subset (bold, italic, inline code, glossary links `[[kv-cache]]`, and inline KaTeX that is prerendered).

### 9.2 Explore mode (default)

- The visitor moves freely: next/previous beat, the scrubber, jumping to any section or side-quest from the rail, deep links.
- A beat's animation plays at the chosen speed and then **stops at the end state**. Notes stay visible until the visitor moves on.
- Moving to another beat plays it, unless the visitor paused: then the player waits at the start of that beat (with its first note), as in cinematic mode. A beat that has simply finished doesn't count as paused.
- Interactive controls are live. Changing a configuration re-renders the scene in place (animated transition), and charts update from the bundled data.
- Side-quests show as a branch card ("Side-quest: Tokenization methods · 3 min") at their junction. The visitor can open or skip it.

### 9.3 Cinematic mode

Cinematic mode uses the **same interface and scenes** as Explore mode, with these differences:

- **Auto-advance.** Notes are shown one after another. Each note gets max(4 s, words ÷ 150 wpm + 1.5 s to look at the visual), plus 1.5 s per definition card shown with it, and never appears before the previous note's time is over. A beat ends after its animation (plus `minHold`) and its last note, followed by a 1 s pause. All durations are divided by the speed factor.
- **Speed options:** `0.5×`, `0.75×`, `1×` (default), `1.25×`, `1.5×`, `2×`, plus **Custom** (a slider from 0.25× to 3×, step 0.05, with a numeric field). Changing speed applies immediately, through GSAP `timeScale` and rescaled holds.
- **Ghost interactions:** wherever Explore mode offers controls, cinematic mode shows a scripted demo. A pointer-like highlight moves a slider or selector through 2–3 meaningful settings, so the visitor sees the effect of each configuration without having to act.
- **Visitor input:**
  - Pressing play/pause, prev/next or the scrubber keeps cinematic mode and pauses or seeks. Moving to another beat while paused waits at the start of that beat (with its first note), so play runs the whole beat.
  - Touching an interactive control **pauses** playback and shows a "Resume cinematic" button; resuming restores the scripted state of the current beat.
  - A hidden tab (`visibilitychange`) auto-pauses.
- **Target length:** about 18–20 minutes for the main path at 1× (75 beats), and 1–2 minutes for each side-quest. Slower presets (0.75×, 0.5×) and custom speeds are available.
- **Flow:** Intro → Context length → KV-cache → Quantization → Speculative decoding → Batching → Summary. Methodology is not included. Asides (§8.1 beat 8) appear as a collapsed card for one short hold and aren't expanded.

**Designing visuals for both modes:** every beat MUST make sense as a self-running shot (clear focus, notes paced for reading) *and* as a stoppable, explorable state (end state legible on its own, controls discoverable). Scene composition keeps a stable layout across beats, so auto-advance never causes disorienting jumps.

### 9.4 Side-quest windows (cinematic)

- At a side-quest junction, a **non-modal prompt** appears in the notes area: "Side-quest: *Tokenization methods* (3 min). Press **Space** to take it". On touch devices it reads "Tap to take it". A circular countdown ring is shown.
- The window lasts **6 seconds of real time, regardless of playback speed**, because reaction time doesn't scale with speed. Main playback continues during the window (the next beat starts), and the window is not dead time.
- Pressing **Space** (or tapping the prompt) during the window jumps into the side-quest at the current speed. Outside the window, Space toggles play/pause as usual.
- At the end of a side-quest, or on `Esc` or the "Back to main path" button, playback resumes at the junction's following beat.
- When no input arrives, the side-quest is skipped and the prompt fades out.
- Screen readers get the prompt through the live region, with a focusable button.

### 9.5 State and persistence

- A single global store holds: mode, speed, current section/beat, settings and side-quest stack.
- The URL reflects section and beat.
- Explore-mode progress (visited beats) is remembered per browser in `localStorage`, best effort.

---

## 10. Visual design

### 10.1 Principles

- Calm, uncluttered stage: one focal idea per beat, generous whitespace, and at most three emphasis colors visible at once.
- Settings and tools are always **one click away** (top bar and player bar) but visually quiet until hovered or focused.
- Consistent visual vocabulary across sections:
  - tokens are rounded chips;
  - vectors are color strips;
  - matrices are grids;
  - memory is stacked blocks with byte labels;
  - time runs left to right.

### 10.2 Themes and color

- **Light theme:** warm off-white background (no pure white, around `#FAF8F5`) with dark gray-blue text (around `#1F2430`).
- **Dark theme:** deep blue-gray background (no pure black, around `#15181E`) with soft off-white text (around `#E6E3DC`). Both themes keep similar contrast without glare.
- **Categorical palette:** based on Okabe–Ito (blue `#0072B2`, orange `#E69F00`, sky `#56B4E9`, bluish green `#009E73`, vermillion `#D55E00`, reddish purple `#CC79A7`, yellow `#F0E442`), with lightness adjusted per theme for contrast. Red/green pairs are never used for opposites.
- **Semantic mapping (fixed across the site):**
  - accept/good = blue + ✓;
  - reject/waste = vermillion/orange + ✗ or hatching;
  - draft model = orange (sky was too close to blue under CVD simulation);
  - target model = blue;
  - Measured/Computed/Inferred are distinguished by line style and markers (§3).
- **Continuous scales:** *cividis*/*viridis*-type sequential, and a blue–white–orange diverging scale for signed values (embeddings, Q/K/V).
- **Color-blind safety is the default in both themes**, so no separate mode is needed. This is verified by an automated test: simulate protanopia, deuteranopia and tritanopia (for example the Machado 2009 matrices) on every categorical pair actually used together, and require a minimum perceptual distance (CIEDE2000 ΔE ≥ 15 for categorical pairs, plus the contrast ratios in §8.8). If a future visualization can't meet this, a "color-blind mode" toggle MUST be added for both themes.
- All colors are CSS custom properties defined on `:root`, overridden for `[data-theme="dark"]` and `prefers-color-scheme: dark`. Canvas renderers read the tokens from computed styles and re-render on theme change.

---

## 11. Setup and developer experience

### 11.1 Prerequisites

- **Site only:** Node.js LTS (22+). Run `cd site && npm ci && npm run dev`. Committed data means nothing else is needed.
- **Full (experiments):** additionally, **uv** (which installs the pinned Python by itself) and Git. GPU drivers for the desired backend: Vulkan runtime, ROCm, CUDA, or macOS (Metal built in).

### 11.2 One-command bootstrap

`python scripts/bootstrap.py [--site-only] [--backend auto|cpu|vulkan|metal|rocm|cuda] [--torch cpu|auto|<uv torch backend, e.g. cu128, rocm6.4>] [--prepare] [--yes]`

It works the same on Windows, Linux and macOS:

1. Checks prerequisites and prints exact install hints for missing ones.
2. `npm ci` in `site/`.
3. Unless `--site-only`:
   - `uv sync` in `experiments/`, installing the PyTorch variant that matches `--torch`, CPU by default;
   - downloads and unpacks the pinned llama.cpp release asset for the OS/arch/backend into `experiments/.cache/llama.cpp/<backend>/`, checking its hash;
   - runs `llmvis-exp env` to print a backend availability report;
   - optionally runs `llmvis-exp prepare`, which is large and asks first.

A plain `python3` (3.10+) is enough to run `bootstrap.py`, which only uses the standard library. All paths are handled with `pathlib`, with no shell-specific syntax.

### 11.3 VS Code

- `.vscode/extensions.json` recommends: Svelte, ESLint, Prettier, Python, debugpy, Playwright.
- `.vscode/tasks.json` defines: `site: dev` (background task with problem matcher detecting "ready"), `site: test`, `exp: smoke`, `exp: export`.
- `.vscode/launch.json` contains:
  - **"Site: Debug in browser" (the default, first entry, so F5 just works):** `preLaunchTask: site: dev`, then launches Chrome/Edge (`type: chrome` or `msedge`) at `http://localhost:5173` with source maps.
  - "Site: Vitest (current file)".
  - "Experiments: Run experiment (debugpy)": prompts for the experiment name and passes `--smoke` by default.
  - "Experiments: Export data (debugpy)".
  - Compound "Full stack": site debug plus a Python export.
- Python interpreter path setting points to `experiments/.venv`.

---

## 12. Deployment (GitHub Pages)

- `.github/workflows/deploy.yml`: on push to `main` (and manual dispatch), it runs `npm ci`, data schema validation, `npm run build`, then `actions/upload-pages-artifact` + `actions/deploy-pages`.
- The SvelteKit `paths.base` comes from an env variable (`BASE_PATH`, set to `/<repo>` in CI and empty locally). Every internal link and asset uses the base path.
- `static/.nojekyll` is included, and `404.html` comes from the fallback page. Every route is prerendered, so deep links work without SPA hacks.
- `.github/workflows/ci.yml` on pull requests runs: lint, `svelte-check`, Vitest, Playwright smoke (desktop and mobile viewports, both themes), bundle-size check against §7 budgets, Python `ruff` + `pytest`, and `llmvis-exp run all --smoke --backend cpu` (optional/nightly, since it downloads models).

---

## 13. Testing and acceptance criteria

### 13.1 Automated

- **Python:**
  - log/JSON parsers, tested against captured fixtures from the pinned llama.cpp version;
  - statistics;
  - schema validation of results;
  - the NumPy Q8_0/Q4_0 implementation vs. llama.cpp dequantized values;
  - speculative greedy output == target greedy output.
- **Site unit tests:**
  - player engine (beat seek, direct end states, speed scaling, hold computation);
  - side-quest window logic (6 s real time, Space semantics);
  - data transforms;
  - color-blind palette test (§10.2);
  - data files validate against schemas.
- **E2E (Playwright):**
  - navigate every section;
  - deep link to a beat;
  - cinematic run at 3× through one section, entering and leaving one side-quest via Space;
  - theme switch;
  - reduced motion;
  - mobile layout has no horizontal overflow at 360px width.

### 13.2 Acceptance checklist (v1 done)

- [ ] All six content routes plus two side-quests and methodology implemented as specified in §8.
- [ ] Every chart and number shows correct provenance. No Inferred value is styled like a Measured one.
- [ ] Each section ends with a measured latency vs. memory trade-off panel.
- [ ] Cinematic mode plays the whole main path hands-free at all preset speeds and a custom speed. Side-quest windows work with Space and touch.
- [ ] Explore mode: every beat is reachable directly and controls work.
- [ ] Light/dark themes pass contrast and CVD tests.
- [ ] Budgets in §7 met. Lighthouse mobile Performance ≥ 90, Accessibility ≥ 95.
- [ ] `bootstrap.py` works on Windows, Linux and macOS (CPU at minimum; GPU where drivers exist). F5 in VS Code starts site debugging.
- [ ] Published data comes from the reference machine, with CPU and GPU (Vulkan) runs for every llama.cpp experiment.
- [ ] Deployed to GitHub Pages via the workflow.

---

## 14. Implementation plan (suggested milestones)

1. **M1: Experiment harness.**
   - Bootstrap, environment capture, `prepare` (download/convert/quantize/imatrix), llama.cpp wrappers and parsers.
   - Context-length and quantization experiments.
   - Smoke mode and tests.
2. **M2: Remaining experiments.** Internals, KV-cache, speculative (timing and traces), batching (step-cost and workload replay), tokenizers. Full runs on the reference machine.
3. **M3: Data export.** Schemas, export, generated types, methodology content.
4. **M4: Site shell.** SvelteKit static setup, design tokens, themes, layout (desktop/mobile), settings, routing/deep links, provenance badge, chart primitives, glossary popovers.
5. **M5: Player engine.** Beats, GSAP timeline integration, Explore/Cinematic, speeds, ghost interactions, side-quest windows, notes/dimming.
6. **M6: Sections.** In story order: Intro → Context length (+ side-quest, aside) → KV-cache → Quantization (+ side-quest) → Speculative → Batching → Summary.
7. **M7: Polish and ship.** Accessibility pass, performance budgets, cross-browser/mobile QA, CI, GitHub Pages deploy.

---

## 15. Decision log (interpretations of the original prompt)

| Topic in prompt | Decision | Reason |
|---|---|---|
| "small, local model selected beforehand" | Qwen3-1.7B-Base (main), Qwen3-0.6B-Base (draft), Qwen3-4B-Base (second target), Qwen3.5-2B (contrast aside only) | Standard transformer keeps KV/context measurements consistent with the explanations; same-tokenizer family for speculative decoding; Apache-2.0. Qwen3.5's hybrid attention would blur the core KV story, so it is shown only as a contrast (owner's choice) |
| "llama.cpp and/or Transformers" | Both, with roles split (§5.1) | llama.cpp: consistent cross-platform CPU/GPU timing and real INT8/INT4. Transformers: internals, cache on/off, reference algorithms |
| INT8/INT4 | GGUF Q8_0 / Q4_0 (block-wise symmetric RTN), plus Q4_0 with importance matrix | Real integer formats used in practice, measurable on CPU and GPU |
| Quantization side-quest "2 types of processes" | RTN vs. calibrated PTQ (owner's choice) | Both fully measurable locally |
| Trade-off "latency vs. memory" | Plus **quality** (perplexity/KL) where it matters (quantization), as a secondary channel | A quantization trade-off without quality would mislead |
| "annotate anything not measured" | Three provenance kinds: Measured / Computed / Inferred (§3) | Separates exact derivations from estimates |
| Ragged batching | Padding-free packed batching, measured as "dynamic formation without padding" to isolate its effect; continuous = ragged + per-step admission | Makes the four techniques distinct and comparable |
| Padding in a non-padding engine | Emulated with real filler tokens and forced lengths (disclosed) | Reproduces padded compute/memory with one engine |
| GPU on AMD under Windows for PyTorch | Use ROCm PyTorch if installable; otherwise CPU-only Transformers timings + Inferred GPU no-cache curve | llama.cpp (Vulkan) guarantees GPU coverage regardless |
| Site stack | SvelteKit (static) + GSAP + SVG/Canvas + build-time KaTeX | Light, stable, mobile-friendly, maximal animation freedom with timeline control for cinematic mode |
| Custom text tokenization | Presets precomputed + lazy-loaded live tokenizer (owner's choice) | Interactive without hurting initial load |
| Audience | Developers with little ML background (owner's choice) | Sets depth and math level |
| Color blindness | CVD-safe palettes by default in both themes, verified automatically; fallback mode only if a visualization can't comply | Meets the requirement without an extra mode |
| Side-quest window | 6 s real time, non-blocking, Space/tap | "Brief window" without dead time; doesn't scale with speed |
| Cinematic speeds | 0.5–2× presets + custom 0.25–3× | "Set of speed options + custom" |
| Hosting | Fully prerendered static site, base-path aware, Actions deploy | GitHub Pages requirement |
| License | MIT for the code (owner's choice); model/dataset licenses attributed on the methodology page | Owner's choice |
| llama.cpp version | Pinned to release `b12619` (2026-11-21), prebuilt binaries; converter and `gguf-py` from the same source tag, run in an isolated uv environment with llama.cpp's own requirements | Reproducible conversions without constraining the experiments' Transformers version |
| Categorical palette | Okabe–Ito hue families, values tuned per theme by a scripted search: every pair used together keeps CIEDE2000 ΔE ≥ 15 under normal, protan, deutan and tritan simulation, and ≥ 3:1 contrast to the background | The original Okabe–Ito values failed several pairs (e.g. blue vs. green under tritanopia) |
| KV-cache memory in the summary map | Weights + cache tensors (both measured in the same run), not process RSS | On the CPU, process RSS hides the cache's share |
| RTN vs. calibrated demo block | The block where calibration reduced the importance-weighted error most (disclosed on screen), shown with the whole-tensor improvement | A typical block shows almost no difference; the tensor-wide number keeps the example honest |
| Windows drive-letter casing | npm scripts run Vite, Vitest and svelte-kit through `site/scripts/run.mjs`, which normalizes `c:\` to `C:\` | With a lower-case drive letter Vite lost stylesheet links in the build and Vitest found no tests |
