"""Managing a llama-server process for the speculative decoding and batching experiments."""

from __future__ import annotations

import contextlib
import os
import socket
import subprocess
import time
from pathlib import Path

import httpx

from .. import paths
from . import llamacpp


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


class ServerError(RuntimeError):
    def __init__(self, msg: str, log_tail: str = ""):
        super().__init__(msg)
        self.log_tail = log_tail


class LlamaServer:
    """Context manager: starts llama-server, waits until healthy, stops it on exit."""

    def __init__(self, backend: str, args: list[str], log_name: str, startup_timeout: float = 300):
        self.backend = backend
        self.args = args
        self.port = free_port()
        self.log_path: Path = paths.LOGS / f"{log_name}.log"
        self.startup_timeout = startup_timeout
        self.proc: subprocess.Popen | None = None
        self._log = None

    @property
    def url(self) -> str:
        return f"http://127.0.0.1:{self.port}"

    def log_text(self) -> str:
        try:
            return self.log_path.read_text(encoding="utf-8", errors="replace")
        except OSError:
            return ""

    def __enter__(self) -> LlamaServer:
        exe = llamacpp.binary("llama-server", llamacpp.exe_dir_for(self.backend))
        cmd = [str(exe), *self.args, "--host", "127.0.0.1", "--port", str(self.port)]
        paths.LOGS.mkdir(parents=True, exist_ok=True)
        self._log = self.log_path.open("w", encoding="utf-8", errors="replace")
        self._log.write("$ " + " ".join(cmd) + "\n")
        self._log.flush()
        self.proc = subprocess.Popen(cmd, stdout=self._log, stderr=subprocess.STDOUT, env=dict(os.environ))
        t0 = time.perf_counter()
        while True:
            if self.proc.poll() is not None:
                self._close_log()
                raise ServerError(f"llama-server exited with code {self.proc.returncode}", self.log_text()[-3000:])
            try:
                r = httpx.get(f"{self.url}/health", timeout=2)
                if r.status_code == 200:
                    break
            except httpx.HTTPError:
                pass
            if time.perf_counter() - t0 > self.startup_timeout:
                self.__exit__(None, None, None)
                raise ServerError("llama-server did not become healthy", self.log_text()[-3000:])
            time.sleep(0.25)
        return self

    def _close_log(self) -> None:
        if self._log:
            self._log.close()
            self._log = None

    def __exit__(self, *exc: object) -> None:
        if self.proc and self.proc.poll() is None:
            self.proc.terminate()
            try:
                self.proc.wait(timeout=20)
            except subprocess.TimeoutExpired:
                self.proc.kill()
                self.proc.wait()
        self._close_log()

    # ------------------------------------------------------------------ helpers

    def completion(self, payload: dict, timeout: float = 600) -> dict:
        r = httpx.post(f"{self.url}/completion", json=payload, timeout=timeout)
        r.raise_for_status()
        return r.json()

    def tokenize(self, text: str) -> list[int]:
        r = httpx.post(f"{self.url}/tokenize", json={"content": text}, timeout=60)
        r.raise_for_status()
        return list(r.json()["tokens"])

    def slots(self) -> list[dict]:
        with contextlib.suppress(httpx.HTTPError):
            r = httpx.get(f"{self.url}/slots", timeout=5)
            if r.status_code == 200:
                return list(r.json())
        return []
