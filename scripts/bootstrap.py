#!/usr/bin/env python3
"""One-command setup for LLM Internals Visualization (Specification section 11.2).

Works the same on Windows, Linux and macOS and uses only the Python standard library.

    python scripts/bootstrap.py                  # site + experiments (CPU PyTorch, GPU llama.cpp)
    python scripts/bootstrap.py --site-only      # just the website (no Python packages, no models)
    python scripts/bootstrap.py --backend vulkan --torch auto --prepare
"""

from __future__ import annotations

import argparse
import platform
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
EXP = ROOT / "experiments"

HINTS = {
    "node": "Install Node.js 22 LTS or newer: https://nodejs.org/ (Windows: winget install OpenJS.NodeJS.LTS; "
            "macOS: brew install node; Linux: your package manager or nvm).",
    "uv": "Install uv: https://docs.astral.sh/uv/getting-started/installation/ (Windows: winget install astral-sh.uv; "
          "macOS/Linux: curl -LsSf https://astral.sh/uv/install.sh | sh).",
    "git": "Install Git: https://git-scm.com/downloads",
}


def say(msg: str) -> None:
    print(f"\n==> {msg}", flush=True)


def which(name: str) -> str | None:
    return shutil.which(name) or shutil.which(name + ".cmd") or shutil.which(name + ".exe")


def run(cmd: list[str], cwd: Path) -> None:
    print("   $ " + " ".join(cmd), flush=True)
    try:
        subprocess.run(cmd, cwd=cwd, check=True)
    except subprocess.CalledProcessError as e:
        print()
        print(f"   x Command failed (exit code {e.returncode}): {' '.join(cmd)}")
        if sys.platform.startswith("win"):
            print("     On Windows this is often a file locked by a running dev server or editor;"
                  " stop `npm run dev` / preview servers and try again.")
        sys.exit(1)


def version_of(exe: str, *args: str) -> str:
    try:
        return subprocess.run([exe, *args], capture_output=True, text=True, timeout=30).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return ""


def check_prereqs(site_only: bool) -> dict[str, str]:
    say("Checking prerequisites")
    found: dict[str, str] = {}
    missing = []
    node = which("node")
    if node:
        v = version_of(node, "--version")
        major = int(v.lstrip("v").split(".")[0] or 0) if v else 0
        print(f"   node {v}")
        if major < 22:
            missing.append(("node", f"Node.js {v} is too old"))
        found["node"] = node
        found["npm"] = which("npm") or "npm"
    else:
        missing.append(("node", "Node.js not found"))
    if not site_only:
        uv = which("uv")
        if uv:
            print(f"   {version_of(uv, '--version')}")
            found["uv"] = uv
        else:
            missing.append(("uv", "uv not found"))
    print(f"   python {platform.python_version()} ({sys.executable})")
    if missing:
        for key, why in missing:
            print(f"   x {why}. {HINTS[key]}")
        sys.exit(1)
    return found


def default_backend() -> str:
    if sys.platform == "darwin":
        return "metal"
    return "vulkan"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--site-only", action="store_true", help="only install the website dependencies")
    ap.add_argument("--backend", default="auto", choices=["auto", "cpu", "vulkan", "metal", "rocm", "cuda"],
                    help="llama.cpp GPU backend to download in addition to the CPU build (default: auto)")
    ap.add_argument("--torch", default="cpu",
                    help="PyTorch build: cpu (default), auto, or a uv torch backend such as cu128 or rocm6.4")
    ap.add_argument("--prepare", action="store_true", help="also download and convert models (~30 GB, long)")
    ap.add_argument("--yes", action="store_true", help="do not ask before large downloads")
    args = ap.parse_args()

    tools = check_prereqs(args.site_only)

    say("Installing website dependencies (site/)")
    # `npm ci` deletes node_modules first, which fails on Windows while an editor (e.g. the VS Code Svelte
    # extension) holds a native module open. With an existing install, `npm install` honors the lockfile
    # and leaves unchanged files alone.
    if (SITE / "node_modules").exists():
        run([tools["npm"], "install", "--no-audit", "--no-fund"], SITE)
    else:
        run([tools["npm"], "ci", "--no-audit", "--no-fund"], SITE)

    if args.site_only:
        say("Done. Start the site with:  cd site && npm run dev")
        return 0

    say("Creating the experiments environment (experiments/, uv sync)")
    run([tools["uv"], "sync"], EXP)
    if args.torch != "cpu":
        say(f"Installing PyTorch for '{args.torch}'")
        run([tools["uv"], "pip", "install", "--reinstall", "torch", "--torch-backend", args.torch], EXP)

    backend = default_backend() if args.backend == "auto" else args.backend
    say(f"Downloading the pinned llama.cpp release (cpu + {backend})")
    code = (
        "from llmvis_exp.engines import llamacpp as l; l.ensure_installed('cpu'); "
        f"b='{backend}'; b!='cpu' and l.ensure_installed(l.exe_dir_for(b))"
    )
    try:
        run([tools["uv"], "run", "python", "-c", code], EXP)
    except subprocess.CalledProcessError:
        print(f"   ! Could not install the '{backend}' build; CPU experiments still work.")

    say("Environment report")
    run([tools["uv"], "run", "llmvis-exp", "env"], EXP)

    if args.prepare:
        ok = args.yes or input("\nDownload and convert all models now (~30 GB, can take an hour)? [y/N] ").strip().lower() == "y"
        if ok:
            run([tools["uv"], "run", "llmvis-exp", "prepare"], EXP)

    say("Done.")
    print("   Site:         cd site && npm run dev      (or press F5 in VS Code)")
    print("   Experiments:  cd experiments && uv run llmvis-exp prepare && uv run llmvis-exp run all --smoke")
    return 0


if __name__ == "__main__":
    sys.exit(main())
