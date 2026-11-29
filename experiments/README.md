# llmvis-exp

Experiment harness for LLM Internals Visualization ([Specification §5](../docs/Specification.md)).

```bash
uv sync                                   # create the environment (pinned by uv.lock)
uv run llmvis-exp env                     # hardware, backends, versions
uv run llmvis-exp prepare                 # models: download (pinned revisions), GGUF conversion, quantization, imatrix
uv run llmvis-exp run <experiment|all> [--backend cpu|gpu|all|vulkan|metal|rocm|cuda] [--smoke] [--reps N]
uv run llmvis-exp report [--include-smoke]
uv run llmvis-exp export [--include-smoke]   # → ../site/src/lib/data/*.json (schema-validated)
uv run pytest -q
```

| Experiment | Engine | Output |
|---|---|---|
| `internals` | Transformers, CPU FP32 | tokens, embeddings, Q/K/V, attention, 2D embedding map |
| `tokenizers` | Transformers tokenizers | the sample texts through five tokenizers |
| `context_length` | llama-bench + llama-completion `-v` | prefill/decode vs. context, KV and recurrent-state buffers, KV-cache quantization |
| `kv_cache` | Transformers greedy loop | per-token latency with and without cache |
| `quantization` | llama-bench, llama-perplexity, gguf-py | speed, memory, perplexity/KL, interval data from real weights |
| `speculative` | llama-server with draft model; Transformers reference | speedup and acceptance vs. k; step traces |
| `batching` | llama-batched-bench; llama-server + async client | step-cost surface; static/dynamic/ragged/continuous replay |

Layout: `configs/` (models with pinned revisions, one YAML per experiment, `smoke:` overrides), `llmvis_exp/`
(package), `results/` (committed raw runs), `tests/` (parsers are tested against output captured from the pinned
llama.cpp release), `.cache/` (git-ignored: models, GGUFs, llama.cpp binaries, datasets, logs).

llama.cpp is pinned to release `b12619`; prebuilt binaries for the current OS and backend are downloaded on first
use. GGUF conversion runs llama.cpp's own `convert_hf_to_gguf.py` in an isolated uv environment with llama.cpp's
requirements.
