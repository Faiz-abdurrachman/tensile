"""Python bridge to the compiled Rust REVM deterministic bytecode executor (`revm-runner`)."""

from __future__ import annotations

import json
import subprocess
from pathlib import Path
from typing import Any

from pydantic import BaseModel

from stressevm.protocol.models import ActionPlan, EconomicBudgetEnvelope, RiskParams

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_BINARY_RELEASE = REPO_ROOT / "engine" / "target" / "release" / "revm-runner"
DEFAULT_BINARY_DEBUG = REPO_ROOT / "engine" / "target" / "debug" / "revm-runner"
DEFAULT_SNAPSHOTS = REPO_ROOT / "engine" / "snapshots" / "pools.json"


class EvalResult(BaseModel):
    valid: bool
    error: str | None = None
    pool_id: int
    snapshot_state_root: str
    bad_debt_usd_e6: int
    pool_tvl_usd_e6: int
    shock_bps: int
    capital_efficiency_bps: int
    liquidation_friction_bps: int
    cascade_depth: int
    gas_used: int
    exec_time_us: int
    root_cause_fingerprint: str
    violated_invariant: str


def _resolve_binary() -> Path:
    if DEFAULT_BINARY_RELEASE.exists():
        return DEFAULT_BINARY_RELEASE
    if DEFAULT_BINARY_DEBUG.exists():
        return DEFAULT_BINARY_DEBUG
    raise FileNotFoundError(
        "Rust revm-runner binary not found. Run: cargo build --release --manifest-path engine/Cargo.toml"
    )


def _envelope_payload(env: EconomicBudgetEnvelope, state_root: str) -> dict[str, Any]:
    return {
        "pool_id": env.pool_id,
        "snapshot_state_root": state_root,
        "max_flashloan_bps": env.max_flashloan_bps,
        "max_shock_bps": env.max_shock_bps,
        "max_oracle_lag_s": env.max_oracle_lag_s,
        "max_gas": 10_000_000,
    }


def load_snapshot_metadata(snapshots_path: Path = DEFAULT_SNAPSHOTS) -> dict[int, dict[str, Any]]:
    raw = json.loads(snapshots_path.read_text(encoding="utf-8"))
    return {
        int(v["pool_id"]): {
            "name": v["name"],
            "snapshot_state_root": v["snapshot_state_root"],
        }
        for v in raw.values()
    }


def load_snapshot_roots(snapshots_path: Path = DEFAULT_SNAPSHOTS) -> dict[int, str]:
    meta = load_snapshot_metadata(snapshots_path)
    return {pid: item["snapshot_state_root"] for pid, item in meta.items()}


def evaluate_batch_revm(
    requests: list[tuple[ActionPlan, RiskParams, EconomicBudgetEnvelope]],
    snapshots_path: Path = DEFAULT_SNAPSHOTS,
) -> list[EvalResult]:
    """Execute a batch of (ActionPlan, RiskParams, Envelope) tuples on real Rust REVM bytecode."""
    if not requests:
        return []
    binary = _resolve_binary()
    roots = load_snapshot_roots(snapshots_path)

    wire = [
        {
            "plan": plan.model_dump(),
            "params": params.model_dump(),
            "env": _envelope_payload(env, roots[env.pool_id]),
        }
        for plan, params, env in requests
    ]

    proc = subprocess.run(
        [str(binary), "--snapshots", str(snapshots_path)],
        input=json.dumps(wire),
        text=True,
        capture_output=True,
        check=True,
        timeout=30,
    )
    decoded = json.loads(proc.stdout)
    return [EvalResult.model_validate(item) for item in decoded]


def evaluate_single_revm(
    plan: ActionPlan,
    params: RiskParams,
    env: EconomicBudgetEnvelope,
    snapshots_path: Path = DEFAULT_SNAPSHOTS,
) -> EvalResult:
    return evaluate_batch_revm([(plan, params, env)], snapshots_path=snapshots_path)[0]
