"""Model preparation: pinned HF downloads, GGUF conversion, quantization and importance matrices.

All steps are idempotent: existing outputs are reused, and every produced GGUF is hashed into
configs/models.lock.json so results can reference exact artifacts (Specification §4.2).
"""

from __future__ import annotations

import hashlib
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

from . import config, datasets, paths
from .engines import llamacpp

LOCK_FILE = paths.CONFIGS / "models.lock.json"

# GGUF variant id -> (llama-quantize type, uses importance matrix)
QUANT_TYPES: dict[str, tuple[str, bool]] = {
    "q8_0": ("Q8_0", False),
    "q4_0": ("Q4_0", False),
    "q4_0-imat": ("Q4_0", True),
    "q4_k_m": ("Q4_K_M", False),
}


def _log(msg: str) -> None:
    print(f"[prepare] {msg}", flush=True)


# --------------------------------------------------------------------------- lock file


def load_lock() -> dict:
    if LOCK_FILE.exists():
        return json.loads(LOCK_FILE.read_text(encoding="utf-8"))
    return {"gguf": {}}


def _save_lock(lock: dict) -> None:
    LOCK_FILE.write_text(json.dumps(lock, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def sha256_file(path: Path, chunk: int = 1 << 22) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        while b := f.read(chunk):
            h.update(b)
    return h.hexdigest()


def _record_gguf(model_id: str, variant: str, path: Path) -> None:
    lock = load_lock()
    key = f"{model_id}/{variant}"
    lock["gguf"][key] = {
        "sha256": sha256_file(path),
        "bytes": path.stat().st_size,
        "llama_cpp": config.llama_cpp_tag(),
        "source_revision": config.model(model_id).revision,
    }
    _save_lock(lock)


# --------------------------------------------------------------------------- download


def download(model: config.ModelSpec) -> Path:
    from huggingface_hub import snapshot_download

    dest = model.snapshot_dir
    marker = dest / ".llmvis-revision"
    if marker.exists() and marker.read_text().strip() == model.revision:
        return dest
    _log(f"downloading {model.repo}@{model.revision[:10]} -> {dest}")
    snapshot_download(
        repo_id=model.repo,
        revision=model.revision,
        local_dir=dest,
        allow_patterns=["*.json", "*.safetensors", "*.txt", "*.model", "*.tiktoken", "merges.txt"],
    )
    marker.write_text(model.revision)
    return dest


# --------------------------------------------------------------------------- conversion


def _uv() -> str:
    exe = shutil.which("uv") or os.environ.get("UV")
    if not exe:
        raise RuntimeError("uv not found on PATH (needed to run llama.cpp's converter in an isolated env)")
    return exe


def convert_f16(model: config.ModelSpec) -> Path:
    out = model.gguf_path("f16")
    if out.exists():
        return out
    src = llamacpp.source_dir()
    snap = download(model)
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_suffix(".tmp.gguf")
    req = src / "requirements" / "requirements-convert_hf_to_gguf.txt"
    cmd = [
        _uv(), "run", "--no-project", "--python", "3.12", "--with-requirements", str(req),
        "python", str(src / "convert_hf_to_gguf.py"), str(snap), "--outtype", "f16", "--outfile", str(tmp),
    ]
    env = dict(os.environ, PYTHONPATH=str(src / "gguf-py"), PYTHONUTF8="1")
    _log(f"converting {model.id} -> f16 GGUF")
    subprocess.run(cmd, check=True, env=env, cwd=src)
    tmp.replace(out)
    _record_gguf(model.id, "f16", out)
    return out


def imatrix(model: config.ModelSpec, backend: str) -> Path:
    out = paths.GGUF / model.id / "imatrix.gguf"
    if out.exists():
        return out
    f16 = convert_f16(model)
    calib = datasets.calibration_text()
    cfg = config.models_config()["datasets"]["wikitext2"]
    chunks = max(1, int(cfg["calibration_tokens"]) // 512)
    _log(f"computing importance matrix for {model.id} ({chunks} chunks of 512 tokens, backend={backend})")
    exe = llamacpp.binary("llama-imatrix", backend)
    cmd = [str(exe), "-m", str(f16), "-f", str(calib), "-o", str(out), "-c", "512", "--chunks", str(chunks)]
    cmd += llamacpp.offload_args(backend)
    subprocess.run(cmd, check=True)
    return out


def quantize(model: config.ModelSpec, variant: str, backend: str) -> Path:
    out = model.gguf_path(variant)
    if out.exists():
        return out
    qtype, use_imat = QUANT_TYPES[variant]
    f16 = convert_f16(model)
    exe = llamacpp.binary("llama-quantize", "cpu")
    cmd = [str(exe)]
    if use_imat:
        cmd += ["--imatrix", str(imatrix(model, backend))]
    tmp = out.with_suffix(".tmp.gguf")
    cmd += [str(f16), str(tmp), qtype]
    _log(f"quantizing {model.id} -> {variant} ({qtype}{' + imatrix' if use_imat else ''})")
    subprocess.run(cmd, check=True)
    tmp.replace(out)
    _record_gguf(model.id, variant, out)
    return out


def prepare(model_ids: list[str] | None = None, backend: str | None = None, download_only: bool = False) -> None:
    paths.ensure_dirs()
    llamacpp.ensure_installed("cpu")
    backend = backend or llamacpp.default_gpu_backend() or "cpu"
    if backend != "cpu":
        llamacpp.ensure_installed(backend)
    datasets.ensure_wikitext()
    specs = [config.model(m) for m in model_ids] if model_ids else config.all_models()
    for spec in specs:
        download(spec)
    if download_only:
        return
    for spec in specs:
        for variant in spec.variants:
            if variant == "f16":
                convert_f16(spec)
            else:
                quantize(spec, variant, backend)
    _log("done")


if __name__ == "__main__":  # pragma: no cover - convenience for background downloads
    ids = sys.argv[1:] or None
    paths.ensure_dirs()
    for spec in [config.model(m) for m in ids] if ids else config.all_models():
        download(spec)
