"""Model internals for the visualizations (Specification §5.4): tokens, embeddings, Q/K/V, attention,
next-token probabilities. Transformers on CPU in FP32 (deterministic)."""

from __future__ import annotations

import json
from typing import Any

import numpy as np

from .. import config
from ..engines import hf
from ..results import Run
from ..stats import record

NAME = "internals"

# Reference words for the 2D embedding map, by group (only single-token entries are kept): few enough to read, and
# groups that land in clearly separate regions of the 2D projection.
MAP_GROUPS = {
    "animals": ["cat", "dog", "horse"],
    "cities": ["Paris", "London", "Tokyo"],
    "numbers": ["one", "two", "three"],
    "colours": ["red", "blue", "green"],
    "royalty": ["king", "queen", "prince", "princess"],
}


def arch_numbers(model_id: str) -> dict[str, Any]:
    """Architecture numbers read from config.json (Computed)."""
    from ..models import download

    raw = json.loads((download(config.model(model_id)) / "config.json").read_text(encoding="utf-8"))
    c = raw.get("text_config", raw)
    heads = int(c["num_attention_heads"])
    hidden = int(c["hidden_size"])
    out = {
        "model": model_id,
        "repo": config.model(model_id).repo,
        "layers": int(c["num_hidden_layers"]),
        "hidden": hidden,
        "heads": heads,
        "kv_heads": int(c.get("num_key_value_heads", heads)),
        "head_dim": int(c.get("head_dim") or hidden // heads),
        "vocab": int(c.get("vocab_size", raw.get("vocab_size", 0))),
        "intermediate": int(c.get("intermediate_size", 0)),
        "max_position_embeddings": int(c.get("max_position_embeddings", 0)),
        "tie_word_embeddings": bool(c.get("tie_word_embeddings", raw.get("tie_word_embeddings", False))),
    }
    # Hybrid models (Qwen3.5): which layers keep a KV cache (full attention) vs. a recurrent state.
    lt = c.get("layer_types")
    if lt:
        out["layer_types"] = lt
        out["full_attention_layers"] = sum(1 for t in lt if t == "full_attention")
    else:
        out["full_attention_layers"] = out["layers"]
    return out


def _r(a, nd: int = 4) -> list:
    return np.round(np.asarray(a, dtype=np.float64), nd).tolist()


def tokenize(tok, text: str) -> list[dict[str, Any]]:
    enc = tok(text, return_offsets_mapping=True)
    ids = enc.input_ids
    raw = tok.convert_ids_to_tokens(ids)
    return [{"id": int(i), "text": tok.decode([i]), "raw": r, "span": list(o)}
            for i, r, o in zip(ids, raw, enc.offset_mapping, strict=True)]


def run(run: Run, cfg: dict[str, Any], backend: str = "cpu") -> None:
    import torch

    mid = cfg["model"]
    model, tok = hf.load_causal_lm(mid, "cpu", "float32", attn="eager")
    arch = arch_numbers(mid)
    L, heads = int(cfg["layer"]), [int(h) for h in cfg["heads"]]
    qd, ed = int(cfg["qkv_dims"]), int(cfg["embedding_dims"])
    hd, n_heads, n_kv = arch["head_dim"], arch["heads"], arch["kv_heads"]

    sentence = cfg["sample_sentence"]
    tokens = tokenize(tok, sentence)
    ids = torch.tensor([[t["id"] for t in tokens]])

    captured: dict[str, torch.Tensor] = {}
    attn_mod = model.model.layers[L].self_attn
    hooks = [getattr(attn_mod, n).register_forward_hook(lambda _m, _i, o, n=n: captured.__setitem__(n, o.detach()))
             for n in ("q_proj", "k_proj", "v_proj")]
    with torch.no_grad():
        out = model(input_ids=ids, output_attentions=True)
    for h in hooks:
        h.remove()

    emb = model.get_input_embeddings().weight.detach().float().numpy()
    tok_emb = emb[ids[0].numpy()]

    # 2D map: PCA fitted on the reference words themselves (a small, readable set), plus explained variance.
    ref_ids, ref_words, ref_groups = [], [], []
    for group, words in MAP_GROUPS.items():
        for w in words:
            wid = tok(" " + w, add_special_tokens=False).input_ids
            if len(wid) == 1:
                ref_ids.append(wid[0])
                ref_words.append(w)
                ref_groups.append(group)
    B = emb[ref_ids]
    mean = B.mean(axis=0)
    _, sv, vt = np.linalg.svd(B - mean, full_matrices=False)
    explained = (sv ** 2)[:2] / (sv ** 2).sum()
    proj = lambda X: (X - mean) @ vt[:2].T  # noqa: E731
    map_points = [{"word": w, "group": g, "id": i, "xy": _r(proj(emb[i][None])[0])}
                  for w, g, i in zip(ref_words, ref_groups, ref_ids, strict=True)]
    basis_ids = ref_ids
    sent_xy = proj(tok_emb)

    qkv = {}
    group = n_heads // n_kv
    for h in heads:
        kvh = h // group
        q = captured["q_proj"][0, :, h * hd:(h + 1) * hd].numpy()
        k = captured["k_proj"][0, :, kvh * hd:(kvh + 1) * hd].numpy()
        v = captured["v_proj"][0, :, kvh * hd:(kvh + 1) * hd].numpy()
        att = out.attentions[L][0, h].numpy()
        qkv[str(h)] = {
            "kv_head": kvh,
            "q": _r(q[:, :qd]), "k": _r(k[:, :qd]), "v": _r(v[:, :qd]),
            "q_norm": _r(np.linalg.norm(q, axis=1)), "k_norm": _r(np.linalg.norm(k, axis=1)),
            "v_norm": _r(np.linalg.norm(v, axis=1)),
            "attention": _r(att, 4),
        }

    probs = torch.softmax(out.logits[0].float(), dim=-1)
    top_k = int(cfg["top_k"])
    next_tokens = []
    for t in range(len(tokens)):
        v, ix = torch.topk(probs[t], top_k)
        next_tokens.append([{"id": int(i), "text": tok.decode([int(i)]), "p": round(float(p), 5)}
                            for p, i in zip(v, ix, strict=True)])

    presets = {name: tokenize(tok, text) for name, text in cfg["presets"].items()}

    # Attention deep inside a longer text: full attention rows (all earlier keys) for a window of tokens in the
    # middle, so the site can show that even there a large share still goes to the text's first token.
    long_cfg = cfg.get("long_text")
    long_attn = None
    if long_cfg:
        ltoks = tokenize(tok, long_cfg["text"])
        lids = torch.tensor([[t["id"] for t in ltoks]])
        with torch.no_grad():
            lout = model(input_ids=lids, output_attentions=True)
        n = len(ltoks)
        w1 = min(n, int(long_cfg.get("window_end", n * 2 // 3)))
        w0 = max(1, w1 - int(long_cfg.get("window", 10)))
        long_attn = {
            "text": long_cfg["text"],
            "tokens": ltoks,
            "window": [w0, w1],
            "heads": {
                str(h): [_r(lout.attentions[L][0, h, i, : i + 1].numpy(), 4) for i in range(w0, w1)] for h in heads
            },
        }

    run.artifact("internals", {
        "model": mid, "layer": L, "heads": heads, "sentence": sentence, "tokens": tokens,
        "embedding": {"dims": ed, "values": _r(tok_emb[:, :ed]), "norms": _r(np.linalg.norm(tok_emb, axis=1)),
                      "absmax": float(np.abs(tok_emb[:, :ed]).max())},
        "embedding_map": {"basis_tokens": len(basis_ids), "sentence_xy": _r(sent_xy), "reference": map_points,
                          "explained_variance": _r(explained)},
        "qkv": qkv, "qkv_dims": qd, "next_tokens": next_tokens, "presets": presets,
        "presets_text": cfg["presets"],
        "long_attention": long_attn,
    })
    archs = {m: arch_numbers(m) for m in ("qwen3-0.6b", "qwen3-1.7b", "qwen3-4b", "qwen3.5-2b")}
    run.artifact("architectures", archs)
    run.add(record({"model": mid, "device": "cpu", "dtype": "float32"}, "tokens_in_sentence", "count", [len(tokens)]))
