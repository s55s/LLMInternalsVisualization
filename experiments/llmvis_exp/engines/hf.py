"""Transformers runner helpers: device selection, model loading, synchronization, memory stats."""

from __future__ import annotations

import time
from contextlib import contextmanager

import psutil

from .. import config


def resolve_device(backend: str) -> str | None:
    """Map a CLI backend ('cpu' | 'gpu' | explicit torch device) to an available torch device."""
    import torch

    if backend == "cpu":
        return "cpu"
    if backend in ("gpu", "cuda", "rocm") and torch.cuda.is_available():
        return "cuda"
    if backend in ("gpu", "mps", "metal") and getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
        return "mps"
    if backend in ("gpu", "xpu") and hasattr(torch, "xpu") and torch.xpu.is_available():
        return "xpu"
    return None


def dtype(name: str):
    import torch

    return {"float32": torch.float32, "float16": torch.float16, "bfloat16": torch.bfloat16}[name]


def load_causal_lm(model_id: str, device: str, dtype_name: str, attn: str | None = None):
    from transformers import AutoModelForCausalLM, AutoTokenizer

    from ..models import download

    path = download(config.model(model_id))
    kwargs = {"dtype": dtype(dtype_name)}
    if attn:
        kwargs["attn_implementation"] = attn
    model = AutoModelForCausalLM.from_pretrained(path, **kwargs).to(device)
    model.eval()
    tok = AutoTokenizer.from_pretrained(path)
    return model, tok


def sync(device: str) -> None:
    import torch

    if device == "cuda":
        torch.cuda.synchronize()
    elif device == "mps":
        torch.mps.synchronize()
    elif device == "xpu":
        torch.xpu.synchronize()


@contextmanager
def timed(device: str):
    sync(device)
    t = {"t0": time.perf_counter()}
    yield t
    sync(device)
    t["seconds"] = time.perf_counter() - t["t0"]


def reset_peak(device: str) -> None:
    import torch

    if device == "cuda":
        torch.cuda.reset_peak_memory_stats()


def peak_bytes(device: str) -> int:
    import torch

    if device == "cuda":
        return int(torch.cuda.max_memory_allocated())
    if device == "mps":
        return int(torch.mps.current_allocated_memory())
    return int(psutil.Process().memory_info().rss)
