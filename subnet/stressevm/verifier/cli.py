"""1-Command Public Verifier CLI (`stressevm verify`) & Local Arena Runner."""

from __future__ import annotations

import json
import sys
from pathlib import Path
import typer

from stressevm.neurons.validator import evaluate_epoch_deterministic, run_local_coevolution_demo
from stressevm.protocol.models import RiskParams

app = typer.Typer(help="StressEVM 1-Command Public Verifier & Co-Evolution Arena CLI")


@app.command()
def simulate(
    epochs: int = 6,
    out_dir: Path = Path("receipts"),
) -> None:
    """Run a multi-epoch Red vs Blue co-evolution arena on REAL Rust REVM bytecode and write verifiable receipts."""
    receipts = run_local_coevolution_demo(epochs=epochs, receipts_dir=out_dir)
    for r in receipts:
        print(
            f"Epoch {r.epoch} | pool={r.envelope['pool_id']} ({r.pool_name}) | shock_cap={r.envelope['max_shock_bps']}bps "
            f"| RedWeights={r.red_weights} | BlueWeights={r.blue_weights}"
        )
    print(f"Saved {len(receipts)} verifiable epoch receipts -> {out_dir.resolve()}")


@app.command()
def verify(
    receipt_file: Path = typer.Argument(..., help="Path to an epoch receipt JSON (local or fetched from Finney Testnet)."),
    tol: float = 1e-6,
) -> None:
    """Independently replay an epoch's commitments on local Rust REVM and audit validator weights (PASS/FAIL)."""
    data = json.loads(receipt_file.read_text(encoding="utf-8"))
    inc = RiskParams.model_validate(data["incumbent_params"])

    recomputed, _, _ = evaluate_epoch_deterministic(
        epoch=int(data["epoch"]),
        drand_randomness_hex=str(data["drand_randomness_hex"]),
        incumbent_params=inc,
        red_commits=data["red_commits"],
        blue_commits=data["blue_commits"],
    )

    max_diff = 0.0
    for key in ("red_weights", "blue_weights"):
        expected = data[key]
        actual = getattr(recomputed, key)
        all_uids = set(expected.keys()) | set(actual.keys())
        for uid in all_uids:
            diff = abs(float(expected.get(uid, 0.0)) - float(actual.get(uid, 0.0)))
            max_diff = max(max_diff, diff)

    state_match = recomputed.snapshot_state_root == data["snapshot_state_root"]
    passed = state_match and max_diff <= tol

    report = {
        "verdict": "PASS" if passed else "FAIL",
        "epoch": recomputed.epoch,
        "pool_id": recomputed.envelope["pool_id"],
        "pool_name": recomputed.pool_name,
        "snapshot_state_root_match": state_match,
        "max_weight_diff": max_diff,
        "red_weights": recomputed.red_weights,
        "blue_weights": recomputed.blue_weights,
    }
    print(json.dumps(report, indent=2))
    if not passed:
        sys.exit(1)


if __name__ == "__main__":
    app()
