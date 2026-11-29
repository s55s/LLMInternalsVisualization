"""`llmvis-exp` command line (Specification §5.11)."""

from __future__ import annotations

import argparse
import json
import sys
import time
import traceback
from collections.abc import Callable
from dataclasses import dataclass

from . import config, env, paths
from .engines import llamacpp
from .results import Run


@dataclass
class Part:
    """One runnable part of an experiment, producing one result file."""
    name: str
    engine: str                    # "llama.cpp" | "torch" | "cpu-once"
    fn: Callable[[Run, dict, str], None]
    once: bool = False             # run only for the first resolved backend


def _parts(experiment: str) -> list[Part]:
    from .experiments import (
        batching,
        context_length,
        internals,
        kv_cache,
        quantization,
        speculative,
        tokenizers,
    )

    def quality_and_interval(run: Run, cfg: dict, backend: str) -> None:
        quantization.run_quality(run, cfg, backend)
        try:
            run.artifact("interval", quantization.interval_artifact(cfg))
        except Exception as e:  # noqa: BLE001
            print(f"  interval artifact failed: {e}")
            traceback.print_exc()

    return {
        "internals": [Part("main", "cpu-once", internals.run, once=True)],
        "tokenizers": [Part("main", "cpu-once", tokenizers.run, once=True)],
        "kv_cache": [Part("main", "torch", kv_cache.run)],
        "context_length": [Part("main", "llama.cpp", context_length.run)],
        "quantization": [Part("main", "llama.cpp", quantization.run),
                         Part("quality", "llama.cpp", quality_and_interval, once=True)],
        "speculative": [Part("timing", "llama.cpp", speculative.run),
                        Part("traces", "cpu-once", lambda r, c, b: speculative.run_traces(r, c), once=True)],
        "batching": [Part("surface", "llama.cpp", batching.run_surface),
                     Part("replay", "llama.cpp", batching.run_replay)],
    }[experiment]


EXPERIMENTS = ["internals", "tokenizers", "context_length", "kv_cache", "quantization", "speculative", "batching"]


def resolve_backends(choice: str, engine: str) -> list[str]:
    """Map --backend to concrete backends for an engine. GPU first so 'once' parts prefer the GPU."""
    if engine == "cpu-once":
        return ["cpu"]
    if engine == "torch":
        from .engines import hf

        wanted = {"cpu": ["cpu"], "gpu": ["gpu"], "all": ["gpu", "cpu"]}.get(choice, [choice])
        return [b for b in wanted if hf.resolve_device(b)]
    gpu = llamacpp.default_gpu_backend()
    if choice == "cpu":
        return ["cpu"]
    if choice == "gpu":
        return [gpu] if gpu else []
    if choice == "all":
        return [b for b in (gpu, "cpu") if b]
    return [choice]


def cmd_run(args: argparse.Namespace) -> int:
    paths.ensure_dirs()
    names = EXPERIMENTS if args.experiment == "all" else [args.experiment]
    environment = env.capture()
    print(f"Environment: {env.summary_line(environment)}")
    failures = 0
    for name in names:
        cfg = config.experiment_config(name, smoke=args.smoke, reps=args.reps)
        for part in _parts(name):
            backends = resolve_backends(args.backend, part.engine)
            if part.once:
                backends = backends[:1]
            if not backends:
                print(f"== {name}/{part.name}: no usable backend for '{args.backend}', skipped")
                continue
            for backend in backends:
                if part.engine == "llama.cpp":
                    llamacpp.ensure_installed(llamacpp.exe_dir_for(backend))
                print(f"== {name}/{part.name} on {backend}{' (smoke)' if args.smoke else ''}", flush=True)
                params = {**cfg, "part": part.name}
                run = Run(name, backend, params, environment, smoke=args.smoke)
                t0 = time.perf_counter()
                try:
                    part.fn(run, cfg, backend)
                except Exception as e:  # noqa: BLE001 - keep going with other parts
                    failures += 1
                    print(f"!! {name}/{part.name} on {backend} failed: {e}")
                    traceback.print_exc()
                    run.artifact("fatal_error", f"{type(e).__name__}: {e}")
                run.artifact("duration_s", round(time.perf_counter() - t0, 1))
                run.save()
    return 1 if failures else 0


def cmd_env(args: argparse.Namespace) -> int:
    e = env.capture()
    if args.json:
        print(json.dumps(e, indent=2))
        return 0
    print(env.summary_line(e))
    print(f"  OS:        {e['os']['system']} {e['os']['release']} ({e['os']['machine']})")
    print(f"  CPU:       {e['cpu']['name']}, {e['cpu']['physical_cores']} cores / {e['cpu']['logical_cores']} threads")
    print(f"  RAM:       {e['ram_bytes'] / 2**30:.1f} GiB   power profile: {e.get('power_profile')}")
    t = e["torch"]
    print(f"  PyTorch:   {t.get('version')} devices={t.get('devices')} {t.get('gpu_runtime', '')}")
    lc = e.get("llama_cpp", {})
    print(f"  llama.cpp: {lc.get('tag')}")
    for b, info in lc.get("backends", {}).items():
        devs = ", ".join(f"{d['name']} ({d['total_mib']} MiB)" for d in info.get("devices", [])) or "CPU only"
        print(f"     {b:8s} {info.get('version', info.get('error'))}: {devs}")
    if not lc.get("backends"):
        print("     (no llama.cpp backends installed — run `llmvis-exp prepare` or scripts/bootstrap.py)")
    return 0


def cmd_prepare(args: argparse.Namespace) -> int:
    from . import models

    models.prepare(args.models or None, backend=args.backend, download_only=args.download_only)
    return 0


def cmd_export(args: argparse.Namespace) -> int:
    from . import export

    return export.main(include_smoke=args.include_smoke)


def cmd_report(args: argparse.Namespace) -> int:
    from . import report

    print(report.markdown(include_smoke=args.include_smoke))
    return 0


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="llmvis-exp", description="LLM Internals Visualization experiments")
    sub = p.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("env", help="print the environment report")
    s.add_argument("--json", action="store_true")
    s.set_defaults(fn=cmd_env)

    s = sub.add_parser("prepare", help="download, convert and quantize models (idempotent)")
    s.add_argument("--models", nargs="*", choices=[m.id for m in config.all_models()])
    s.add_argument("--backend", default=None, help="backend for importance-matrix computation (default: GPU)")
    s.add_argument("--download-only", action="store_true")
    s.set_defaults(fn=cmd_prepare)

    s = sub.add_parser("run", help="run experiments")
    s.add_argument("experiment", choices=[*EXPERIMENTS, "all"])
    s.add_argument("--backend", default="all", help="cpu | gpu | all | vulkan | metal | rocm | cuda")
    s.add_argument("--smoke", action="store_true", help="tiny grid, 1 repetition")
    s.add_argument("--reps", type=int, default=None)
    s.set_defaults(fn=cmd_run)

    s = sub.add_parser("export", help="convert results into site data")
    s.add_argument("--include-smoke", action="store_true", help="allow smoke runs when no full run exists")
    s.set_defaults(fn=cmd_export)

    s = sub.add_parser("report", help="Markdown summary of the latest runs")
    s.add_argument("--include-smoke", action="store_true")
    s.set_defaults(fn=cmd_report)

    args = p.parse_args(argv)
    return int(args.fn(args) or 0)


if __name__ == "__main__":
    sys.exit(main())
