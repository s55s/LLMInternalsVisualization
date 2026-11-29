"""Context length (Specification §5.6): prefill time, decode speed and memory vs. context size."""

from __future__ import annotations

from typing import Any

from ..engines import llamacpp
from ..results import Run
from .common import Ctx, bench, bench_records, memory_probe, memory_records, progress

NAME = "context_length"


def run(run: Run, cfg: dict[str, Any], backend: str) -> None:
    ctx = Ctx(backend, cfg)
    contexts = [n for n in cfg["contexts"] if llamacpp.is_gpu(backend) or n <= cfg["max_context_cpu"]]
    n_dec = int(cfg["decode_tokens"])

    jobs = [(m, n) for m in cfg["models"] for n in contexts]
    for i, (m, n) in enumerate(jobs, 1):
        mid, var = m["model"], m["variant"]
        key = {"model": mid, "variant": var, "backend": backend, "n_ctx": n, "contrast": bool(m.get("contrast"))}
        progress(i, len(jobs), f"{mid}/{var} n_ctx={n}")
        tag = f"{NAME}_{backend}_{mid}_{var}_{n}"

        row, fail = bench(ctx, mid, var, p=n, n=0, log=f"{tag}_pp")
        run.extend(bench_records(key, row, fail, "prefill"))

        # Decode n_dec tokens on top of a context that already holds n tokens.
        row, fail = bench(ctx, mid, var, p=0, n=n_dec, d=n, log=f"{tag}_tg")
        run.extend(bench_records(key, row, fail, "decode"))

        mem, fail = memory_probe(ctx, mid, var, n_ctx=n + n_dec, log=f"{tag}_mem")
        run.extend(memory_records(key, mem, fail))

    kq = cfg["kv_quant"]
    kv_contexts = [n for n in kq["contexts"] if llamacpp.is_gpu(backend) or n <= cfg["max_context_cpu"]]
    jobs2 = [(n, t) for n in kv_contexts for t in kq["cache_types"]]
    for i, (n, ctype) in enumerate(jobs2, 1):
        mid, var = kq["model"], kq["variant"]
        key = {"model": mid, "variant": var, "backend": backend, "n_ctx": n, "cache_type": ctype, "kv_quant": True}
        progress(i, len(jobs2), f"KV cache {ctype} n_ctx={n}")
        tag = f"{NAME}_{backend}_kvq_{ctype}_{n}"
        row, fail = bench(ctx, mid, var, p=0, n=n_dec, d=n, ctk=ctype, ctv=ctype, log=f"{tag}_tg")
        run.extend(bench_records(key, row, fail, "decode"))
        mem, fail = memory_probe(ctx, mid, var, n_ctx=n + n_dec, ctk=ctype, ctv=ctype, log=f"{tag}_mem")
        run.extend(memory_records(key, mem, fail))
