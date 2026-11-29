"""Well-known filesystem locations. Everything is relative to the repository, never the CWD."""

from __future__ import annotations

from pathlib import Path

EXP_ROOT = Path(__file__).resolve().parent.parent  # experiments/
REPO_ROOT = EXP_ROOT.parent
CONFIGS = EXP_ROOT / "configs"
RESULTS = EXP_ROOT / "results"
CACHE = EXP_ROOT / ".cache"
MODELS = CACHE / "models"          # HF snapshots: models/<model-id>/
GGUF = CACHE / "gguf"              # gguf/<model-id>/<variant>.gguf
DATASETS = CACHE / "datasets"
LLAMA_CPP = CACHE / "llama.cpp"    # llama.cpp/<tag>/<backend>/ and llama.cpp/<tag>/src/
LOGS = CACHE / "logs"
SCHEMAS = REPO_ROOT / "schemas"
SITE_DATA = REPO_ROOT / "site" / "src" / "lib" / "data"


def ensure_dirs() -> None:
    for p in (RESULTS, MODELS, GGUF, DATASETS, LLAMA_CPP, LOGS):
        p.mkdir(parents=True, exist_ok=True)
