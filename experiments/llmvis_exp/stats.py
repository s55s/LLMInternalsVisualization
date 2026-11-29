"""Repetition, warm-up and summary statistics (Specification §5.3 items 5 and 9)."""

from __future__ import annotations

import time
from collections.abc import Callable, Sequence
from typing import Any

import numpy as np


def summarize(samples: Sequence[float]) -> dict[str, float] | None:
    vals = np.asarray([s for s in samples if s is not None], dtype=float)
    if vals.size == 0:
        return None
    p25, med, p75 = np.percentile(vals, [25, 50, 75])
    return {
        "median": float(med),
        "p25": float(p25),
        "p75": float(p75),
        "min": float(vals.min()),
        "max": float(vals.max()),
        "n": int(vals.size),
    }


def record(config: dict[str, Any], metric: str, unit: str, samples: Sequence[float] | None,
           status: str = "ok", message: str | None = None, **extra: Any) -> dict[str, Any]:
    """Build one result record (schemas/result.schema.json#/$defs/record)."""
    samples = list(samples or [])
    rec: dict[str, Any] = {
        "config": config,
        "metric": metric,
        "unit": unit,
        "status": status,
        "samples": [float(s) for s in samples],
        "summary": summarize(samples) if status == "ok" else None,
    }
    if message:
        rec["message"] = message[-2000:]
    rec.update(extra)
    return rec


def repeat(fn: Callable[[], float | dict[str, float]], reps: int, warmup: int) -> list:
    """Call fn warmup+reps times, discard warm-ups, return the measured results."""
    for _ in range(warmup):
        fn()
    return [fn() for _ in range(reps)]


class Timer:
    def __enter__(self) -> Timer:
        self.t0 = time.perf_counter()
        return self

    def __exit__(self, *exc: object) -> None:
        self.seconds = time.perf_counter() - self.t0
