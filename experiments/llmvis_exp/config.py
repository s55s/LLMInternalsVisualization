"""Loading of YAML configuration (models + per-experiment grids with smoke overrides)."""

from __future__ import annotations

import copy
from dataclasses import dataclass
from functools import cache
from pathlib import Path
from typing import Any

import yaml

from . import paths


@cache
def models_config() -> dict[str, Any]:
    return yaml.safe_load((paths.CONFIGS / "models.yaml").read_text(encoding="utf-8"))


def llama_cpp_tag() -> str:
    return str(models_config()["llama_cpp"]["tag"])


@dataclass(frozen=True)
class ModelSpec:
    id: str
    role: str
    repo: str
    revision: str
    variants: tuple[str, ...]

    @property
    def snapshot_dir(self) -> Path:
        return paths.MODELS / self.id

    def gguf_path(self, variant: str) -> Path:
        return paths.GGUF / self.id / f"{variant}.gguf"


def model(model_id: str) -> ModelSpec:
    m = models_config()["models"][model_id]
    return ModelSpec(model_id, m["role"], m["repo"], m["revision"], tuple(m["variants"]))


def all_models() -> list[ModelSpec]:
    return [model(k) for k in models_config()["models"]]


def _deep_merge(base: dict, override: dict) -> dict:
    out = copy.deepcopy(base)
    for k, v in override.items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = _deep_merge(out[k], v)
        else:
            out[k] = copy.deepcopy(v)
    return out


def experiment_config(name: str, smoke: bool = False, reps: int | None = None) -> dict[str, Any]:
    """Load configs/<name>.yaml. Keys under `smoke:` override the rest when smoke=True."""
    raw = yaml.safe_load((paths.CONFIGS / f"{name}.yaml").read_text(encoding="utf-8")) or {}
    smoke_over = raw.pop("smoke", {}) or {}
    cfg = _deep_merge(raw, smoke_over) if smoke else raw
    cfg.setdefault("protocol", {})
    proto = cfg["protocol"]
    proto.setdefault("warmup", 2)
    proto.setdefault("reps", 5)
    if smoke:
        proto["warmup"] = min(proto["warmup"], 1)
        proto["reps"] = 1
    if reps is not None:
        proto["reps"] = reps
    cfg["smoke"] = smoke
    return cfg
