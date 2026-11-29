"""Parsers are tested against output captured from the pinned llama.cpp release (b12619)."""

from pathlib import Path

import pytest

from llmvis_exp.engines import llamacpp
from llmvis_exp.experiments.quantization import parse_perplexity

FIX = Path(__file__).parent / "fixtures"


def test_parse_bench_json():
    rows = llamacpp.parse_bench_json((FIX / "bench_pp64.json").read_text(encoding="utf-8"))
    assert len(rows) == 1
    r = rows[0]
    assert r["n_prompt"] == 64 and r["n_gen"] == 0
    assert len(r["samples_ts"]) == len(r["samples_ns"]) == 2
    assert r["avg_ts"] > 0


def test_parse_bench_json_with_noise_around():
    text = "some log line\n" + (FIX / "bench_pp64.json").read_text(encoding="utf-8") + "\ntrailing"
    assert llamacpp.parse_bench_json(text)[0]["n_prompt"] == 64


def test_parse_batched_bench_jsonl():
    rows = llamacpp.parse_jsonl((FIX / "batched_bench.jsonl").read_text(encoding="utf-8"))
    assert [r["pl"] for r in rows] == [1, 4]
    assert all({"speed_tg", "t_tg", "speed_pp"} <= r.keys() for r in rows)


def test_parse_memory_vulkan():
    rep = llamacpp.parse_memory((FIX / "memory_vulkan_qwen3-1.7b_q4_0_c1024.log").read_text(encoding="utf-8"))
    d = rep.as_dict()
    mib = 1024 * 1024
    assert d["kv_bytes"] == pytest.approx(112.00 * mib)
    # weights split across devices: GPU copy + host-mapped token embeddings
    assert d["weights_bytes"] == pytest.approx((999.90 + 243.43) * mib)
    assert d["compute_bytes"] == pytest.approx((313.77 + 17.02) * mib)
    assert set(rep.buffers["model"]) == {"Vulkan0", "CPU_Mapped"}


def test_kv_formula_matches_measured_buffer():
    # 2 (K,V) x 28 layers x 8 kv heads x 128 head_dim x 2 bytes (f16) x 1024 cells
    assert 2 * 28 * 8 * 128 * 2 * 1024 == 112 * 1024 * 1024


def test_parse_memory_ignores_debug_is_lines():
    text = "0.00.891.757 D ~llama_context:    Vulkan0 compute buffer size is 313.7656 MiB, matches expectation"
    assert llamacpp.parse_memory(text).buffers == {}


def test_parse_devices():
    devs = llamacpp.parse_devices((FIX / "list_devices_vulkan.txt").read_text(encoding="utf-8", errors="replace"))
    assert devs and devs[0]["id"] == "Vulkan0"
    assert devs[0]["total_mib"] > 1000


def test_parse_perplexity_kld_mode():
    vals = parse_perplexity((FIX / "perplexity_kld_q8_0.log").read_text(encoding="utf-8"))
    assert vals["ppl"] == pytest.approx(8.588203)
    assert vals["kld"] == pytest.approx(0.005701)
    assert 0 < vals["same_top_pct"] <= 100


def test_parse_perplexity_plain_mode():
    vals = parse_perplexity("Final estimate: PPL = 8.5173 +/- 0.73200")
    assert vals == {"ppl": 8.5173, "ppl_err": 0.732}


@pytest.mark.parametrize(
    ("backend", "os_name", "arch", "name"),
    [
        ("cpu", "win", "x64", "llama-b12619-bin-win-cpu-x64.zip"),
        ("vulkan", "win", "x64", "llama-b12619-bin-win-vulkan-x64.zip"),
        ("rocm", "win", "x64", "llama-b12619-bin-win-rocm-10.0-x64.zip"),
        ("cuda", "win", "x64", "llama-b12619-bin-win-cuda-13.5-x64.zip"),
        ("cpu", "ubuntu", "x64", "llama-b12619-bin-ubuntu-x64.tar.gz"),
        ("vulkan", "ubuntu", "x64", "llama-b12619-bin-ubuntu-vulkan-x64.tar.gz"),
        ("rocm", "ubuntu", "x64", "llama-b12619-bin-ubuntu-rocm-10.0-x64.tar.gz"),
        ("metal", "macos", "arm64", "llama-b12619-bin-macos-arm64.tar.gz"),
    ],
)
def test_asset_patterns(backend, os_name, arch, name):
    assert llamacpp.asset_pattern(backend, os_name, arch, "b12619").match(name)


def test_cpu_pattern_does_not_match_gpu_assets():
    pat = llamacpp.asset_pattern("cpu", "ubuntu", "x64", "b12619")
    assert not pat.match("llama-b12619-bin-ubuntu-vulkan-x64.tar.gz")
