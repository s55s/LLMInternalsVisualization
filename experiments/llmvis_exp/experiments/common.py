"""Helpers shared by the llama.cpp-based experiments."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

from .. import config, env
from ..engines import llamacpp
from ..stats import record

OOM_PATTERNS = re.compile(
    r"out of memory|failed to allocate|ErrorOutOfDeviceMemory|cudaMalloc failed|hipMalloc failed|"
    r"unable to allocate|not enough memory|vk::Device::allocateMemory",
    re.I,
)


def classify_failure(res: llamacpp.RunResult) -> tuple[str, str]:
    if res.timed_out:
        return "timeout", f"timed out after {res.seconds:.0f}s"
    tail = res.text[-3000:]
    if OOM_PATTERNS.search(res.text):
        return "oom", tail
    return "error", tail


@dataclass
class Ctx:
    """Resolved per-run settings."""
    backend: str
    cfg: dict[str, Any]

    @property
    def reps(self) -> int:
        return int(self.cfg["protocol"]["reps"])

    @property
    def threads(self) -> int:
        return int(self.cfg.get("threads") or env.default_threads())

    @property
    def flash_attn(self) -> str:
        return str(self.cfg.get("flash_attn", "on"))

    @property
    def timeout(self) -> float:
        return float(self.cfg.get("timeout_s", 3600))

    def common_args(self) -> list[str]:
        return ["-t", str(self.threads), *llamacpp.offload_args(self.backend), "-fa", self.flash_attn]


def bench(ctx: Ctx, model_id: str, variant: str, *, p: int = 0, n: int = 0, d: int = 0,
          ctk: str = "f16", ctv: str = "f16", ub: int | None = None, log: str) -> tuple[dict | None, tuple[str, str] | None]:
    """One llama-bench test. Returns (bench_record, None) or (None, (status, message))."""
    gguf = config.model(model_id).gguf_path(variant)
    args = ["-m", str(gguf), "-o", "json", "-r", str(ctx.reps), "-p", str(p), "-n", str(n), "-d", str(d),
            "-ctk", ctk, "-ctv", ctv, "-t", str(ctx.threads), "-fa", ctx.flash_attn]
    args += ["-ngl", "999" if llamacpp.is_gpu(ctx.backend) else "0"]
    if llamacpp.host()[0] == "macos" and not llamacpp.is_gpu(ctx.backend):
        args += ["-dev", "none"]
    if ub:
        args += ["-ub", str(ub)]
    res = llamacpp.run("llama-bench", ctx.backend, args, timeout=ctx.timeout, log_name=log)
    if not res.ok:
        return None, classify_failure(res)
    try:
        rows = llamacpp.parse_bench_json(res.stdout)
    except ValueError as e:
        return None, ("error", f"{e}: {res.text[-1500:]}")
    if not rows:
        return None, ("error", "llama-bench returned no rows")
    return rows[0], None


def memory_probe(ctx: Ctx, model_id: str, variant: str, n_ctx: int, ctk: str = "f16", ctv: str = "f16",
                 log: str = "probe") -> tuple[dict | None, tuple[str, str] | None]:
    """Create a context of n_ctx tokens, decode one token, report llama.cpp buffers + peak RSS."""
    gguf = config.model(model_id).gguf_path(variant)
    args = ["-m", str(gguf), "-c", str(n_ctx), "-n", "4", "-p", "The", "--temp", "0", "-ctk", ctk, "-ctv", ctv,
            "-no-cnv", "--no-warmup", "-fit", "off", "-b", "512", "-v", *ctx.common_args()]
    res = llamacpp.run("llama-completion", ctx.backend, args, timeout=ctx.timeout, log_name=log)
    if not res.ok:
        return None, classify_failure(res)
    mem = llamacpp.parse_memory(res.text).as_dict()
    mem["peak_rss_bytes"] = res.peak_rss_bytes
    return mem, None


def bench_records(cfg_key: dict[str, Any], row: dict | None, failure: tuple[str, str] | None,
                  kind: str) -> list[dict[str, Any]]:
    """Convert a llama-bench row into tokens/s and ms records (kind = 'prefill' | 'decode')."""
    if row is None:
        status, msg = failure or ("error", "unknown")
        return [record(cfg_key, f"{kind}_tps", "tokens/s", [], status=status, message=msg)]
    tps = [float(x) for x in row.get("samples_ts", [])] or [float(row["avg_ts"])]
    ns = [float(x) for x in row.get("samples_ns", [])] or [float(row["avg_ns"])]
    n_tok = row["n_prompt"] if kind == "prefill" else row["n_gen"]
    recs = [record(cfg_key, f"{kind}_tps", "tokens/s", tps)]
    if kind == "prefill":
        recs.append(record(cfg_key, "prefill_ms", "ms", [x / 1e6 for x in ns]))
    else:
        recs.append(record(cfg_key, "decode_ms_per_token", "ms", [x / 1e6 / max(1, n_tok) for x in ns]))
    return recs


def memory_records(cfg_key: dict[str, Any], mem: dict | None, failure: tuple[str, str] | None) -> list[dict]:
    if mem is None:
        status, msg = failure or ("error", "unknown")
        return [record(cfg_key, "kv_bytes", "bytes", [], status=status, message=msg)]
    out = []
    for key in ("weights_bytes", "kv_bytes", "recurrent_state_bytes", "compute_bytes", "peak_rss_bytes"):
        val = mem.get(key)
        if val:
            out.append(record(cfg_key, key, "bytes", [val]))
    return out


def progress(i: int, n: int, label: str) -> None:
    print(f"  [{i}/{n}] {label}", flush=True)
