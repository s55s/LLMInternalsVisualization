"""WikiText-2 (raw) access: calibration text (train split) and evaluation/prompt text (test split)."""

from __future__ import annotations

from functools import cache
from pathlib import Path

from . import config, paths


def _cfg() -> dict:
    return config.models_config()["datasets"]["wikitext2"]


def ensure_wikitext() -> dict[str, Path]:
    from huggingface_hub import hf_hub_download

    cfg = _cfg()
    out: dict[str, Path] = {}
    for split in ("train", "test"):
        out[split] = Path(
            hf_hub_download(
                repo_id=cfg["repo"],
                repo_type="dataset",
                revision=cfg["revision"],
                filename=cfg[split],
                local_dir=paths.DATASETS / "wikitext",
            )
        )
    return out


@cache
def wikitext_text(split: str) -> str:
    import pyarrow.parquet as pq

    path = ensure_wikitext()[split]
    lines = pq.read_table(path, columns=["text"]).column("text").to_pylist()
    return "".join(lines)


def calibration_text() -> Path:
    """First ~calibration_tokens of the train split (≈4 chars/token), written to a text file."""
    out = paths.DATASETS / "calibration.txt"
    if not out.exists():
        n_chars = int(_cfg()["calibration_tokens"]) * 4
        out.write_text(wikitext_text("train")[:n_chars], encoding="utf-8")
    return out


def eval_text_file() -> Path:
    out = paths.DATASETS / "wikitext2-test.txt"
    if not out.exists():
        out.write_text(wikitext_text("test"), encoding="utf-8")
    return out
