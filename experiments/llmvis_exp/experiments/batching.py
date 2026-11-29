"""Batching (Specification §5.9).

Part 1 — step-cost surface with llama-batched-bench.
Part 2 — workload replay against llama-server. The client enforces the admission policy:

  static      wait for exactly B queued requests (flush at end); padded; batch runs to completion
  dynamic     dispatch at B queued OR oldest waited T ms; padded; batch runs to completion
  ragged      dynamic formation, NO padding (own lengths), slots not refilled until batch ends
  continuous  send on arrival; the server admits into free slots at every decode step

Padding is emulated faithfully with real filler tokens (prompts left-padded to the batch max)
and forced output lengths (all sequences generate the batch-max number of tokens).
"""

from __future__ import annotations

import asyncio
import json
import math
import time
from dataclasses import dataclass, field
from typing import Any

import httpx
import numpy as np

from .. import config, datasets
from ..engines import llamacpp
from ..engines.server import LlamaServer, ServerError
from ..results import Run
from ..stats import record
from .common import Ctx, classify_failure, progress

NAME = "batching"


# --------------------------------------------------------------------------- part 1: step-cost surface


def run_surface(run: Run, cfg: dict[str, Any], backend: str) -> None:
    ctx = Ctx(backend, cfg)
    sc = cfg["surface"]
    mid = cfg["model"]
    bss = sc["batch_sizes"] if llamacpp.is_gpu(backend) else sc["batch_sizes_cpu"]
    npp, ntg = sc["prompt_tokens"], int(sc["gen_tokens"])
    n_ctx = max(bss) * (max(npp) + ntg)
    for vi, var in enumerate(sc["variants"], 1):
        gguf = config.model(mid).gguf_path(var)
        if not gguf.exists():
            continue
        progress(vi, len(sc["variants"]), f"batched-bench {var} B={bss}")
        rows: dict[tuple, list[dict]] = {}
        failure = None
        for rep in range(ctx.reps + 1):  # first repetition is the warm-up
            args = ["-m", str(gguf), "-c", str(n_ctx), "-b", "2048", "-ub", "512",
                    "-npp", ",".join(map(str, npp)), "-ntg", str(ntg), "-npl", ",".join(map(str, bss)),
                    "--output-format", "jsonl", "-fit", "off", "-no-kvu", *ctx.common_args()]
            res = llamacpp.run("llama-batched-bench", backend, args, timeout=ctx.timeout,
                               log_name=f"{NAME}_{backend}_surface_{var}_r{rep}")
            if not res.ok:
                failure = classify_failure(res)
                break
            if rep == 0:
                continue
            for r in llamacpp.parse_jsonl(res.stdout):
                rows.setdefault((int(r["pp"]), int(r["tg"]), int(r["pl"])), []).append(r)
        if failure:
            run.add(record({"model": mid, "variant": var, "backend": backend, "part": "surface"},
                           "decode_tps_total", "tokens/s", [], status=failure[0], message=failure[1]))
            continue
        for (pp, tg, pl), rs in sorted(rows.items()):
            key = {"model": mid, "variant": var, "backend": backend, "part": "surface", "prompt": pp, "gen": tg,
                   "batch": pl}
            run.add(record(key, "prefill_tps_total", "tokens/s", [float(r["speed_pp"]) for r in rs]))
            run.add(record(key, "decode_tps_total", "tokens/s", [float(r["speed_tg"]) for r in rs]))
            run.add(record(key, "decode_tps_per_seq", "tokens/s", [float(r["speed_tg"]) / pl for r in rs]))
            run.add(record(key, "step_ms", "ms", [float(r["t_tg"]) * 1000 / max(1, tg) for r in rs]))


# --------------------------------------------------------------------------- part 2: workload replay


@dataclass
class Request:
    idx: int
    arrival: float          # seconds from trace start
    prompt: list[int]
    out_len: int
    # filled during replay (seconds from trace start)
    dispatch: float | None = None
    first_token: float | None = None
    own_done: float | None = None
    delivered: float | None = None
    batch: int | None = None
    sent_prompt_len: int = 0
    sent_out_len: int = 0
    token_times: list[float] = field(default_factory=list)


def make_trace(cfg: dict[str, Any], tokens: list[int], rate: float) -> list[Request]:
    rc = cfg["replay"]
    rng = np.random.default_rng(int(rc["seed"]))
    n = int(rc["n_requests"])
    lo_p, hi_p = rc["prompt_range"]
    lo_o, hi_o = rc["output_range"]
    p_lens = np.exp(rng.uniform(math.log(lo_p), math.log(hi_p), n)).astype(int)
    o_lens = np.exp(rng.uniform(math.log(lo_o), math.log(hi_o), n)).astype(int)
    gaps = rng.exponential(1.0 / rate, n)
    gaps[0] = 0.0
    arrivals = np.cumsum(gaps)
    reqs = []
    for i in range(n):
        off = (i * 1031) % max(1, len(tokens) - hi_p - 1)
        reqs.append(Request(i, float(arrivals[i]), tokens[off:off + int(p_lens[i])], int(o_lens[i])))
    return reqs


def trace_tokens(model_id: str, n_tokens: int = 200_000) -> list[int]:
    from transformers import AutoTokenizer

    from ..models import download

    tok = AutoTokenizer.from_pretrained(download(config.model(model_id)))
    return tok(datasets.wikitext_text("test")[: n_tokens * 5]).input_ids[:n_tokens]


async def _stream(client: httpx.AsyncClient, url: str, req: Request, prompt: list[int], n_predict: int,
                  t0: float) -> None:
    payload = {"prompt": prompt, "n_predict": n_predict, "ignore_eos": True, "cache_prompt": False,
               "temperature": 0.0, "top_k": 1, "stream": True}
    req.sent_prompt_len, req.sent_out_len = len(prompt), n_predict
    async with client.stream("POST", f"{url}/completion", json=payload, timeout=None) as r:
        r.raise_for_status()
        async for line in r.aiter_lines():
            if not line.startswith("data:"):
                continue
            data = line[5:].strip()
            if not data or data == "[DONE]":
                continue
            msg = json.loads(data)
            now = time.perf_counter() - t0
            if msg.get("stop"):
                break
            n_new = len(msg.get("tokens") or []) or 1
            for _ in range(n_new):
                req.token_times.append(now)
            if req.first_token is None:
                req.first_token = now
            if req.own_done is None and len(req.token_times) >= req.out_len:
                req.own_done = now
    end = time.perf_counter() - t0
    if req.own_done is None:
        req.own_done = end


async def replay(url: str, reqs: list[Request], technique: str, B: int, timeout_ms: float,
                 filler: int) -> float:
    """Replay a trace under one admission policy. Returns the makespan in seconds."""
    limits = httpx.Limits(max_connections=len(reqs) + 4, max_keepalive_connections=len(reqs) + 4)
    async with httpx.AsyncClient(limits=limits) as client:
        t0 = time.perf_counter()

        if technique == "continuous":
            async def fire(r: Request) -> None:
                await asyncio.sleep(max(0.0, r.arrival - (time.perf_counter() - t0)))
                r.dispatch = time.perf_counter() - t0
                await _stream(client, url, r, r.prompt, r.out_len, t0)
                r.delivered = r.own_done

            await asyncio.gather(*(fire(r) for r in reqs))
            return time.perf_counter() - t0

        padded = technique in ("static", "dynamic")
        queue: list[Request] = []
        nxt = 0
        batch_id = 0
        while nxt < len(reqs) or queue:
            now = time.perf_counter() - t0
            while nxt < len(reqs) and reqs[nxt].arrival <= now:
                queue.append(reqs[nxt])
                nxt += 1
            all_arrived = nxt == len(reqs)
            ready = bool(queue) and (
                len(queue) >= B
                or all_arrived
                or (technique != "static" and (now - queue[0].arrival) * 1000 >= timeout_ms)
            )
            if not ready:
                # sleep until the next arrival or the timeout of the oldest queued request
                wake = [reqs[nxt].arrival] if nxt < len(reqs) else []
                if queue and technique != "static":
                    wake.append(queue[0].arrival + timeout_ms / 1000)
                await asyncio.sleep(max(0.0005, min(wake) - now) if wake else 0.001)
                continue
            batch, queue = queue[:B], queue[B:]
            max_p = max(len(r.prompt) for r in batch)
            max_o = max(r.out_len for r in batch)
            disp = time.perf_counter() - t0
            tasks = []
            for r in batch:
                r.dispatch, r.batch = disp, batch_id
                if padded:
                    prompt = [filler] * (max_p - len(r.prompt)) + r.prompt
                    tasks.append(_stream(client, url, r, prompt, max_o, t0))
                else:
                    tasks.append(_stream(client, url, r, r.prompt, r.out_len, t0))
            await asyncio.gather(*tasks)
            done = time.perf_counter() - t0
            for r in batch:
                # A padded batch is one tensor: results are delivered when the whole batch finishes.
                r.delivered = done if padded else r.own_done
            batch_id += 1
        return time.perf_counter() - t0


def occupancy_series(reqs: list[Request], technique: str, makespan: float, dt: float) -> dict[str, list[float]]:
    """KV cache tokens over time: 'used' = tokens actually held; 'reserved' = padded rectangle per batch."""
    grid = np.arange(0.0, makespan + dt, dt)
    used = np.zeros_like(grid)
    reserved = np.zeros_like(grid)
    for r in reqs:
        if r.dispatch is None or r.first_token is None:
            continue
        tt = np.asarray(r.token_times)
        held_until = r.delivered if technique in ("static", "dynamic") else r.own_done
        active = (grid >= r.first_token) & (grid <= (held_until or r.own_done))
        gen = np.searchsorted(tt, grid, side="right")
        used += np.where(active, r.sent_prompt_len + gen, 0)
        if technique in ("static", "dynamic"):
            reserved += np.where((grid >= r.dispatch) & (grid <= r.delivered), r.sent_prompt_len + r.sent_out_len, 0)
        else:
            reserved += np.where(active, r.sent_prompt_len + gen, 0)
    return {"t": [round(float(x), 3) for x in grid], "used": used.astype(int).tolist(),
            "reserved": reserved.astype(int).tolist()}


def _p95(x: list[float]) -> float | None:
    return float(np.percentile(x, 95)) if x else None


def summarize_replay(key: dict, reqs: list[Request], technique: str, makespan: float) -> list[dict]:
    ttft = [r.first_token - r.arrival for r in reqs if r.first_token is not None]
    e2e = [r.delivered - r.arrival for r in reqs if r.delivered is not None]
    queue = [r.dispatch - r.arrival for r in reqs if r.dispatch is not None]
    useful = sum(r.out_len for r in reqs)
    real = sum(len(r.prompt) + r.out_len for r in reqs)
    computed = sum(r.sent_prompt_len + r.sent_out_len for r in reqs)
    return [
        record(key, "ttft_s", "s", ttft, p95=_p95(ttft)),
        record(key, "e2e_s", "s", e2e, p95=_p95(e2e)),
        record(key, "queue_s", "s", queue, p95=_p95(queue)),
        record(key, "throughput_tps", "tokens/s", [useful / makespan]),
        record(key, "waste_fraction", "ratio", [1.0 - real / computed if computed else 0.0]),
        record(key, "makespan_s", "s", [makespan]),
    ]


def run_replay(run: Run, cfg: dict[str, Any], backend: str) -> None:
    ctx = Ctx(backend, cfg)
    rc = cfg["replay"]
    mid, var = cfg["model"], rc["variant"]
    gguf = config.model(mid).gguf_path(var)
    if not gguf.exists():
        run.add(record({"part": "replay"}, "ttft_s", "s", [], status="skipped", message=f"missing {gguf.name}"))
        return
    gpu = llamacpp.is_gpu(backend)
    bss = rc["batch_sizes"] if gpu else rc["batch_sizes_cpu"]
    lfs = rc["load_factors"] if gpu else rc["load_factors_cpu"]
    tokens = trace_tokens(mid)
    filler = tokens[0]
    slot_ctx = int(rc["prompt_range"][1]) + int(rc["output_range"][1]) + 16

    def server_args(B: int) -> list[str]:
        return ["-m", str(gguf), "-c", str(B * slot_ctx), "-np", str(B), "-no-kvu", "--no-warmup", "-fit", "off",
                "--cache-reuse", "0", *ctx.common_args()]

    # Calibration: mean single-request latency at median lengths -> service rate mu (requests/s).
    probe = make_trace(cfg, tokens, rate=1.0)
    med_p = int(np.median([len(r.prompt) for r in probe]))
    med_o = int(np.median([r.out_len for r in probe]))
    try:
        with LlamaServer(backend, server_args(1), log_name=f"{NAME}_{backend}_calibration") as srv:
            lat = []
            for i in range(int(rc["calibration_requests"]) + 1):
                t = time.perf_counter()
                srv.completion({"prompt": tokens[i * 997:i * 997 + med_p], "n_predict": med_o, "ignore_eos": True,
                                "cache_prompt": False, "temperature": 0.0, "top_k": 1})
                if i:
                    lat.append(time.perf_counter() - t)
    except ServerError as e:
        run.add(record({"part": "replay"}, "ttft_s", "s", [], status="error", message=f"{e}\n{e.log_tail}"))
        return
    mu = 1.0 / float(np.mean(lat))
    run.add(record({"part": "calibration", "backend": backend, "prompt": med_p, "gen": med_o},
                   "single_request_s", "s", lat))

    timelines = []
    techniques = rc["techniques"]
    jobs = []
    for B in bss:
        for lf in lfs:
            for tech in techniques:
                tos = rc["dynamic_timeouts_ms"] if tech == "dynamic" else (
                    [rc["dynamic_timeouts_ms"][0]] if tech == "ragged" else [0])
                for to in tos:
                    jobs.append((B, lf, tech, to))
    for B in bss:
        try:
            with LlamaServer(backend, server_args(B), log_name=f"{NAME}_{backend}_replay_B{B}") as srv:
                for j, (b, lf, tech, to) in enumerate(jobs, 1):
                    if b != B:
                        continue
                    progress(j, len(jobs), f"replay B={B} load={lf} {tech}{f' T={to}ms' if to else ''}")
                    reqs = make_trace(cfg, tokens, rate=lf * mu)
                    makespan = asyncio.run(replay(srv.url, reqs, tech, B, to, filler))
                    key = {"model": mid, "variant": var, "backend": backend, "part": "replay", "technique": tech,
                           "batch": B, "load_factor": lf, "timeout_ms": to, "rate_rps": lf * mu}
                    run.extend(summarize_replay(key, reqs, tech, makespan))
                    occ = occupancy_series(reqs, tech, makespan, float(rc["kv_sample_ms"]) / 1000)
                    run.add(record(key, "kv_peak_used_tokens", "tokens", [max(occ["used"] or [0])]))
                    run.add(record(key, "kv_peak_reserved_tokens", "tokens", [max(occ["reserved"] or [0])]))
                    timelines.append({
                        "key": key, "makespan": makespan, "occupancy": occ,
                        "requests": [{
                            "i": r.idx, "arrival": round(r.arrival, 4), "dispatch": _r(r.dispatch),
                            "first_token": _r(r.first_token), "own_done": _r(r.own_done), "delivered": _r(r.delivered),
                            "batch": r.batch, "prompt": len(r.prompt), "out": r.out_len,
                            "sent_prompt": r.sent_prompt_len, "sent_out": r.sent_out_len,
                        } for r in reqs],
                    })
        except ServerError as e:
            run.add(record({"part": "replay", "batch": B, "backend": backend}, "ttft_s", "s", [], status="error",
                           message=f"{e}\n{e.log_tail}"))
    run.artifact("timelines", timelines)
    run.artifact("service_rate_rps", mu)


def _r(x: float | None) -> float | None:
    return None if x is None else round(x, 4)
