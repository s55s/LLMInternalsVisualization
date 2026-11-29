"""Quantization (Specification §5.7): memory, speed and quality of weight variants, plus Computed
interval-transformation data from the real weights and the RTN vs. calibrated side-quest data."""

from __future__ import annotations

import re
from typing import Any

import numpy as np

from .. import config, datasets, gguf_io, paths
from ..engines import llamacpp
from ..results import Run
from ..stats import record
from .common import Ctx, bench, bench_records, classify_failure, memory_probe, memory_records, progress

NAME = "quantization"

_PPL_RE = re.compile(r"Final estimate:\s*PPL\s*=\s*([\d.]+)\s*\+/-\s*([\d.]+)")
_PPLQ_RE = re.compile(r"Mean PPL\(Q\)\s*:\s*([\d.]+)\s*±\s*([\d.]+)")
_KLD_RE = re.compile(r"Mean\s+KLD:\s*([\-\d.e]+)\s*±\s*([\-\d.e]+)")
_TOP_RE = re.compile(r"Same top p:\s*([\d.]+)\s*±\s*([\d.]+)\s*%")


def parse_perplexity(text: str) -> dict[str, float]:
    """Parse llama-perplexity output. In --kl-divergence mode PPL is reported as 'Mean PPL(Q)'."""
    out: dict[str, float] = {}
    if (m := _PPLQ_RE.search(text)) or (m := _PPL_RE.search(text)):
        out["ppl"], out["ppl_err"] = float(m[1]), float(m[2])
    if m := _KLD_RE.search(text):
        out["kld"], out["kld_err"] = float(m[1]), float(m[2])
    if m := _TOP_RE.search(text):
        out["same_top_pct"], out["same_top_err"] = float(m[1]), float(m[2])
    return out


def run(run: Run, cfg: dict[str, Any], backend: str) -> None:
    ctx = Ctx(backend, cfg)
    mid = cfg["model"]
    spec = config.model(mid)
    variants = [v for v in cfg["variants"] if spec.gguf_path(v).exists()]
    missing = sorted(set(cfg["variants"]) - set(variants))
    if missing:
        print(f"  skipping missing variants (run `llmvis-exp prepare`): {missing}")

    for i, var in enumerate(variants, 1):
        key = {"model": mid, "variant": var, "backend": backend}
        progress(i, len(variants), f"{mid}/{var}")
        tag = f"{NAME}_{backend}_{var}"
        run.add(record(key, "file_bytes", "bytes", [spec.gguf_path(var).stat().st_size]))

        row, fail = bench(ctx, mid, var, p=int(cfg["prefill_tokens"]), n=0, log=f"{tag}_pp")
        run.extend(bench_records(key, row, fail, "prefill"))
        for d in cfg["decode_depths"]:
            row, fail = bench(ctx, mid, var, p=0, n=int(cfg["decode_tokens"]), d=int(d), log=f"{tag}_tg{d}")
            run.extend(bench_records({**key, "depth": int(d)}, row, fail, "decode"))
        mem, fail = memory_probe(ctx, mid, var, n_ctx=int(cfg["memory_ctx"]), log=f"{tag}_mem")
        run.extend(memory_records({**key, "n_ctx": int(cfg["memory_ctx"])}, mem, fail))


def run_quality(run: Run, cfg: dict[str, Any], backend: str) -> None:
    """Perplexity and KL divergence vs. f16 on WikiText-2 test. Hardware-independent within noise."""
    ctx = Ctx(backend, cfg)
    mid = cfg["model"]
    spec = config.model(mid)
    q = cfg["quality"]
    text = datasets.eval_text_file()
    base_logits = paths.CACHE / "kld" / f"{mid}-f16-c{q['ctx']}-n{q['chunks']}.logits"
    base_logits.parent.mkdir(parents=True, exist_ok=True)
    common = ["-f", str(text), "-c", str(q["ctx"]), "--chunks", str(q["chunks"]), "-fit", "off", *ctx.common_args()]

    # 1) save the f16 reference logits once
    if not base_logits.exists():
        res = llamacpp.run("llama-perplexity", backend,
                           ["-m", str(spec.gguf_path("f16")), "--kl-divergence-base", str(base_logits), *common],
                           timeout=ctx.timeout, log_name=f"{NAME}_quality_base")
        if not res.ok:
            status, msg = classify_failure(res)
            run.add(record({"model": mid, "variant": "f16", "backend": backend}, "perplexity", "ppl", [],
                           status=status, message=msg))
            return

    # 2) score every variant (f16 included, KL = 0) against the same logits, so PPL is computed identically
    variants = [v for v in cfg["variants"] if spec.gguf_path(v).exists()]
    for i, var in enumerate(variants, 1):
        progress(i, len(variants), f"quality {var}")
        key = {"model": mid, "variant": var, "backend": backend, "ctx": q["ctx"], "chunks": q["chunks"]}
        args = ["-m", str(spec.gguf_path(var)), "--kl-divergence-base", str(base_logits), "--kl-divergence", *common]
        res = llamacpp.run("llama-perplexity", backend, args, timeout=ctx.timeout, log_name=f"{NAME}_quality_{var}")
        if not res.ok:
            status, msg = classify_failure(res)
            run.add(record(key, "perplexity", "ppl", [], status=status, message=msg))
            continue
        vals = parse_perplexity(res.text)
        if "ppl" in vals:
            run.add(record(key, "perplexity", "ppl", [vals["ppl"]], stderr=vals.get("ppl_err")))
        if "kld" in vals:
            run.add(record(key, "kl_divergence", "nats", [vals["kld"]], stderr=vals.get("kld_err")))
        if "same_top_pct" in vals:
            run.add(record(key, "same_top_token", "%", [vals["same_top_pct"]], stderr=vals.get("same_top_err")))
        if "ppl" not in vals:
            run.add(record(key, "perplexity", "ppl", [], status="error", message=res.text[-1500:]))


# --------------------------------------------------------------------------- Computed interval data


def _pick_blocks(w: np.ndarray) -> dict[str, tuple[int, int]]:
    """Choose a 'typical' block and an 'outlier' block (row, block index) deterministically."""
    rows, cols = w.shape
    blocks = w[:, : cols - cols % gguf_io.QK].reshape(rows, -1, gguf_io.QK)
    amax = np.abs(blocks).max(axis=2)
    rms = np.sqrt((blocks ** 2).mean(axis=2)) + 1e-12
    med = np.median(amax)
    typical = np.unravel_index(np.argmin(np.abs(amax - med) + 1e3 * (amax / rms > 3.0)), amax.shape)
    outlier = np.unravel_index(np.argmax(amax / rms), amax.shape)
    return {"typical": (int(typical[0]), int(typical[1])), "outlier": (int(outlier[0]), int(outlier[1]))}


def _hist(x: np.ndarray, bins: int, lim: float) -> dict[str, list[float]]:
    counts, edges = np.histogram(x, bins=bins, range=(-lim, lim))
    return {"edges": [round(float(e), 6) for e in edges], "counts": counts.astype(int).tolist()}


def interval_artifact(cfg: dict[str, Any]) -> dict[str, Any]:
    mid = cfg["model"]
    spec = config.model(mid)
    tname = cfg["interval"]["tensor"]
    w16, t16 = gguf_io.read_tensor(spec.gguf_path("f16"), tname)
    picks = _pick_blocks(w16)
    tensor_amax = float(np.abs(w16).max())

    stored: dict[str, np.ndarray] = {}
    stored_types: dict[str, str] = {}
    for var in ("q8_0", "q4_0", "q4_0-imat"):
        p = spec.gguf_path(var)
        if p.exists():
            stored[var], stored_types[var] = gguf_io.read_tensor(p, tname)

    imat = None
    imat_path = paths.GGUF / mid / "imatrix.gguf"
    if imat_path.exists():
        try:
            imat = gguf_io.read_imatrix(imat_path, tname)
        except KeyError:
            imat = None

    def r6(a: np.ndarray) -> list[float]:
        return [round(float(v), 6) for v in a]

    # Side-quest demo block: where calibration reduced the importance-weighted error the most (relative),
    # among blocks with above-median error. Disclosed as such on the site; tensor-wide stats are shown too.
    if imat is not None and "q4_0" in stored and "q4_0-imat" in stored:
        rows, cols = w16.shape
        nb = cols // gguf_io.QK
        imp_b = imat[: nb * gguf_io.QK].reshape(1, nb, gguf_io.QK)
        def werr(m: np.ndarray) -> np.ndarray:
            e = (m[:, : nb * gguf_io.QK] - w16[:, : nb * gguf_io.QK]).reshape(rows, nb, gguf_io.QK)
            return (imp_b * e ** 2).sum(axis=2)
        w_rtn, w_cal = werr(stored["q4_0"]), werr(stored["q4_0-imat"])
        gain = np.where(w_rtn > np.median(w_rtn), (w_rtn - w_cal) / np.maximum(w_rtn, 1e-30), -np.inf)
        r, b = np.unravel_index(int(np.argmax(gain)), gain.shape)
        picks["calibration"] = (int(r), int(b))

    blocks_out: dict[str, Any] = {}
    for label, (row, b) in picks.items():
        sl = slice(b * gguf_io.QK, (b + 1) * gguf_io.QK)
        x = w16[row, sl]
        q8, d8, deq8 = gguf_io.quantize_q8_0(x)
        q4, d4, deq4 = gguf_io.quantize_q4_0(x)
        pt8_q, pt8_d, pt8 = gguf_io.quantize_symmetric(x, 8, tensor_amax)
        pt4_q, pt4_d, pt4 = gguf_io.quantize_symmetric(x, 4, tensor_amax)
        entry: dict[str, Any] = {
            "row": row, "block": b, "values": r6(x),
            "int8": {"q": q8.tolist(), "scale": d8, "dequant": r6(deq8)},
            "int4": {"q": q4.tolist(), "scale": d4, "dequant": r6(deq4)},
            "per_tensor_int8": {"q": pt8_q.tolist(), "scale": pt8_d, "dequant": r6(pt8)},
            "per_tensor_int4": {"q": pt4_q.tolist(), "scale": pt4_d, "dequant": r6(pt4)},
        }
        # Values actually stored by llama-quantize (dequantized), to validate and for the side-quest.
        for var, mat in stored.items():
            entry.setdefault("stored", {})[var] = r6(mat[row, sl])
        if imat is not None:
            entry["importance"] = r6(imat[sl])
            if "q4_0" in stored and "q4_0-imat" in stored:
                e_rtn = stored["q4_0"][row, sl] - x
                e_cal = stored["q4_0-imat"][row, sl] - x
                wts = imat[sl]
                entry["weighted_error"] = {
                    "rtn": float(np.sum(wts * e_rtn ** 2)), "calibrated": float(np.sum(wts * e_cal ** 2)),
                    "rtn_raw": float(np.sum(e_rtn ** 2)), "calibrated_raw": float(np.sum(e_cal ** 2)),
                }
        blocks_out[label] = entry

    bins = int(cfg["interval"]["n_hist_bins"])
    lim = float(np.percentile(np.abs(w16), 99.9))
    hists = {"f16": _hist(w16, bins, lim)}
    for var, mat in stored.items():
        hists[var] = _hist(mat, bins, lim)

    # Whole-tensor error statistics (Computed from the real artifacts).
    tensor_err: dict[str, Any] = {}
    for var, mat in stored.items():
        e = mat - w16
        rec = {"rmse": float(np.sqrt(np.mean(e ** 2)))}
        if imat is not None:
            rec["importance_weighted_mse"] = float(np.mean(imat[None, :] * e ** 2))
        tensor_err[var] = rec

    return {
        "model": mid, "tensor": tname, "shape": list(w16.shape), "source_type": t16, "stored_types": stored_types,
        "tensor_absmax": tensor_amax, "blocks": blocks_out, "histograms": hists, "tensor_error": tensor_err,
        "provenance": "computed",
    }
