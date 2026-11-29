"""Hardware/software environment capture (Specification §5.3 item 2)."""

from __future__ import annotations

import datetime as dt
import json
import platform
import re
import subprocess
import sys
from functools import cache
from typing import Any

import psutil

from . import config
from .engines import llamacpp


def _cmd(args: list[str]) -> str:
    try:
        enc = "oem" if sys.platform.startswith("win") else "utf-8"
        return subprocess.run(args, capture_output=True, text=True, encoding=enc, errors="replace", timeout=20).stdout
    except (OSError, subprocess.SubprocessError):
        return ""


@cache
def cpu_name() -> str:
    if sys.platform.startswith("win"):
        out = _cmd(["powershell", "-NoProfile", "-Command", "(Get-CimInstance Win32_Processor).Name"])
        if out.strip():
            return out.strip().splitlines()[0].strip()
    elif sys.platform == "darwin":
        out = _cmd(["sysctl", "-n", "machdep.cpu.brand_string"])
        if out.strip():
            return out.strip()
    else:
        try:
            with open("/proc/cpuinfo", encoding="utf-8") as f:
                m = re.search(r"model name\s*:\s*(.+)", f.read())
                if m:
                    return m.group(1).strip()
        except OSError:
            pass
    return platform.processor() or "unknown"


# Built-in Windows power plans by GUID. Recording the GUID's meaning instead of the localized display name
# keeps results language-independent (and avoids publishing the system locale).
_WIN_POWER_PLANS = {
    "381b4222-f694-41f0-9685-ff5bb260df2e": "balanced",
    "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c": "high performance",
    "a1841308-3541-4fab-bc81-f71556f20b4a": "power saver",
    "e9a42b02-d5df-448d-aa00-03f14749eb61": "ultimate performance",
}


def power_profile() -> str | None:
    if sys.platform.startswith("win"):
        out = _cmd(["powercfg", "/getactivescheme"])
        m = re.search(r"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})", out, re.I)
        return _WIN_POWER_PLANS.get(m.group(1).lower(), "custom") if m else None
    if sys.platform.startswith("linux"):
        out = _cmd(["powerprofilesctl", "get"])
        return out.strip() or None
    return None


def torch_info() -> dict[str, Any]:
    try:
        import torch
    except ImportError:
        return {"available": False}
    info: dict[str, Any] = {"version": torch.__version__, "devices": ["cpu"]}
    if torch.cuda.is_available():
        hip = getattr(torch.version, "hip", None)
        info["devices"].append("cuda")
        info["cuda_device"] = torch.cuda.get_device_name(0)
        info["gpu_runtime"] = f"ROCm/HIP {hip}" if hip else f"CUDA {torch.version.cuda}"
    if getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
        info["devices"].append("mps")
    if hasattr(torch, "xpu") and torch.xpu.is_available():
        info["devices"].append("xpu")
    try:
        import transformers

        info["transformers"] = transformers.__version__
    except ImportError:
        pass
    return info


def gpu_device_from_torch() -> str | None:
    devs = torch_info().get("devices", [])
    for d in ("cuda", "mps", "xpu"):
        if d in devs:
            return d
    return None


@cache
def llama_cpp_info() -> dict[str, Any]:
    info: dict[str, Any] = {"tag": config.llama_cpp_tag(), "backends": {}}
    for b in llamacpp.installed_backends():
        try:
            info["backends"][b] = {"version": llamacpp.version(b), "devices": llamacpp.list_devices(b)}
        except Exception as e:  # noqa: BLE001 - report, don't fail
            info["backends"][b] = {"error": str(e)}
    return info


def capture(include_llama_cpp: bool = True) -> dict[str, Any]:
    vm = psutil.virtual_memory()
    env: dict[str, Any] = {
        "timestamp": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"),
        "os": {"system": platform.system(), "release": platform.release(), "version": platform.version(),
               "machine": platform.machine()},
        "cpu": {"name": cpu_name(), "physical_cores": psutil.cpu_count(logical=False),
                "logical_cores": psutil.cpu_count(logical=True)},
        "ram_bytes": vm.total,
        "power_profile": power_profile(),
        "python": sys.version.split()[0],
        "torch": torch_info(),
    }
    if include_llama_cpp:
        env["llama_cpp"] = llama_cpp_info()
    from . import models  # local import: avoid cycle

    env["models"] = {m.id: {"repo": m.repo, "revision": m.revision} for m in config.all_models()}
    env["gguf"] = models.load_lock().get("gguf", {})
    return env


def default_threads() -> int:
    return psutil.cpu_count(logical=False) or 4


def summary_line(env: dict[str, Any]) -> str:
    gpus = []
    for b, info in env.get("llama_cpp", {}).get("backends", {}).items():
        for d in info.get("devices", []):
            gpus.append(f"{d['name']} ({b})")
    return f"{env['cpu']['name']}, {env['ram_bytes'] / 2**30:.0f} GB RAM" + (f", {', '.join(gpus)}" if gpus else "")


if __name__ == "__main__":  # pragma: no cover
    print(json.dumps(capture(), indent=2))
