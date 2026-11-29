"""Thin wrapper around pinned, prebuilt llama.cpp binaries (Specification §5.1, §5.2).

Responsibilities:
  * download/unpack the pinned release asset for the current OS/arch/backend
  * locate binaries and run them with logging and timeouts
  * parse llama-bench JSON, llama-batched-bench JSONL and memory lines from logs
"""

from __future__ import annotations

import contextlib
import io
import json
import os
import platform
import re
import subprocess
import sys
import tarfile
import tempfile
import time
import zipfile
from dataclasses import dataclass, field
from functools import cache
from pathlib import Path

import httpx

from .. import config, paths

GITHUB_API = "https://api.github.com/repos/ggml-org/llama.cpp"
GPU_BACKENDS = ("vulkan", "metal", "rocm", "cuda")
SOURCE_MEMBERS = ("convert_hf_to_gguf.py", "gguf-py/", "requirements/", "conversion/")


def _log(msg: str) -> None:
    print(f"[llama.cpp] {msg}", flush=True)


# --------------------------------------------------------------------------- platform / assets


def host() -> tuple[str, str]:
    """Return (os, arch) in llama.cpp release naming: os in {win, ubuntu, macos}, arch in {x64, arm64}."""
    sysname = sys.platform
    os_name = "win" if sysname.startswith("win") else "macos" if sysname == "darwin" else "ubuntu"
    mach = platform.machine().lower()
    arch = "arm64" if mach in ("arm64", "aarch64") else "x64"
    return os_name, arch


def tag_dir() -> Path:
    return paths.LLAMA_CPP / config.llama_cpp_tag()


def backend_dir(backend: str) -> Path:
    return tag_dir() / backend


def source_dir() -> Path:
    src = tag_dir() / "src"
    if not (src / "convert_hf_to_gguf.py").exists():
        _download_source(src)
    return src


def asset_pattern(backend: str, os_name: str, arch: str, tag: str) -> re.Pattern[str]:
    """Regex matching the release asset for a backend. Versions inside names (cuda-13.5) vary per release."""
    if os_name == "macos":
        # One macOS asset includes Metal + CPU.
        return re.compile(rf"^llama-{tag}-bin-macos-{arch}\.tar\.gz$")
    ext = r"\.zip" if os_name == "win" else r"\.tar\.gz"
    if backend == "cpu":
        mid = "-cpu" if os_name == "win" else ""
        return re.compile(rf"^llama-{tag}-bin-{os_name}{mid}-{arch}{ext}$")
    if os_name == "ubuntu" and backend in ("rocm", "cuda"):
        return re.compile(rf"^llama-{tag}-bin-ubuntu-{backend}-[\d.]+-{arch}{ext}$")
    if backend in ("rocm", "cuda"):
        return re.compile(rf"^llama-{tag}-bin-{os_name}-{backend}-[\d.]+-{arch}{ext}$")
    return re.compile(rf"^llama-{tag}-bin-{os_name}-{backend}-{arch}{ext}$")


@cache
def _release_assets() -> list[dict]:
    tag = config.llama_cpp_tag()
    r = httpx.get(f"{GITHUB_API}/releases/tags/{tag}", timeout=30, follow_redirects=True)
    r.raise_for_status()
    return r.json()["assets"]


def _download(url: str) -> bytes:
    with httpx.stream("GET", url, timeout=120, follow_redirects=True) as r:
        r.raise_for_status()
        return r.read()


def _extract(data: bytes, name: str, dest: Path) -> None:
    dest.mkdir(parents=True, exist_ok=True)
    if name.endswith(".zip"):
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            z.extractall(dest)
    else:
        with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as t:
            t.extractall(dest, filter="data")


def ensure_installed(backend: str) -> Path:
    dest = backend_dir(backend)
    if dest.exists() and any(dest.rglob("llama-bench*")):
        return dest
    os_name, arch = host()
    tag = config.llama_cpp_tag()
    pat = asset_pattern(backend, os_name, arch, tag)
    matches = [a for a in _release_assets() if pat.match(a["name"])]
    if not matches:
        raise RuntimeError(f"No llama.cpp {tag} release asset for backend={backend} on {os_name}-{arch}")
    asset = sorted(matches, key=lambda a: a["name"])[-1]  # newest toolkit version if several
    _log(f"downloading {asset['name']} ({asset['size'] // 1_000_000} MB)")
    _extract(_download(asset["browser_download_url"]), asset["name"], dest)
    if os_name != "win":
        for f in dest.rglob("llama-*"):
            if f.is_file():
                f.chmod(0o755)
    return dest


def _download_source(dest: Path) -> None:
    tag = config.llama_cpp_tag()
    _log(f"downloading source {tag} (converter + gguf-py)")
    data = _download(f"https://github.com/ggml-org/llama.cpp/archive/refs/tags/{tag}.tar.gz")
    prefix = f"llama.cpp-{tag}/"
    dest.mkdir(parents=True, exist_ok=True)
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as t:
        members = []
        for m in t.getmembers():
            rel = m.name[len(prefix):] if m.name.startswith(prefix) else None
            if rel and any(rel == s or rel.startswith(s) for s in SOURCE_MEMBERS):
                m.name = rel
                members.append(m)
        t.extractall(dest, members=members, filter="data")


@cache
def binary(name: str, backend: str) -> Path:
    ensure_installed(backend)
    exe = name + (".exe" if host()[0] == "win" else "")
    hits = sorted(backend_dir(backend).rglob(exe))
    if not hits:
        raise FileNotFoundError(f"{exe} not found for backend {backend}")
    return hits[0]


def installed_backends() -> list[str]:
    if not tag_dir().exists():
        return []
    return [p.name for p in tag_dir().iterdir() if p.is_dir() and p.name != "src" and any(p.rglob("llama-bench*"))]


def default_gpu_backend() -> str | None:
    os_name, _ = host()
    if os_name == "macos":
        return "metal"
    for b in installed_backends():
        if b in GPU_BACKENDS:
            return b
    return "vulkan"


def is_gpu(backend: str) -> bool:
    return backend in GPU_BACKENDS


def offload_args(backend: str) -> list[str]:
    """Arguments for full GPU offload, or pure CPU execution."""
    if is_gpu(backend):
        return ["-ngl", "999"]
    args = ["-ngl", "0"]
    if host()[0] == "macos":  # the macOS build also contains Metal; force CPU
        args += ["--device", "none"]
    return args


def exe_dir_for(backend: str) -> str:
    """macOS ships one build; CPU runs use it with GPU disabled."""
    return "metal" if host()[0] == "macos" and backend == "cpu" else backend


# --------------------------------------------------------------------------- running


@dataclass
class RunResult:
    cmd: list[str]
    returncode: int
    stdout: str
    stderr: str
    seconds: float
    log_path: Path | None = None
    timed_out: bool = False
    peak_rss_bytes: int = 0

    @property
    def ok(self) -> bool:
        return self.returncode == 0 and not self.timed_out

    @property
    def text(self) -> str:
        return self.stdout + "\n" + self.stderr


def run(tool: str, backend: str, args: list[str], timeout: float | None = 3600, log_name: str | None = None,
        check: bool = False) -> RunResult:
    """Run a llama.cpp tool to completion, sampling the child's peak RSS every 50 ms."""
    import psutil

    exe = binary(tool, exe_dir_for(backend))
    cmd = [str(exe), *args]
    t0 = time.perf_counter()
    peak = 0
    timed_out = False
    with tempfile.TemporaryFile() as fo, tempfile.TemporaryFile() as fe:
        p = subprocess.Popen(cmd, stdout=fo, stderr=fe, env=dict(os.environ))
        try:
            proc = psutil.Process(p.pid)
        except psutil.Error:
            proc = None
        while p.poll() is None:
            if proc is not None:
                with contextlib.suppress(psutil.Error):
                    peak = max(peak, proc.memory_info().rss)
            if timeout is not None and time.perf_counter() - t0 > timeout:
                p.kill()
                timed_out = True
                p.wait()
                break
            time.sleep(0.05)
        fo.seek(0)
        fe.seek(0)
        res = RunResult(cmd, p.returncode if not timed_out else -1, _s(fo.read()), _s(fe.read()),
                        time.perf_counter() - t0, timed_out=timed_out, peak_rss_bytes=peak)
    if log_name:
        paths.LOGS.mkdir(parents=True, exist_ok=True)
        lp = paths.LOGS / f"{log_name}.log"
        lp.write_text(f"$ {' '.join(cmd)}\n# rc={res.returncode} t={res.seconds:.1f}s\n--- stdout\n{res.stdout}\n--- stderr\n{res.stderr}",
                      encoding="utf-8")
        res.log_path = lp
    if check and not res.ok:
        raise RuntimeError(f"{tool} failed (rc={res.returncode}): {res.stderr[-2000:]}")
    return res


def _s(b: bytes | str | None) -> str:
    if b is None:
        return ""
    return b if isinstance(b, str) else b.decode("utf-8", "replace")


def version(backend: str) -> str:
    r = run("llama-cli", backend, ["--version"], timeout=60)
    m = re.search(r"version:\s*(\d+)\s*\(([0-9a-f]+)\)", r.text)
    return f"{m.group(1)} ({m.group(2)})" if m else config.llama_cpp_tag()


def list_devices(backend: str) -> list[dict]:
    r = run("llama-cli", backend, ["--list-devices"], timeout=60)
    return parse_devices(r.text)


# --------------------------------------------------------------------------- parsers

_DEVICE_RE = re.compile(r"^\s*(?P<id>[A-Za-z]+\d+):\s*(?P<name>.+?)\s*\((?P<total>\d+)\s*MiB,\s*(?P<free>\d+)\s*MiB free\)",
                        re.M)


def parse_devices(text: str) -> list[dict]:
    return [
        {"id": m["id"], "name": m["name"], "total_mib": int(m["total"]), "free_mib": int(m["free"])}
        for m in _DEVICE_RE.finditer(text)
    ]


def parse_bench_json(stdout: str) -> list[dict]:
    """llama-bench -o json prints one JSON array."""
    start = stdout.find("[")
    end = stdout.rfind("]")
    if start < 0 or end < 0:
        raise ValueError("no JSON array in llama-bench output")
    return json.loads(stdout[start:end + 1])


def parse_jsonl(stdout: str) -> list[dict]:
    out = []
    for line in stdout.splitlines():
        line = line.strip()
        if line.startswith("{") and line.endswith("}"):
            try:
                out.append(json.loads(line))
            except json.JSONDecodeError:
                continue
    return out


# Printed with -v (verbose), optionally behind a "0.00.476.613 I " timestamp/level prefix:
#   "load_tensors:      Vulkan0 model buffer size =   999.90 MiB"
#   "llama_kv_cache:    Vulkan0 KV buffer size =   112.00 MiB"
#   "sched_reserve:     Vulkan0 compute buffer size =   313.77 MiB"   (also RS / output buffers)
_BUFFER_RE = re.compile(
    r"^(?:[\d.]+\s+[A-Z]\s+)?(?P<src>\w+):\s+(?P<dev>[\w\-]+)\s+(?P<kind>model|KV|compute|RS|R|S|output)"
    r"\s+buffer size\s*=\s*(?P<mib>[\d.]+)\s*MiB",
    re.M,
)


@dataclass
class MemoryReport:
    """Memory buffers reported by llama.cpp, in bytes, keyed by kind then device."""
    buffers: dict[str, dict[str, float]] = field(default_factory=dict)

    def total(self, kind: str) -> float:
        return sum(self.buffers.get(kind, {}).values())

    def as_dict(self) -> dict:
        kinds = {k: self.total(k) for k in self.buffers}
        return {
            "weights_bytes": kinds.get("model", 0.0),
            "kv_bytes": kinds.get("KV", 0.0),
            "recurrent_state_bytes": kinds.get("RS", 0.0) + kinds.get("R", 0.0) + kinds.get("S", 0.0),
            "compute_bytes": kinds.get("compute", 0.0),
            "output_bytes": kinds.get("output", 0.0),
            "by_device": self.buffers,
        }


def parse_memory(text: str) -> MemoryReport:
    rep = MemoryReport()
    for m in _BUFFER_RE.finditer(text):
        kind = m["kind"]
        dev = m["dev"]
        b = float(m["mib"]) * 1024 * 1024
        # Later lines for the same kind/device (e.g. re-created contexts) replace earlier ones.
        rep.buffers.setdefault(kind, {})[dev] = b
    return rep
