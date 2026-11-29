"""Statistics, schema validation, config merging, reference quantizers and export helpers."""

import json

import numpy as np
import pytest

from llmvis_exp import config, export, gguf_io, paths, results, stats
from llmvis_exp.experiments import batching, speculative


def test_summarize():
    s = stats.summarize([1, 2, 3, 4, 100])
    assert s["median"] == 3 and s["min"] == 1 and s["max"] == 100 and s["n"] == 5
    assert s["p25"] == 2 and s["p75"] == 4


def test_summarize_empty():
    assert stats.summarize([]) is None


def test_record_failure_has_no_summary():
    r = stats.record({"a": 1}, "decode_tps", "tokens/s", [], status="oom", message="x" * 5000)
    assert r["summary"] is None and len(r["message"]) == 2000


def test_run_document_validates(tmp_path, monkeypatch):
    monkeypatch.setattr(paths, "RESULTS", tmp_path)
    env = {"timestamp": "2026-11-29T00:00:00+00:00", "os": {}, "cpu": {}}
    run = results.Run("context_length", "vulkan", {"part": "main"}, env, smoke=True)
    run.add(stats.record({"n_ctx": 256}, "decode_tps", "tokens/s", [1.0, 2.0]))
    p = run.save()
    doc = json.loads(p.read_text(encoding="utf-8"))
    assert doc["records"][0]["summary"]["median"] == 1.5


def test_invalid_document_rejected():
    with pytest.raises(ValueError):
        results.validate({"schema_version": 1, "experiment": "nope"})


def test_smoke_config_overrides():
    full = config.experiment_config("context_length")
    smoke = config.experiment_config("context_length", smoke=True)
    assert smoke["protocol"]["reps"] == 1
    assert len(smoke["contexts"]) < len(full["contexts"])
    assert smoke["kv_quant"]["model"] == full["kv_quant"]["model"]  # deep merge keeps untouched keys


def test_q4_0_reference_known_block():
    x = np.linspace(-1.0, 0.5, 32, dtype=np.float32)
    q, d, deq = gguf_io.quantize_q4_0(x)
    assert q.min() >= -8 and q.max() <= 7
    assert q[0] == -8  # the largest-magnitude value maps to -8
    assert np.max(np.abs(deq - x)) <= abs(d) / 2 + 1e-6


def test_q8_0_reference_error_bound():
    rng = np.random.default_rng(0)
    x = rng.normal(0, 0.02, 32).astype(np.float32)
    q, d, deq = gguf_io.quantize_q8_0(x)
    assert np.abs(q).max() == 127
    assert np.max(np.abs(deq - x)) <= d / 2 + 1e-6


@pytest.mark.skipif(not config.model("qwen3-1.7b").gguf_path("q4_0").exists(), reason="GGUF files not prepared")
def test_reference_quantizers_match_llama_cpp():
    """Our NumPy Q8_0/Q4_0 must reproduce llama-quantize's stored values bit-for-bit (Spec §5.7)."""
    spec = config.model("qwen3-1.7b")
    name = "blk.14.attn_q.weight"
    w16, _ = gguf_io.read_tensor(spec.gguf_path("f16"), name)
    for var, fn in (("q8_0", gguf_io.quantize_q8_0), ("q4_0", gguf_io.quantize_q4_0)):
        stored, _ = gguf_io.read_tensor(spec.gguf_path(var), name)
        for row in (0, 7, 1000):
            for b in (0, 5, 63):
                sl = slice(b * 32, (b + 1) * 32)
                _, _, deq = fn(w16[row, sl])
                np.testing.assert_allclose(deq, stored[row, sl], rtol=0, atol=1e-7, err_msg=f"{var} row {row} block {b}")


def test_export_stat_formats():
    ok = stats.record({}, "m", "u", [1, 2, 3])
    assert export.stat(ok) == {"m": 2.0, "lo": 1.5, "hi": 2.5, "n": 3}
    bad = stats.record({}, "m", "u", [], status="oom", message="line1\nout of memory")
    assert export.stat(bad) == {"status": "oom", "msg": "out of memory"}
    assert export.stat(None) == {"status": "missing"}


def test_speculative_classification():
    step = {"n_accepted": 4, "drafts": [{"accepted": True, "p_target": 0.2, "q_draft": 0.5}] * 4}
    assert speculative.classify(step, 4, sampling=True) == ["all_accepted", "probabilistic_accept"]
    assert speculative.classify({"n_accepted": 0, "drafts": []}, 4, sampling=False) == ["first_rejected"]
    assert speculative.classify({"n_accepted": 2, "drafts": []}, 4, sampling=False) == ["partial"]


def test_batching_trace_is_deterministic_and_bounded():
    cfg = config.experiment_config("batching", smoke=True)
    toks = list(range(5000))
    a = batching.make_trace(cfg, toks, rate=2.0)
    b = batching.make_trace(cfg, toks, rate=2.0)
    assert [(r.arrival, len(r.prompt), r.out_len) for r in a] == [(r.arrival, len(r.prompt), r.out_len) for r in b]
    lo, hi = cfg["replay"]["prompt_range"]
    assert all(lo <= len(r.prompt) <= hi for r in a)
    assert a[0].arrival == 0.0 and all(x.arrival <= y.arrival for x, y in zip(a, a[1:], strict=False))


def test_occupancy_padded_reserves_rectangle():
    r = batching.Request(0, 0.0, [1] * 10, 2)
    r.dispatch, r.first_token, r.own_done, r.delivered = 0.0, 0.1, 0.2, 0.5
    r.sent_prompt_len, r.sent_out_len, r.token_times = 20, 5, [0.1, 0.2]
    occ = batching.occupancy_series([r], "static", 0.6, 0.1)
    assert max(occ["reserved"]) == 25
    assert max(occ["used"]) <= 25
