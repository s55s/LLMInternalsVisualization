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
- **Built for everyone.** Light and dark themes with color-blind-safe palettes, designed for mobile, and light enough to load fast.

## Planned technology

- **Experiments:** Python (uv), llama.cpp (CPU, Vulkan, Metal, ROCm/CUDA) and Hugging Face Transformers / PyTorch
- **Site:** SvelteKit (static build), GSAP animations, SVG/Canvas rendering, KaTeX for math
- **Hosting:** GitHub Pages
- **Developer experience:** one-command setup on Windows, Linux and macOS, and one-button (F5) debugging in VS Code

## Status

🚧 Early stage. The specification is done and implementation hasn't started yet.

## Documentation

- [Specification](docs/Specification.md): the full, detailed specification. It also serves as the implementation prompt.
- [Specification prompt](docs/Specification%20Prompt.md): the original brief the specification was derived from.
