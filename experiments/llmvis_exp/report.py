"""Human-readable Markdown summary of the latest runs (`llmvis-exp report`)."""

from __future__ import annotations

from . import export


def _fmt(s: dict) -> str:
    if "m" in s:
        return f"{s['m']:.4g} [{s['lo']:.4g}–{s['hi']:.4g}]"
    return s.get("status", "?")


def markdown(include_smoke: bool = False) -> str:
    lines = ["# llmvis-exp report", ""]
    for name in ["internals", "tokenizers", "context_length", "kv_cache", "quantization", "speculative", "batching"]:
        runs = export.select_runs(name, include_smoke)
        lines.append(f"## {name}")
        if not runs:
            lines += ["_no runs_", ""]
            continue
        for (part, backend), doc in sorted(runs.items()):
            ok = sum(1 for r in doc["records"] if r["status"] == "ok")
            bad = [r for r in doc["records"] if r["status"] != "ok"]
            lines.append(f"- **{part} / {backend}** `{doc['run_id']}`{' (smoke)' if doc.get('smoke') else ''}: "
                         f"{ok} ok, {len(bad)} not ok, {doc['artifacts'].get('duration_s', '?')} s")
            for r in bad[:5]:
                msg = (r.get("message") or "").strip().splitlines()
                lines.append(f"  - {r['status']}: {r['metric']} {r['config']} {msg[-1][:120] if msg else ''}")
            shown = 0
            for r in doc["records"]:
                if r["status"] == "ok" and r.get("summary") and shown < 6:
                    lines.append(f"  - {r['metric']} ({r['unit']}) {r['config']}: {_fmt(export.stat(r))}")
                    shown += 1
        lines.append("")
    return "\n".join(lines)
