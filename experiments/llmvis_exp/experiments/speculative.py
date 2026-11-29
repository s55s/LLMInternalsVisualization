"""Speculative decoding (Specification §5.8).

* Timing: llama-server with a draft model (`--spec-type draft-simple`), vs. the same target without draft.
* Traces: a small, readable reference implementation in Transformers that records every decision.
"""

from __future__ import annotations

from typing import Any

from .. import config
from ..engines import llamacpp
from ..engines.server import LlamaServer, ServerError
from ..results import Run
from ..stats import record
from .common import Ctx, memory_probe, memory_records, progress

NAME = "speculative"


def _server_args(ctx: Ctx, target: str, draft: str | None, variant: str, k: int, sampling: bool) -> list[str]:
    tspec = config.model(target)
    args = ["-m", str(tspec.gguf_path(variant)), "-c", str(ctx.cfg["ctx"]), "-np", "1", "--no-warmup",
            "-fit", "off", "--cache-reuse", "0", *ctx.common_args()]
    if draft:
        dspec = config.model(draft)
        args += ["-md", str(dspec.gguf_path(variant)), "--spec-type", "draft-simple",
                 "--spec-draft-n-max", str(k), "--spec-draft-n-min", str(k), "--spec-draft-p-min", "0",
                 "--spec-draft-sampling", "probabilistic" if sampling else "greedy"]
        args += ["-ngld", "999" if llamacpp.is_gpu(ctx.backend) else "0"]
    return args


def _payload(prompt: str, n_predict: int, mode: dict) -> dict:
    p = {"prompt": prompt, "n_predict": n_predict, "ignore_eos": True, "cache_prompt": False,
         "temperature": float(mode["temperature"]), "stream": False}
    if mode["temperature"] > 0:
        p["seed"] = int(mode.get("seed", 0))
    else:
        p["top_k"] = 1
    return p


def run(run: Run, cfg: dict[str, Any], backend: str) -> None:
    ctx = Ctx(backend, cfg)
    variants = cfg["variants_gpu"] if llamacpp.is_gpu(backend) else cfg["variants_cpu"]
    n_predict = int(cfg["n_predict"])
    prompts = [(cat, i, p) for cat, ps in cfg["prompts"].items() for i, p in enumerate(ps)]
    ks = [0, *cfg["draft_lengths"]]  # 0 = baseline without draft

    jobs = [(pair, var, mode, k) for pair in cfg["pairs"] for var in variants for mode in cfg["modes"] for k in ks]
    for j, (pair, var, mode, k) in enumerate(jobs, 1):
        target, draft = pair["target"], pair["draft"]
        if not (config.model(target).gguf_path(var).exists() and config.model(draft).gguf_path(var).exists()):
            continue
        progress(j, len(jobs), f"{draft}->{target} {var} {mode['name']} k={k}")
        base_key = {"target": target, "draft": draft if k else None, "variant": var, "backend": backend,
                    "k": k, "mode": mode["name"]}
        sampling = mode["temperature"] > 0
        try:
            with LlamaServer(backend, _server_args(ctx, target, draft if k else None, var, k, sampling),
                             log_name=f"{NAME}_{backend}_{target}_{var}_{mode['name']}_k{k}") as srv:
                srv.completion(_payload(prompts[0][2], 16, mode))  # warm-up
                for cat, idx, prompt in prompts:
                    key = {**base_key, "category": cat, "prompt": idx}
                    tps, acc, tok_step, acc_step = [], [], [], []
                    for _ in range(ctx.reps):
                        t = srv.completion(_payload(prompt, n_predict, mode), timeout=ctx.timeout)["timings"]
                        tps.append(float(t["predicted_per_second"]))
                        dn, da = int(t.get("draft_n", 0) or 0), int(t.get("draft_n_accepted", 0) or 0)
                        if k and dn:
                            steps = max(1.0, dn / k)
                            acc.append(da / dn)
                            acc_step.append(da / steps)
                            tok_step.append(float(t["predicted_n"]) / steps)
                    run.add(record(key, "decode_tps", "tokens/s", tps))
                    if k:
                        run.add(record(key, "acceptance_rate", "ratio", acc))
                        run.add(record(key, "accepted_per_step", "tokens", acc_step))
                        run.add(record(key, "tokens_per_step", "tokens", tok_step))
        except (ServerError, Exception) as e:  # noqa: BLE001 - record and continue
            tail = getattr(e, "log_tail", "")
            status = "oom" if "memory" in (str(e) + tail).lower() else "error"
            run.add(record(base_key, "decode_tps", "tokens/s", [], status=status, message=f"{e}\n{tail}"))

    # Memory overhead: the draft model's weights + KV cache at the same context size.
    for pair in cfg["pairs"]:
        for var in variants:
            for role in ("draft", "target"):
                mid = pair[role]
                if not config.model(mid).gguf_path(var).exists():
                    continue
                mem, fail = memory_probe(ctx, mid, var, n_ctx=int(cfg["ctx"]), log=f"{NAME}_{backend}_{mid}_{var}_mem")
                run.extend(memory_records({"model": mid, "role": role, "variant": var, "backend": backend,
                                           "n_ctx": int(cfg["ctx"]), "target": pair["target"]}, mem, fail))


# --------------------------------------------------------------------------- reference traces (Transformers)


def _load(model_id: str):
    import torch
    from transformers import AutoModelForCausalLM

    spec = config.model(model_id)
    from ..models import download

    m = AutoModelForCausalLM.from_pretrained(download(spec), dtype=torch.float32)
    m.eval()
    return m


def speculative_trace(target, draft, prompt_ids: list[int], k: int, max_steps: int, temperature: float,
                      seed: int, decode) -> dict[str, Any]:
    """Run speculative decoding step by step and record every decision (no KV cache, for clarity)."""
    import torch

    gen = torch.Generator().manual_seed(seed)
    greedy = temperature <= 0
    ids = list(prompt_ids)
    steps = []

    def dist(logits: torch.Tensor) -> torch.Tensor:
        if greedy:
            out = torch.zeros_like(logits)
            out[int(torch.argmax(logits))] = 1.0
            return out
        return torch.softmax(logits / temperature, dim=-1)

    def top(p: torch.Tensor, n: int = 5) -> list[dict]:
        v, ix = torch.topk(p, n)
        return [{"token": decode(int(i)), "id": int(i), "p": round(float(x), 5)} for x, i in zip(v, ix, strict=True)]

    with torch.no_grad():
        for _ in range(max_steps):
            # 1) the draft proposes k tokens autoregressively
            d_ids = list(ids)
            drafts, q_dists, q_raw = [], [], []
            for _j in range(k):
                logits = draft(torch.tensor([d_ids])).logits[0, -1].float()
                q = dist(logits)
                t = int(torch.argmax(q)) if greedy else int(torch.multinomial(q, 1, generator=gen))
                drafts.append(t)
                q_dists.append(q)
                q_raw.append(torch.softmax(logits, dim=-1))
                d_ids.append(t)
            # 2) the target scores all k positions (+1 bonus position) in ONE forward pass
            logits = target(torch.tensor([d_ids])).logits[0, len(ids) - 1:len(ids) + k].float()
            p_dists = [dist(logits[j]) for j in range(k + 1)]
            p_raw = [torch.softmax(logits[j], dim=-1) for j in range(k + 1)]
            # 3) verify left to right
            decisions = []
            accepted = 0
            for j, t in enumerate(drafts):
                p_t, q_t = float(p_dists[j][t]), float(q_dists[j][t])
                if greedy:
                    ok = int(torch.argmax(p_dists[j])) == t
                    r = None
                else:
                    r = float(torch.rand(1, generator=gen))
                    ok = r < min(1.0, p_t / max(q_t, 1e-12))
                decisions.append({
                    "token": decode(t), "id": t, "accepted": bool(ok), "p_target": round(p_t, 5),
                    "q_draft": round(q_t, 5), "r": None if r is None else round(r, 5),
                    "target_top": top(p_raw[j]), "draft_top": top(q_raw[j]),
                })
                if not ok:
                    break
                accepted += 1
            # 4) correction token (on rejection) or bonus token (all accepted)
            if accepted == k:
                pk = p_dists[k]
                new = int(torch.argmax(pk)) if greedy else int(torch.multinomial(pk, 1, generator=gen))
                kind = "bonus"
            else:
                if greedy:
                    new = int(torch.argmax(p_dists[accepted]))
                else:
                    resid = torch.clamp(p_dists[accepted] - q_dists[accepted], min=0)
                    resid = resid / resid.sum() if resid.sum() > 0 else p_dists[accepted]
                    new = int(torch.multinomial(resid, 1, generator=gen))
                kind = "correction"
            steps.append({
                "context_tail": decode_many(decode, ids[-12:]),
                "drafts": decisions, "n_drafted": k, "n_accepted": accepted,
                "new_token": {"token": decode(new), "id": new, "kind": kind},
            })
            ids = ids + drafts[:accepted] + [new]
    return {"steps": steps, "output_ids": ids[len(prompt_ids):]}


def decode_many(decode, ids: list[int]) -> list[str]:
    return [decode(i) for i in ids]


def greedy_reference(target, prompt_ids: list[int], n: int) -> list[int]:
    import torch

    ids = list(prompt_ids)
    with torch.no_grad():
        for _ in range(n):
            ids.append(int(torch.argmax(target(torch.tensor([ids])).logits[0, -1])))
    return ids[len(prompt_ids):]


def wordiness(step: dict) -> float:
    """Share of drafted/new tokens that look like words: makes recorded examples easier to read."""
    toks = [d["token"] for d in step["drafts"]] + [step["new_token"]["token"]]
    return sum(1 for t in toks if sum(c.isalpha() for c in t) >= 2) / max(1, len(toks))


def classify(step: dict, k: int, sampling: bool) -> list[str]:
    out = []
    if step["n_accepted"] == k:
        out.append("all_accepted")
    elif step["n_accepted"] == 0:
        out.append("first_rejected")
    else:
        out.append("partial")
    if sampling and any(d["accepted"] and d["p_target"] < d["q_draft"] for d in step["drafts"]):
        out.append("probabilistic_accept")
    return out


def run_traces(run: Run, cfg: dict[str, Any]) -> None:
    from transformers import AutoTokenizer

    from ..models import download

    tc = cfg["traces"]
    k, max_steps = int(tc["k"]), int(tc["max_steps"])
    tok = AutoTokenizer.from_pretrained(download(config.model(tc["target"])))
    decode = lambda i: tok.decode([i])  # noqa: E731
    target, draft = _load(tc["target"]), _load(tc["draft"])

    wanted = ["all_accepted", "partial", "first_rejected", "probabilistic_accept"]
    found: dict[str, dict] = {}
    traces = []
    prompts = [(cat, i, p) for cat, ps in cfg["prompts"].items() for i, p in enumerate(ps)]
    validated = []
    for mode in ("greedy", "sampling"):
        temp = 0.0 if mode == "greedy" else float(tc["temperature_sampling"])
        for cat, idx, prompt in prompts:
            pids = tok(prompt).input_ids
            tr = speculative_trace(target, draft, pids, k, max_steps, temp, int(tc["seed"]), decode)
            if mode == "greedy":
                ref = greedy_reference(target, pids, len(tr["output_ids"]))
                same = ref == tr["output_ids"]
                validated.append({"category": cat, "prompt": idx, "identical_to_target_greedy": same})
                if not same:
                    raise AssertionError(f"speculative greedy output differs from target greedy for prompt {cat}/{idx}")
            ti = len(traces)
            traces.append({"mode": mode, "temperature": temp, "category": cat, "prompt_index": idx, "prompt": prompt,
                           "k": k, "steps": tr["steps"]})
            for si, st in enumerate(tr["steps"]):
                for label in classify(st, k, mode == "sampling"):
                    # deterministic scenarios come from greedy traces; the probabilistic one from sampling
                    if (label == "probabilistic_accept") != (mode == "sampling"):
                        continue
                    score = wordiness(st)
                    if label not in found or score > found[label]["score"]:
                        found[label] = {"trace": ti, "step": si, "score": round(score, 3)}
            print(f"  trace {mode} {cat}/{idx}: scenarios so far {sorted(found)}", flush=True)
    # keep only the traces that are referenced (data budget) and remap indices
    keep = sorted({v["trace"] for v in found.values()})
    remap = {old: new for new, old in enumerate(keep)}
    found = {lbl: {"trace": remap[v["trace"]], "step": v["step"]} for lbl, v in found.items()}
    traces = [traces[i] for i in keep]
    run.artifact("traces", {"draft": tc["draft"], "target": tc["target"], "k": k, "traces": traces,
                            "scenarios": found, "missing_scenarios": [w for w in wanted if w not in found],
                            "validation": validated, "provenance": "measured"})
    run.add(record({"draft": tc["draft"], "target": tc["target"], "k": k}, "traces_recorded", "count", [len(traces)]))
