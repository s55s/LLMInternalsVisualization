"""Results → site data (Specification §6.2).

Picks the latest non-smoke run per (experiment, part, backend) — or a smoke run if --include-smoke and
nothing else exists — and writes compact, schema-versioned JSON files to site/src/lib/data/.
"""

from __future__ import annotations

import json
import shutil
from collections import defaultdict
from functools import cache
from typing import Any

import jsonschema
import numpy as np

from . import config, paths, results

SITE_SCHEMA_VERSION = 1


# --------------------------------------------------------------------------- selection


def select_runs(experiment: str, include_smoke: bool) -> dict[tuple[str, str], dict]:
    """Latest run per (part, backend). Full runs beat smoke runs regardless of age."""
    best: dict[tuple[str, str], dict] = {}
    for p in results.list_runs(experiment):
        doc = results.load(p)
        if doc.get("smoke") and not include_smoke:
            continue
        key = (doc["parameters"].get("part", "main"), doc["backend"])
        cur = best.get(key)
        if cur is None or (cur.get("smoke") and not doc.get("smoke")) or (
                bool(cur.get("smoke")) == bool(doc.get("smoke")) and doc["run_id"] > cur["run_id"]):
            best[key] = doc
    return best


def run_ref(doc: dict) -> dict[str, Any]:
    e = doc["environment"]
    return {
        "run_id": doc["run_id"], "experiment": doc["experiment"], "part": doc["parameters"].get("part", "main"),
        "backend": doc["backend"], "date": e["timestamp"][:10], "smoke": bool(doc.get("smoke")),
        "hardware": hardware_line(e, doc["backend"]),
    }


def hardware_line(e: dict, backend: str) -> str:
    if backend in ("cpu",):
        return f"{e['cpu']['name']} ({e['cpu']['physical_cores']} cores), CPU"
    for b, info in e.get("llama_cpp", {}).get("backends", {}).items():
        if b == backend and info.get("devices"):
            return f"{info['devices'][0]['name']}, {backend.capitalize()}"
    t = e.get("torch", {})
    if backend == "gpu" and t.get("cuda_device"):
        return f"{t['cuda_device']}, {t.get('gpu_runtime', 'GPU')}"
    return backend


# --------------------------------------------------------------------------- helpers


def stat(rec: dict | None) -> dict[str, Any]:
    if rec is None:
        return {"status": "missing"}
    if rec["status"] != "ok" or not rec.get("summary"):
        out = {"status": rec["status"]}
        if rec.get("message"):
            out["msg"] = rec["message"].strip().splitlines()[-1][:200] if rec["message"].strip() else ""
        return out
    s = rec["summary"]
    out = {"m": _r(s["median"]), "lo": _r(s["p25"]), "hi": _r(s["p75"]), "n": s["n"]}
    if rec.get("p95") is not None:
        out["p95"] = _r(rec["p95"])
    return out


def pooled(recs: list[dict]) -> dict[str, Any]:
    ok = [r for r in recs if r["status"] == "ok" and r["samples"]]
    if not ok:
        return stat(recs[0] if recs else None)
    s = np.concatenate([np.asarray(r["samples"], dtype=float) for r in ok])
    p25, m, p75 = np.percentile(s, [25, 50, 75])
    return {"m": _r(m), "lo": _r(p25), "hi": _r(p75), "n": int(s.size)}


def scalar(rec: dict | None) -> float | None:
    if rec is None or rec["status"] != "ok" or not rec.get("summary"):
        return None
    return _r(rec["summary"]["median"])


def _r(x: float, nd: int = 6) -> float:
    return float(f"{float(x):.{nd}g}")


def index(doc: dict) -> dict[tuple, dict]:
    """Index records by (frozen config, metric)."""
    out = {}
    for r in doc["records"]:
        out[(json.dumps(r["config"], sort_keys=True), r["metric"])] = r
    return out


def find(doc: dict, metric: str, **cfg: Any) -> dict | None:
    for r in doc["records"]:
        if r["metric"] == metric and all(r["config"].get(k) == v for k, v in cfg.items()):
            return r
    return None


def find_all(doc: dict, metric: str, **cfg: Any) -> list[dict]:
    return [r for r in doc["records"] if r["metric"] == metric and all(r["config"].get(k) == v for k, v in cfg.items())]


# --------------------------------------------------------------------------- per experiment


def export_context_length(runs: dict) -> dict:
    out: dict[str, Any] = {"backends": {}}
    for (_part, backend), doc in runs.items():
        cfg = doc["parameters"]
        series = []
        for m in cfg["models"]:
            pts = []
            for n in sorted({r["config"]["n_ctx"] for r in doc["records"]
                             if r["config"].get("model") == m["model"] and r["config"].get("variant") == m["variant"]
                             and not r["config"].get("kv_quant")}):
                q = {"model": m["model"], "variant": m["variant"], "n_ctx": n}
                pts.append({
                    "n_ctx": n,
                    "prefill_ms": stat(find(doc, "prefill_ms", **q)),
                    "prefill_tps": stat(find(doc, "prefill_tps", **q)),
                    "decode_ms": stat(find(doc, "decode_ms_per_token", **q)),
                    "decode_tps": stat(find(doc, "decode_tps", **q)),
                    "kv_bytes": scalar(find(doc, "kv_bytes", **q)),
                    "rs_bytes": scalar(find(doc, "recurrent_state_bytes", **q)),
                    "weights_bytes": scalar(find(doc, "weights_bytes", **q)),
                    "compute_bytes": scalar(find(doc, "compute_bytes", **q)),
                    "peak_rss_bytes": scalar(find(doc, "peak_rss_bytes", **q)),
                })
            series.append({"model": m["model"], "variant": m["variant"], "contrast": bool(m.get("contrast")), "points": pts})
        kvq = []
        for r in doc["records"]:
            if r["config"].get("kv_quant") and r["metric"] == "decode_tps":
                c = r["config"]
                q = {"kv_quant": True, "n_ctx": c["n_ctx"], "cache_type": c["cache_type"]}
                kvq.append({"n_ctx": c["n_ctx"], "cache_type": c["cache_type"], "decode_tps": stat(r),
                            "decode_ms": stat(find(doc, "decode_ms_per_token", **q)),
                            "kv_bytes": scalar(find(doc, "kv_bytes", **q))})
        out["backends"][backend] = {"series": series, "kv_quant": kvq, "decode_tokens": cfg["decode_tokens"]}
    return out


def export_kv_cache(runs: dict) -> dict:
    out: dict[str, Any] = {"devices": {}}
    for (_part, _backend), doc in runs.items():
        pts = []
        device, dtype, weights = None, None, None
        for r in doc["records"]:
            c = r["config"]
            if r["metric"] == "weights_bytes":
                weights, device, dtype = scalar(r), c["device"], c["dtype"]
            if r["metric"] != "per_token_s":
                continue
            device, dtype = c.get("device", device), c.get("dtype", dtype)
            q = {"prompt_len": c["prompt_len"], "use_cache": c["use_cache"]}
            per_tok = r.get("per_position_median") or []
            pts.append({
                "prompt_len": c["prompt_len"], "use_cache": c["use_cache"], "status": r["status"],
                "per_token_ms": [_r(x * 1000, 4) for x in per_tok],
                "per_token_ms_stat": _scale(stat(r), 1000),
                "ttft_ms": _scale(stat(find(doc, "ttft_s", **q)), 1000),
                "total_s": stat(find(doc, "total_s", **q)),
                "peak_bytes": scalar(find(doc, "peak_bytes", **q)),
                "cache_bytes": scalar(find(doc, "cache_bytes", **q)),
            })
        if device:
            out["devices"][device] = {"dtype": dtype, "weights_bytes": weights, "points": pts,
                                      "gen_tokens": doc["parameters"]["gen_tokens"]}
    return out


def _scale(s: dict, f: float) -> dict:
    if "m" not in s:
        return s
    return {**s, **{k: _r(s[k] * f) for k in ("m", "lo", "hi", "p95") if k in s}}


def export_quantization(runs: dict) -> dict:
    out: dict[str, Any] = {"backends": {}, "quality": None, "interval": None}
    for (part, backend), doc in runs.items():
        if part == "quality":
            qv = []
            for var in doc["parameters"]["variants"]:
                ppl = find(doc, "perplexity", variant=var)
                if ppl is None:
                    continue
                kld = find(doc, "kl_divergence", variant=var)
                top = find(doc, "same_top_token", variant=var)
                qv.append({"variant": var, "ppl": scalar(ppl), "ppl_err": ppl.get("stderr"),
                           "kld": scalar(kld), "kld_err": kld.get("stderr") if kld else None,
                           "same_top_pct": scalar(top), "status": ppl["status"]})
            out["quality"] = {"backend": backend, "ctx": doc["parameters"]["quality"]["ctx"],
                              "chunks": doc["parameters"]["quality"]["chunks"], "variants": qv}
            out["interval"] = doc["artifacts"].get("interval")
            continue
        variants = []
        for var in doc["parameters"]["variants"]:
            if find(doc, "file_bytes", variant=var) is None:
                continue
            decode = []
            for d in doc["parameters"]["decode_depths"]:
                decode.append({"depth": d, "tps": stat(find(doc, "decode_tps", variant=var, depth=d)),
                               "ms": stat(find(doc, "decode_ms_per_token", variant=var, depth=d))})
            mq = {"variant": var, "n_ctx": doc["parameters"]["memory_ctx"]}
            variants.append({
                "variant": var,
                "file_bytes": scalar(find(doc, "file_bytes", variant=var)),
                "weights_bytes": scalar(find(doc, "weights_bytes", **mq)),
                "kv_bytes": scalar(find(doc, "kv_bytes", **mq)),
                "compute_bytes": scalar(find(doc, "compute_bytes", **mq)),
                "peak_rss_bytes": scalar(find(doc, "peak_rss_bytes", **mq)),
                "prefill_tps": stat(next((r for r in find_all(doc, "prefill_tps", variant=var)
                                          if "depth" not in r["config"]), None)),
                "decode": decode,
            })
        out["backends"][backend] = {"variants": variants, "memory_ctx": doc["parameters"]["memory_ctx"],
                                    "prefill_tokens": doc["parameters"]["prefill_tokens"]}
    return out


def export_speculative(runs: dict) -> dict:
    out: dict[str, Any] = {"backends": {}, "traces": None}
    for (part, backend), doc in runs.items():
        if part == "traces":
            out["traces"] = doc["artifacts"].get("traces")
            continue
        groups: dict[tuple, list[dict]] = defaultdict(list)
        for r in doc["records"]:
            c = r["config"]
            if "k" in c and "category" in c:
                groups[(c["target"], c["variant"], c["mode"], c["k"], c["category"], r["metric"])].append(r)
        rows = []
        for (target, var, mode, k, cat) in sorted({g[:5] for g in groups}, key=str):
            get = lambda m: groups.get((target, var, mode, k, cat, m), [])  # noqa: B023, E731
            rows.append({
                "target": target, "variant": var, "mode": mode, "k": k, "category": cat,
                "decode_tps": pooled(get("decode_tps")),
                "acceptance": pooled(get("acceptance_rate")) if k else None,
                "accepted_per_step": pooled(get("accepted_per_step")) if k else None,
                "tokens_per_step": pooled(get("tokens_per_step")) if k else None,
            })
        failures = [{"config": r["config"], "status": r["status"], "msg": (r.get("message") or "")[-300:]}
                    for r in doc["records"] if r["status"] != "ok"]
        memory = []
        for r in doc["records"]:
            c = r["config"]
            if "role" in c and r["metric"] in ("weights_bytes", "kv_bytes"):
                memory.append({"model": c["model"], "role": c["role"], "variant": c["variant"], "target": c["target"],
                               "metric": r["metric"], "bytes": scalar(r)})
        pairs = doc["parameters"]["pairs"]
        out["backends"][backend] = {"rows": rows, "memory": memory, "pairs": pairs, "failures": failures,
                                    "n_predict": doc["parameters"]["n_predict"]}
    return out


def _downsample(occ: dict, max_points: int = 160) -> dict:
    n = len(occ["t"])
    if n <= max_points:
        return occ
    idx = np.linspace(0, n - 1, max_points).astype(int)
    return {k: [occ[k][i] for i in idx] for k in occ}


def export_batching(runs: dict, kv_bytes_per_token: float | None) -> dict:
    out: dict[str, Any] = {"backends": {}, "kv_bytes_per_token": kv_bytes_per_token}
    for (part, backend), doc in runs.items():
        b = out["backends"].setdefault(backend, {"surface": [], "replay": [], "timelines": []})
        if part == "surface":
            seen = set()
            for r in doc["records"]:
                c = r["config"]
                if c.get("part") != "surface" or "batch" not in c:
                    continue
                k = (c["variant"], c["prompt"], c["batch"])
                if k in seen:
                    continue
                seen.add(k)
                q = {"variant": c["variant"], "prompt": c["prompt"], "batch": c["batch"]}
                b["surface"].append({**q, "gen": c["gen"],
                                     "decode_tps_total": stat(find(doc, "decode_tps_total", **q)),
                                     "decode_tps_per_seq": stat(find(doc, "decode_tps_per_seq", **q)),
                                     "prefill_tps_total": stat(find(doc, "prefill_tps_total", **q)),
                                     "step_ms": stat(find(doc, "step_ms", **q))})
        elif part == "replay":
            seen = set()
            for r in doc["records"]:
                c = r["config"]
                if c.get("part") != "replay" or "technique" not in c:
                    continue
                k = (c["technique"], c["batch"], c["load_factor"], c["timeout_ms"])
                if k in seen:
                    continue
                seen.add(k)
                q = {"technique": c["technique"], "batch": c["batch"], "load_factor": c["load_factor"],
                     "timeout_ms": c["timeout_ms"]}
                b["replay"].append({**q, "rate_rps": _r(c["rate_rps"]),
                                    "ttft_s": stat(find(doc, "ttft_s", **q)),
                                    "e2e_s": stat(find(doc, "e2e_s", **q)),
                                    "queue_s": stat(find(doc, "queue_s", **q)),
                                    "throughput_tps": scalar(find(doc, "throughput_tps", **q)),
                                    "waste_fraction": scalar(find(doc, "waste_fraction", **q)),
                                    "makespan_s": scalar(find(doc, "makespan_s", **q)),
                                    "kv_peak_used_tokens": scalar(find(doc, "kv_peak_used_tokens", **q)),
                                    "kv_peak_reserved_tokens": scalar(find(doc, "kv_peak_reserved_tokens", **q))})
            tls = doc["artifacts"].get("timelines", [])
            # Keep the timelines of one representative batch size to stay within the data budget.
            if tls:
                sizes = sorted({t["key"]["batch"] for t in tls})
                rep_b = 8 if 8 in sizes else sizes[len(sizes) // 2]
                b["timelines"] = [{**t, "occupancy": _downsample(t["occupancy"])} for t in tls if t["key"]["batch"] == rep_b]
            b["service_rate_rps"] = doc["artifacts"].get("service_rate_rps")
            cal = find(doc, "single_request_s")
            b["calibration"] = {"prompt": cal["config"]["prompt"], "gen": cal["config"]["gen"], "s": stat(cal)} if cal else None
    return out


# --------------------------------------------------------------------------- meta / main


def build_meta(all_runs: dict[str, dict], include_smoke: bool) -> dict:
    envs = [d["environment"] for runs in all_runs.values() for d in runs.values()]
    e = max(envs, key=lambda x: x["timestamp"]) if envs else None
    lc = (e or {}).get("llama_cpp", {})
    gpu = None
    for b, info in lc.get("backends", {}).items():
        if info.get("devices"):
            gpu = {"name": info["devices"][0]["name"], "backend": b, "vram_mib": info["devices"][0]["total_mib"]}
    refs = {name: [run_ref(d) for d in runs.values()] for name, runs in all_runs.items()}
    return {
        "schema_version": SITE_SCHEMA_VERSION,
        "smoke": any(r["smoke"] for rs in refs.values() for r in rs),
        "hardware": None if e is None else {
            "cpu": e["cpu"]["name"], "cores": e["cpu"]["physical_cores"], "threads": e["cpu"]["logical_cores"],
            "ram_gib": round(e["ram_bytes"] / 2**30), "gpu": gpu, "os": f"{e['os']['system']} {e['os']['release']}",
        },
        "software": None if e is None else {
            "llama_cpp": lc.get("tag"), "python": e["python"], "torch": e["torch"].get("version"),
            "transformers": e["torch"].get("transformers"),
        },
        "models": {m.id: {"repo": m.repo, "revision": m.revision, "role": m.role} for m in config.all_models()},
        "gguf": (e or {}).get("gguf", {}),
        "runs": refs,
    }


@cache
def _site_schema() -> dict:
    return json.loads((paths.SCHEMAS / "site-data.schema.json").read_text(encoding="utf-8"))


def validate_site_file(name: str, data: dict) -> None:
    schema = _site_schema()
    ref = schema["properties"][name]["$ref"]
    v = jsonschema.Draft202012Validator({"$defs": schema["$defs"], "$ref": ref})
    errs = sorted(v.iter_errors(data), key=lambda e: list(e.path))
    if errs:
        raise ValueError(f"{name}: " + "; ".join(f"{'/'.join(map(str, e.path))}: {e.message[:200]}" for e in errs[:5]))


def _write(name: str, data: dict) -> None:
    validate_site_file(name, data)
    paths.SITE_DATA.mkdir(parents=True, exist_ok=True)
    p = paths.SITE_DATA / f"{name}.json"
    p.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"[export] {p.relative_to(paths.REPO_ROOT)}: {p.stat().st_size / 1024:.1f} KiB")


def copy_tokenizer() -> None:
    """Qwen3 tokenizer files for the lazily loaded 'try your own text' feature (§8.1 beat 4)."""
    from .models import download

    snap = download(config.model("qwen3-1.7b"))
    dest = paths.REPO_ROOT / "site" / "static" / "tokenizer" / "qwen3"
    dest.mkdir(parents=True, exist_ok=True)
    for f in ("tokenizer.json", "tokenizer_config.json"):
        if (snap / f).exists():
            shutil.copyfile(snap / f, dest / f)


def main(include_smoke: bool = False) -> int:
    names = ["internals", "tokenizers", "context_length", "kv_cache", "quantization", "speculative", "batching"]
    all_runs = {n: select_runs(n, include_smoke) for n in names}
    missing = [n for n, r in all_runs.items() if not r]
    if missing:
        print(f"[export] no runs for: {missing}" + ("" if include_smoke else " (try --include-smoke)"))

    def with_runs(name: str, payload: dict) -> dict:
        return {"schema_version": SITE_SCHEMA_VERSION, "runs": [run_ref(d) for d in all_runs[name].values()], **payload}

    archs = None
    if all_runs["internals"]:
        doc = next(iter(all_runs["internals"].values()))
        archs = doc["artifacts"].get("architectures")
        _write("internals", with_runs("internals", {"internals": doc["artifacts"]["internals"],
                                                    "architectures": archs}))
    if all_runs["tokenizers"]:
        doc = next(iter(all_runs["tokenizers"].values()))
        _write("tokenizers", with_runs("tokenizers", doc["artifacts"]["tokenizers"]))
    if all_runs["context_length"]:
        _write("context_length", with_runs("context_length", export_context_length(all_runs["context_length"])))
    if all_runs["kv_cache"]:
        _write("kv_cache", with_runs("kv_cache", export_kv_cache(all_runs["kv_cache"])))
    if all_runs["quantization"]:
        _write("quantization", with_runs("quantization", export_quantization(all_runs["quantization"])))
    if all_runs["speculative"]:
        _write("speculative", with_runs("speculative", export_speculative(all_runs["speculative"])))
    if all_runs["batching"]:
        kvpt = None
        if archs and "qwen3-1.7b" in archs:
            a = archs["qwen3-1.7b"]
            kvpt = 2 * a["layers"] * a["kv_heads"] * a["head_dim"] * 2  # f16 K+V bytes per token (Computed)
        _write("batching", with_runs("batching", export_batching(all_runs["batching"], kvpt)))
    _write("meta", build_meta(all_runs, include_smoke))
    try:
        copy_tokenizer()
    except Exception as e:  # noqa: BLE001
        print(f"[export] tokenizer copy skipped: {e}")
    return 0
