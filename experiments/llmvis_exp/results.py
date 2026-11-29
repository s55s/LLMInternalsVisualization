"""Writing, validating and locating raw result files (Specification §6.1)."""

from __future__ import annotations

import datetime as dt
import json
import secrets
from functools import cache
from pathlib import Path
from typing import Any

import jsonschema

from . import paths

SCHEMA_VERSION = 1


@cache
def _validator() -> jsonschema.Draft202012Validator:
    schema = json.loads((paths.SCHEMAS / "result.schema.json").read_text(encoding="utf-8"))
    return jsonschema.Draft202012Validator(schema)


def validate(doc: dict[str, Any]) -> None:
    errors = sorted(_validator().iter_errors(doc), key=lambda e: list(e.path))
    if errors:
        msg = "; ".join(f"{'/'.join(map(str, e.path))}: {e.message}" for e in errors[:5])
        raise ValueError(f"result does not match schema: {msg}")


def new_run_id(tag: str) -> str:
    ts = dt.datetime.now(dt.UTC).strftime("%Y-%m-%dT%H-%M-%SZ")
    safe = "".join(c if c.isalnum() or c == "-" else "-" for c in tag.lower())
    return f"{ts}_{safe}_{secrets.token_hex(3)}"


class Run:
    """Accumulates records for one experiment run, then validates and writes them."""

    def __init__(self, experiment: str, backend: str, parameters: dict[str, Any], environment: dict[str, Any],
                 smoke: bool = False):
        self.doc: dict[str, Any] = {
            "schema_version": SCHEMA_VERSION,
            "experiment": experiment,
            "run_id": new_run_id(f"{backend}{'-smoke' if smoke else ''}"),
            "backend": backend,
            "smoke": smoke,
            "environment": environment,
            "parameters": parameters,
            "records": [],
            "artifacts": {},
        }

    @property
    def run_id(self) -> str:
        return self.doc["run_id"]

    def add(self, rec: dict[str, Any]) -> None:
        self.doc["records"].append(rec)

    def extend(self, recs: list[dict[str, Any]]) -> None:
        self.doc["records"].extend(recs)

    def artifact(self, key: str, value: Any) -> None:
        self.doc["artifacts"][key] = value

    def path(self) -> Path:
        return paths.RESULTS / self.doc["experiment"] / f"{self.run_id}.json"

    def save(self) -> Path:
        validate(self.doc)
        p = self.path()
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(self.doc, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
        shown = p.relative_to(paths.REPO_ROOT) if p.is_relative_to(paths.REPO_ROOT) else p
        print(f"[results] wrote {shown} ({len(self.doc['records'])} records)", flush=True)
        return p


def list_runs(experiment: str) -> list[Path]:
    d = paths.RESULTS / experiment
    return sorted(d.glob("*.json")) if d.exists() else []


def load(p: Path) -> dict[str, Any]:
    return json.loads(p.read_text(encoding="utf-8"))


def latest(experiment: str, backend: str | None = None, include_smoke: bool = False) -> dict[str, Any] | None:
    for p in reversed(list_runs(experiment)):
        doc = load(p)
        if doc.get("smoke") and not include_smoke:
            continue
        if backend and doc.get("backend") != backend:
            continue
        return doc
    return None
