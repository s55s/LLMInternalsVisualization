"""Tokenizer comparison for the tokenization side-quest (Specification §5.10). Computed (deterministic)."""

from __future__ import annotations

from typing import Any

from .. import config, paths
from ..results import Run
from ..stats import record

NAME = "tokenizers"


def run(run: Run, cfg: dict[str, Any], backend: str = "cpu") -> None:
    from transformers import AutoTokenizer

    internals = config.experiment_config("internals")
    texts = {"sample": internals["sample_sentence"], **internals["presets"]}
    tcfg = config.models_config()["tokenizers"]
    out: dict[str, Any] = {"texts": texts, "tokenizers": {}}
    for name in cfg["tokenizers"]:
        spec = tcfg[name]
        tok = AutoTokenizer.from_pretrained(spec["repo"], revision=spec["revision"],
                                            cache_dir=paths.MODELS / "_tokenizers")
        entry: dict[str, Any] = {"repo": spec["repo"], "method": spec["method"], "vocab_size": len(tok), "texts": {}}
        for tname, text in texts.items():
            ids = tok(text, add_special_tokens=False).input_ids
            pieces = tok.convert_ids_to_tokens(ids)
            entry["texts"][tname] = {"ids": [int(i) for i in ids], "pieces": pieces, "count": len(ids)}
            run.add(record({"tokenizer": name, "text": tname}, "token_count", "tokens", [len(ids)]))
        out["tokenizers"][name] = entry
    run.artifact("tokenizers", {**out, "provenance": "computed"})
