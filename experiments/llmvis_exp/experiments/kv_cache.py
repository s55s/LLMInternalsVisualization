"""KV-cache on/off (Specification §5.5), measured with an explicit greedy decoding loop in Transformers.

With cache:    each step feeds ONE new token and reuses past keys/values.
Without cache: each step feeds the WHOLE sequence again (recomputing every K and V).
"""

from __future__ import annotations

from typing import Any

from .. import datasets
from ..engines import hf
from ..results import Run
from ..stats import record
from .common import progress

NAME = "kv_cache"


def _cache_nbytes(past) -> int:
    """Bytes held by a Transformers cache object (sum of key/value tensors)."""
    total = 0
    layers = getattr(past, "layers", None)
    if layers is not None:
        for layer in layers:
            for name in ("keys", "values"):
                t = getattr(layer, name, None)
                if t is not None and hasattr(t, "numel"):
                    total += t.numel() * t.element_size()
        return total
    for k, v in past:  # legacy tuple format
        total += k.numel() * k.element_size() + v.numel() * v.element_size()
    return total


def generate(model, ids, n_new: int, use_cache: bool, device: str) -> tuple[list[float], float, int, int]:
    """Greedy-generate n_new tokens. Returns (per-token seconds, ttft seconds, cache bytes, peak bytes)."""
    import torch

    hf.reset_peak(device)
    times: list[float] = []
    cache_bytes = 0
    with torch.no_grad():
        with hf.timed(device) as t:
            out = model(input_ids=ids, use_cache=use_cache)
        ttft = t["seconds"]
        past = out.past_key_values if use_cache else None
        nxt = out.logits[:, -1:].argmax(-1)
        seq = torch.cat([ids, nxt], dim=1)
        for _ in range(n_new - 1):
            with hf.timed(device) as t:
                if use_cache:
                    out = model(input_ids=nxt, past_key_values=past, use_cache=True)
                    past = out.past_key_values
                else:
                    out = model(input_ids=seq, use_cache=False)
            times.append(t["seconds"])
            nxt = out.logits[:, -1:].argmax(-1)
            seq = torch.cat([seq, nxt], dim=1)
        if use_cache and past is not None:
            cache_bytes = _cache_nbytes(past)
    return times, ttft, cache_bytes, hf.peak_bytes(device)


def run(run: Run, cfg: dict[str, Any], backend: str) -> None:
    import torch

    device = hf.resolve_device(backend)
    if device is None:
        run.add(record({"backend": backend}, "per_token_s", "s", [], status="skipped",
                       message=f"no PyTorch device available for backend '{backend}'"))
        return
    dname = cfg["dtype_cpu"] if device == "cpu" else cfg["dtype_gpu"]
    model, tok = hf.load_causal_lm(cfg["model"], device, dname)
    weights = sum(p.numel() * p.element_size() for p in model.parameters())
    run.add(record({"model": cfg["model"], "device": device, "dtype": dname}, "weights_bytes", "bytes", [weights]))
    corpus = tok(datasets.wikitext_text("test")[:200_000]).input_ids

    n_new = int(cfg["gen_tokens"])
    reps, warm = int(cfg["protocol"]["reps"]), int(cfg["protocol"]["warmup"])
    jobs = [(L, c) for L in cfg["prompt_lengths"] for c in (True, False)]
    for i, (L, use_cache) in enumerate(jobs, 1):
        key = {"model": cfg["model"], "device": device, "dtype": dname, "prompt_len": L, "use_cache": use_cache,
               "gen_tokens": n_new}
        if not use_cache and device == "cpu" and int(cfg["nocache_max_prompt_cpu"]) < L:
            run.add(record(key, "per_token_s", "s", [], status="skipped", message="no-cache CPU cap"))
            continue
        progress(i, len(jobs), f"prompt={L} cache={'on' if use_cache else 'off'} on {device}/{dname}")
        ids = torch.tensor([corpus[:L]], device=device)
        n_reps = reps if use_cache else int(cfg["nocache_reps"])
        for _ in range(warm):
            generate(model, ids, min(4, n_new), use_cache, device)
        per_pos: list[list[float]] = []
        ttfts, totals, peaks = [], [], []
        cache_bytes = 0
        for _ in range(n_reps):
            times, ttft, cb, peak = generate(model, ids, n_new, use_cache, device)
            per_pos.append(times)
            ttfts.append(ttft)
            totals.append(ttft + sum(times))
            peaks.append(peak)
            cache_bytes = cb
        # Median latency per generated position (index 0 = second generated token).
        import numpy as np

        med = np.median(np.asarray(per_pos), axis=0).tolist() if per_pos and per_pos[0] else []
        run.add(record(key, "per_token_s", "s", [x for row in per_pos for x in row],
                       per_position_median=[round(x, 6) for x in med]))
        run.add(record(key, "ttft_s", "s", ttfts))
        run.add(record(key, "total_s", "s", totals))
        run.add(record(key, "peak_bytes", "bytes", peaks, memory_kind="cuda_allocated" if device == "cuda" else "process_rss"))
        if use_cache:
            run.add(record(key, "cache_bytes", "bytes", [cache_bytes]))
