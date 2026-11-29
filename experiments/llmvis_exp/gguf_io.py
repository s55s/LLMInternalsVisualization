"""Reading GGUF tensors via llama.cpp's own gguf-py (from the pinned source tag), plus reference
round-to-nearest quantizers that mirror ggml's Q8_0 / Q4_0 reference implementations exactly."""

from __future__ import annotations

import sys
from functools import cache
from pathlib import Path

import numpy as np

QK = 32  # values per block for Q8_0 and Q4_0


@cache
def gguf_module():
    from .engines import llamacpp

    gp = str(llamacpp.source_dir() / "gguf-py")
    if gp not in sys.path:
        sys.path.insert(0, gp)
    import gguf  # type: ignore[import-not-found]

    return gguf


def read_tensor(path: Path, name: str) -> tuple[np.ndarray, str]:
    """Return (dequantized float32 matrix [rows, cols], ggml type name) for one tensor."""
    gguf = gguf_module()
    reader = gguf.GGUFReader(str(path))
    for t in reader.tensors:
        if t.name == name:
            qtype = gguf.GGMLQuantizationType(int(t.tensor_type))
            data = np.asarray(t.data)
            if qtype in (gguf.GGMLQuantizationType.F32, gguf.GGMLQuantizationType.F16):
                mat = data.astype(np.float32)
            else:
                mat = gguf.quants.dequantize(data, qtype).astype(np.float32)
            cols = int(t.shape[0])  # GGUF stores ne[0] (the contiguous dimension) first
            return mat.reshape(-1, cols), qtype.name
    raise KeyError(f"tensor {name} not found in {path}")


def read_imatrix(path: Path, tensor: str) -> np.ndarray:
    """Mean squared activation per input column for `tensor`, from a GGUF imatrix file."""
    gguf = gguf_module()
    reader = gguf.GGUFReader(str(path))
    by_name = {t.name: np.asarray(t.data, dtype=np.float64) for t in reader.tensors}
    s2 = by_name.get(f"{tensor}.in_sum2")
    cnt = by_name.get(f"{tensor}.counts")
    if s2 is None or cnt is None:
        raise KeyError(f"imatrix entry for {tensor} not found")
    return (s2.reshape(-1) / max(float(np.asarray(cnt).reshape(-1)[0]), 1.0)).astype(np.float32)


# --------------------------------------------------------------------------- reference quantizers


def _f16(x: np.ndarray | float) -> np.ndarray:
    return np.asarray(x, dtype=np.float32).astype(np.float16).astype(np.float32)


F32 = np.float32


def _roundf(v: np.ndarray) -> np.ndarray:
    """C roundf: round half away from zero (numpy's round is half-to-even)."""
    return np.sign(v) * np.floor(np.abs(v) + F32(0.5))


def quantize_q8_0(block: np.ndarray) -> tuple[np.ndarray, float, np.ndarray]:
    """ggml quantize_row_q8_0_ref, in float32 like the C code: d = amax/127, q = roundf(x/d)."""
    x = np.asarray(block, dtype=F32)
    amax = F32(np.max(np.abs(x)))
    d = F32(amax / F32(127.0))
    inv = F32(1.0) / d if d else F32(0.0)
    q = _roundf((x * inv).astype(F32)).astype(np.int8)
    d16 = float(_f16(d))
    return q, d16, q.astype(F32) * F32(d16)


def quantize_q4_0(block: np.ndarray) -> tuple[np.ndarray, float, np.ndarray]:
    """ggml quantize_row_q4_0_ref, in float32: the value with the largest magnitude maps to -8.
    d = max / -8, q = min(15, (int8)(x/d + 8.5)); stored nibble q represents q - 8."""
    x = np.asarray(block, dtype=F32)
    idx = int(np.argmax(np.abs(x)))
    mx = F32(x[idx])
    d = F32(mx / F32(-8.0))
    inv = F32(1.0) / d if d else F32(0.0)
    q = np.minimum(15, np.trunc((x * inv + F32(8.5)).astype(F32)).astype(np.int32))
    d16 = float(_f16(d))
    signed = q - 8
    return signed.astype(np.int8), d16, signed.astype(F32) * F32(d16)


def quantize_symmetric(x: np.ndarray, bits: int, scale_from: float) -> tuple[np.ndarray, float, np.ndarray]:
    """Generic symmetric absmax quantization with an externally chosen range (per-tensor demo)."""
    qmax = 2 ** (bits - 1) - 1
    d = scale_from / qmax if scale_from else 1.0
    q = np.clip(np.round(np.asarray(x, dtype=np.float32) / d), -qmax - 1, qmax).astype(np.int32)
    return q, d, q.astype(np.float32) * d
