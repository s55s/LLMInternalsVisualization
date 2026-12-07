# LLM Internals Visualization

**A visual, measured guide to what happens inside a large language model during inference.**

> Homework project for the MSc course **AI in Practice**.

## What this is

An interactive, animated web tutorial that builds intuition for five core LLM inference techniques. For each one it shows the **latency vs. memory trade-off**:

| Topic | What the tutorial shows |
|---|---|
| **Context length** | How text becomes tokens, why modern models use subword tokenization, and what a growing context costs in compute and memory. *Side-quest:* common tokenization methods (BPE, WordPiece, Unigram, byte-level) |
| **KV-cache** | From token embeddings to Q/K/V projections and attention, then how caching keys and values avoids recomputation and what that cache costs in memory |
| **Quantization (INT8 / INT4)** | Mapping continuous number intervals onto integer grids, block-wise scaling, and how computation changes with quantized weights. *Side-quest:* round-to-nearest vs. calibrated post-training quantization |
| **Speculative decoding** | A small draft model guesses, the large target model verifies, step by step, through each outcome: full acceptance, partial acceptance, immediate rejection and probabilistic acceptance |
| **Batching** | Static, dynamic, ragged and continuous batching, replayed from recorded request schedules |

## What makes it different

- **Measured, not made up.** The charts use data from repeatable offline experiments with small local models (the Qwen3 family, with Qwen3.5 as a contrast example), run on CPU and GPU with [llama.cpp](https://github.com/ggml-org/llama.cpp) and [Hugging Face Transformers](https://github.com/huggingface/transformers).
- **Every number shows where it came from.** Each value is labelled *Measured* (observed in an experiment), *Computed* (an exact formula or model config) or *Inferred* (an estimate or extrapolation, for example to larger models).
- **Two ways to watch.** *Explore* mode lets you move freely and try different configurations. *Cinematic* mode is a hands-free guided tour with adjustable speed; press **Space** during a short window to take an optional side-quest.
- **Accessible and light.** Light and dark themes with color-blind-safe palettes (checked by an automated test), and light enough to load fast.
- **Best on a larger screen.** The site works on phones, but it is designed around a desktop or laptop window; the phone layout still needs some refinement.

## Quick start

**Just the website** (needs [Node.js](https://nodejs.org/) 22+; the measured data is committed):

```bash
cd site
npm ci
npm run dev          # http://localhost:5173
```

In VS Code, press **F5** ("Site: Debug in browser").

On Windows, PowerShell may refuse to run `npm` ("running scripts is disabled on this system"). F5 is not affected, because the workspace runs its tasks in Command Prompt. In a terminal, use Command Prompt or type `npm.cmd` instead of `npm`, or allow local scripts once with `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

`npm ci` is for a fresh checkout: it first deletes `node_modules` entirely. On Windows that fails halfway if a program is still running from that folder, typically the dev server or VS Code's Svelte extension (its language server keeps `esbuild.exe` open). To update an existing install, use `npm install` instead, or close VS Code and stop the dev server before running `npm ci`.

**Everything, including the experiments** (also needs [uv](https://docs.astral.sh/uv/)):

```bash
python scripts/bootstrap.py             # Windows, Linux or macOS
cd experiments
uv run llmvis-exp env                   # what hardware and backends were found
uv run llmvis-exp prepare               # download, convert and quantize models (~30 GB)
uv run llmvis-exp run all --smoke       # quick check (minutes)
uv run llmvis-exp run all --backend all # full measurements (hours)
uv run llmvis-exp export                # write the site's data files
```

## Repository layout

| Path | Contents |
|---|---|
| [`docs/`](docs/) | [Specification](docs/Specification.md) (also the implementation prompt) and the original brief |
| [`experiments/`](experiments/) | Python harness: model preparation, the seven experiments, raw results (`results/`), export to the site |
| [`schemas/`](schemas/) | JSON Schemas for raw results and site data (validated on both sides) |
| [`site/`](site/) | SvelteKit static site: player engine, scenes, charts, content |
| [`scripts/bootstrap.py`](scripts/bootstrap.py) | One-command setup |

## Status

- **Done:** experiment harness (all experiments, tested), data export, the full site (all sections and side-quests, Explore and Cinematic modes, themes, accessibility), tests, and CI and GitHub Pages workflows (not yet run on GitHub).
- **Data:** the committed numbers come from the full measurement run on the reference machine (Ryzen 5 9600X, RX 9070 XT), on both CPU and GPU (Vulkan). The earlier smoke-run results stay in `experiments/results/`; the export always prefers full runs.

## License

Code: [MIT](LICENSE). Models, datasets and tokenizers keep their own licenses (listed on the site's “About the data” page).
