"""End-to-end integration test: All 3 Real Compiled Solidity Bytecodes -> Rust REVM -> 6-Epoch Co-Evolution -> Public Verifier PASS."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from stressevm.neurons.validator import evaluate_epoch_deterministic, run_local_coevolution_demo
from stressevm.protocol.models import RiskParams


def test_e2e_real_revm_coevolution_3_pools_and_public_verifier(tmp_path: Path):
    receipts = run_local_coevolution_demo(epochs=6, receipts_dir=tmp_path, num_pools=3)
    assert len(receipts) == 6

    seen_pools = {r.envelope["pool_id"] for r in receipts}
    assert seen_pools == {0, 1, 2}, f"Expected all 3 pools exercised across 6 epochs, got {seen_pools}"

    for r in receipts:
        # Both Red-Team Sybil (UID 99) AND Blue-Team Sybil (UID 98) must ALWAYS earn strictly 0.0%!
        assert r.red_weights.get("99", 0.0) == pytest.approx(0.0), f"Epoch {r.epoch}: Red Sybil earned >0!"
        assert r.blue_weights.get("98", 0.0) == pytest.approx(0.0), f"Epoch {r.epoch}: Blue Sybil earned >0!"
        assert r.winning_blue_params is not None, f"Epoch {r.epoch}: Blue-Team must produce $0-bad-debt params!"
        # Blue Tier-3 Pareto optimizer (UID 6) must outperform Naive Conservative (UID 4)
        assert r.blue_weights.get("6", 0.0) >= r.blue_weights.get("4", 0.0)

        # Independently re-verify every saved receipt via deterministic replay (simulating `stressevm verify`)
        saved = json.loads((tmp_path / f"epoch_{r.epoch}.json").read_text())
        recomputed, _, _ = evaluate_epoch_deterministic(
            epoch=saved["epoch"],
            drand_randomness_hex=saved["drand_randomness_hex"],
            incumbent_params=RiskParams.model_validate(saved["incumbent_params"]),
            red_commits=saved["red_commits"],
            blue_commits=saved["blue_commits"],
            num_pools=3,
        )
        assert recomputed.snapshot_state_root == saved["snapshot_state_root"]
        assert recomputed.red_weights == saved["red_weights"]
        assert recomputed.blue_weights == saved["blue_weights"]
