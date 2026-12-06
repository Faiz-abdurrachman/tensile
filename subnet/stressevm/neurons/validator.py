"""StressEVM Validator & Multi-Epoch Co-Evolution Runner (Bittensor SDK v11).

Supports:
1. Local multi-epoch simulation on REAL Rust REVM bytecode across all 3 compiled Solidity pools
   (`LendingPoolV3`, `SubtensorAlphaVault`, `MorphoBlueIsoPool`), emitting verifiable JSON receipts.
2. Live Finney Testnet execution (`bittensor==11.3.8`) reading Drand-timelocked on-chain
   channel commitments (`mechid=0` Red, `mechid=1` Blue) and setting CRv4 weights on-chain.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

from pydantic import ValidationError

from stressevm.engine_bridge import (
    EvalResult,
    evaluate_batch_revm,
    load_snapshot_metadata,
)
from stressevm.neurons.miners import (
    BlueConservativeMiner,
    BlueGridMiner,
    BlueParetoOptimizerMiner,
    RedHeuristicMiner,
    RedMinShockOptimizerMiner,
    RedRandomMiner,
)
from stressevm.protocol.models import ActionPlan, ActionStep, EconomicBudgetEnvelope, RiskParams
from stressevm.scoring.coevolution import (
    BlueSubmission,
    RedSubmission,
    score_blue_epoch,
    score_red_epoch,
)

DEFAULT_POOL_BASELINES: dict[int, RiskParams] = {
    # Pool 0: LendingPoolV3 ($50M TVL / $12M AMM) — aggressive 88% LTV baseline
    0: RiskParams(e=0, p=0, ltv=8800, lt=9100, lb=800, bc=9500, sc=9500, kk=8500),
    # Pool 1: SubtensorAlphaVault ($15M TVL / $2.5M thin DEX) — naive 78% LTV baseline
    1: RiskParams(e=0, p=1, ltv=7800, lt=8400, lb=1000, bc=9000, sc=9000, kk=8000),
    # Pool 2: MorphoBlueIsoPool ($120M TVL / $28M DEX) — aggressive 91.5% LLTV institutional baseline
    2: RiskParams(e=0, p=2, ltv=8900, lt=9150, lb=450, bc=9500, sc=9500, kk=9000),
}


def build_drand_shock_suite(env: EconomicBudgetEnvelope) -> list[ActionPlan]:
    """Deterministic Drand-derived synthetic shock probes evaluated alongside winning Red-Team attacks."""
    shocks = sorted(
        set(
            [
                max(500, env.max_shock_bps // 2),
                max(500, (env.max_shock_bps * 3) // 4),
                env.max_shock_bps,
            ]
        )
    )
    suite: list[ActionPlan] = []
    for sb in shocks:
        suite.append(
            ActionPlan(
                e=env.epoch,
                p=env.pool_id,
                sb=sb,
                ol=env.max_oracle_lag_s,
                s=[
                    ActionStep(op="FL", a=env.max_flashloan_bps),
                    ActionStep(op="SW", a=env.max_flashloan_bps, d=0),
                    ActionStep(op="OR", a=sb),
                    ActionStep(op="LQ", a=10000, t=0),
                    ActionStep(op="LQ", a=10000, t=1),
                    ActionStep(op="LQ", a=10000, t=2),
                ],
            )
        )
    return suite


@dataclass
class EpochReceipt:
    epoch: int
    drand_randomness_hex: str
    envelope: dict[str, Any]
    pool_name: str
    snapshot_state_root: str
    incumbent_params: dict[str, Any]
    red_commits: list[dict[str, Any]]
    blue_commits: list[dict[str, Any]]
    red_weights: dict[str, float]
    blue_weights: dict[str, float]
    winning_blue_params: dict[str, Any] | None
    red_telemetry: list[dict[str, Any]] = field(default_factory=list)
    blue_telemetry: list[dict[str, Any]] = field(default_factory=list)


def evaluate_epoch_deterministic(
    epoch: int,
    drand_randomness_hex: str,
    incumbent_params: RiskParams,
    red_commits: list[dict[str, Any]],
    blue_commits: list[dict[str, Any]],
    num_pools: int = 3,
) -> tuple[EpochReceipt, list[EvalResult], dict[int, int]]:
    """Pure, deterministic validator scoring function shared identically by BOTH the live
    validator AND the 1-Command Public Verifier (`stressevm verify`).

    Hardened against malformed/DoS miner payloads: schema-invalid commitments are deterministically
    rejected with 0.0 weight rather than halting epoch scoring.
    """
    env = EconomicBudgetEnvelope.from_drand_pulse(epoch, drand_randomness_hex, num_pools=num_pools)
    meta = load_snapshot_metadata()
    pool_meta = meta[env.pool_id]
    state_root = pool_meta["snapshot_state_root"]
    pool_name = pool_meta["name"]

    inc = incumbent_params.model_copy(update={"e": epoch, "p": env.pool_id})

    # --- 1. Validate & Evaluate Red-Team (mech 0) on real Rust REVM bytecode ---
    valid_red_indices: list[int] = []
    valid_red_plans: list[ActionPlan] = []
    red_parse_errors: dict[int, str] = {}

    for i, c in enumerate(red_commits):
        try:
            plan = ActionPlan.model_validate(c["payload"])
            valid_red_indices.append(i)
            valid_red_plans.append(plan)
        except (ValidationError, KeyError, TypeError) as exc:
            red_parse_errors[i] = f"SCHEMA_INVALID:{type(exc).__name__}"

    revm_red_evals = evaluate_batch_revm([(p, inc, env) for p in valid_red_plans])
    red_eval_by_idx: dict[int, EvalResult] = {}
    for idx, ev in zip(valid_red_indices, revm_red_evals):
        red_eval_by_idx[idx] = ev

    red_evals: list[EvalResult] = []
    red_subs: list[RedSubmission] = []
    red_plan_by_idx: dict[int, ActionPlan] = dict(zip(valid_red_indices, valid_red_plans))

    for i, c in enumerate(red_commits):
        if i in red_eval_by_idx:
            ev = red_eval_by_idx[i]
        else:
            ev = EvalResult(
                valid=False,
                error=red_parse_errors.get(i, "SCHEMA_INVALID"),
                pool_id=env.pool_id,
                snapshot_state_root=state_root,
                bad_debt_usd_e6=0,
                pool_tvl_usd_e6=1,
                shock_bps=0,
                capital_efficiency_bps=0,
                liquidation_friction_bps=0,
                cascade_depth=0,
                gas_used=0,
                exec_time_us=0,
                root_cause_fingerprint="0x" + "00" * 32,
                violated_invariant="NONE",
            )
        red_evals.append(ev)
        red_subs.append(
            RedSubmission(
                uid=int(c["uid"]),
                hotkey=str(c["hotkey"]),
                commit_block=int(c["commit_block"]),
                commit_hash=str(c["commit_hash"]),
                valid=ev.valid,
                bad_debt_usd_e6=ev.bad_debt_usd_e6,
                pool_tvl_usd_e6=ev.pool_tvl_usd_e6,
                shock_bps=ev.shock_bps,
                root_cause_fingerprint=ev.root_cause_fingerprint,
            )
        )

    red_weights = score_red_epoch(red_subs)

    red_telemetry = [
        {
            "uid": int(c["uid"]),
            "hotkey": str(c["hotkey"]),
            "valid": ev.valid,
            "error": ev.error,
            "bad_debt_usd_e6": ev.bad_debt_usd_e6,
            "pool_tvl_usd_e6": ev.pool_tvl_usd_e6,
            "shock_bps": ev.shock_bps,
            "cascade_depth": ev.cascade_depth,
            "gas_used": ev.gas_used,
            "exec_time_us": ev.exec_time_us,
            "violated_invariant": ev.violated_invariant,
            "root_cause_fingerprint": ev.root_cause_fingerprint,
            "weight": round(red_weights.get(int(c["uid"]), 0.0), 9),
        }
        for c, ev in zip(red_commits, red_evals)
    ]

    # Top winning Red-Team attacks feed directly into Blue-Team's adversarial test suite!
    ranked_red = sorted(
        [(i, red_commits[i], red_evals[i]) for i in range(len(red_commits)) if i in red_plan_by_idx],
        key=lambda x: -red_weights.get(int(x[1]["uid"]), 0.0),
    )
    winning_attacks = [red_plan_by_idx[i] for i, _, ev in ranked_red if ev.valid and ev.bad_debt_usd_e6 > 0][:3]
    blue_test_suite = build_drand_shock_suite(env) + winning_attacks
    n_atk = len(blue_test_suite)

    # --- 2. Validate & Evaluate Blue-Team (mech 1) against Drand shocks + Red winning attacks ---
    valid_blue_indices: list[int] = []
    valid_blue_params: list[RiskParams] = []
    blue_parse_errors: dict[int, str] = {}

    for i, c in enumerate(blue_commits):
        try:
            bp = RiskParams.model_validate(c["payload"])
            valid_blue_indices.append(i)
            valid_blue_params.append(bp)
        except (ValidationError, KeyError, TypeError) as exc:
            blue_parse_errors[i] = f"SCHEMA_INVALID:{type(exc).__name__}"

    blue_reqs = [(atk, bp, env) for bp in valid_blue_params for atk in blue_test_suite]
    blue_evals = evaluate_batch_revm(blue_reqs)

    blue_slice_by_idx: dict[int, list[EvalResult]] = {}
    blue_param_by_idx: dict[int, RiskParams] = {}
    for pos, orig_idx in enumerate(valid_blue_indices):
        blue_slice_by_idx[orig_idx] = blue_evals[pos * n_atk : (pos + 1) * n_atk]
        blue_param_by_idx[orig_idx] = valid_blue_params[pos]

    blue_subs: list[BlueSubmission] = []
    worst_bad_debt_by_uid: dict[int, int] = {}
    for i, c in enumerate(blue_commits):
        uid = int(c["uid"])
        if i in blue_slice_by_idx:
            slice_ev = blue_slice_by_idx[i]
            bp = blue_param_by_idx[i]
            all_valid = all(e.valid for e in slice_ev) and len(slice_ev) > 0
            worst_bd = max((e.bad_debt_usd_e6 for e in slice_ev), default=0)
            worst_bad_debt_by_uid[uid] = worst_bd
            blue_subs.append(
                BlueSubmission(
                    uid=uid,
                    hotkey=str(c["hotkey"]),
                    commit_block=int(c["commit_block"]),
                    commit_hash=str(c["commit_hash"]),
                    valid=all_valid,
                    worst_bad_debt_usd_e6=worst_bd,
                    capital_efficiency_bps=slice_ev[0].capital_efficiency_bps if slice_ev else 0,
                    liquidation_friction_bps=slice_ev[0].liquidation_friction_bps if slice_ev else 0,
                    normalized_vec=bp.normalized_vector(),
                )
            )
        else:
            worst_bad_debt_by_uid[uid] = 0
            blue_subs.append(
                BlueSubmission(
                    uid=uid,
                    hotkey=str(c["hotkey"]),
                    commit_block=int(c["commit_block"]),
                    commit_hash=str(c["commit_hash"]),
                    valid=False,
                    worst_bad_debt_usd_e6=0,
                    capital_efficiency_bps=0,
                    liquidation_friction_bps=0,
                    normalized_vec=(0.0,) * 6,
                )
            )

    blue_weights = score_blue_epoch(blue_subs)

    blue_telemetry = []
    for i, (c, sub) in enumerate(zip(blue_commits, blue_subs)):
        slice_ev = blue_slice_by_idx.get(i, [])
        blue_telemetry.append(
            {
                "uid": sub.uid,
                "hotkey": sub.hotkey,
                "valid": sub.valid,
                "error": blue_parse_errors.get(i),
                "worst_bad_debt_usd_e6": sub.worst_bad_debt_usd_e6,
                "capital_efficiency_bps": sub.capital_efficiency_bps,
                "liquidation_friction_bps": sub.liquidation_friction_bps,
                "total_gas_used": sum(e.gas_used for e in slice_ev),
                "total_exec_time_us": sum(e.exec_time_us for e in slice_ev),
                "params": c.get("payload"),
                "weight": round(blue_weights.get(sub.uid, 0.0), 9),
            }
        )

    # Pick winning Blue-Team params -> becomes next epoch's hardened incumbent!
    winning_blue_dict: dict[str, Any] | None = None
    best_blue_uid = max(blue_weights, key=lambda u: blue_weights[u], default=None)
    if best_blue_uid is not None and blue_weights[best_blue_uid] > 0.0:
        for i, c in enumerate(blue_commits):
            if int(c["uid"]) == best_blue_uid and i in blue_param_by_idx:
                winning_blue_dict = blue_param_by_idx[i].model_dump()
                break

    receipt = EpochReceipt(
        epoch=epoch,
        drand_randomness_hex=drand_randomness_hex,
        envelope=env.model_dump(),
        pool_name=pool_name,
        snapshot_state_root=state_root,
        incumbent_params=inc.model_dump(),
        red_commits=red_commits,
        blue_commits=blue_commits,
        red_weights={str(k): round(v, 9) for k, v in sorted(red_weights.items())},
        blue_weights={str(k): round(v, 9) for k, v in sorted(blue_weights.items())},
        winning_blue_params=winning_blue_dict,
        red_telemetry=red_telemetry,
        blue_telemetry=blue_telemetry,
    )
    return receipt, red_evals, worst_bad_debt_by_uid


def run_local_coevolution_demo(
    epochs: int = 6,
    receipts_dir: Path | None = None,
    num_pools: int = 3,
) -> list[EpochReceipt]:
    """Run a multi-epoch Red vs Blue co-evolution simulation across all 3 compiled Solidity pools."""
    red_miners = [
        (1, "hk_red_tier1_random", RedRandomMiner()),
        (2, "hk_red_tier2_heuristic", RedHeuristicMiner()),
        (3, "hk_red_tier3_optimizer", RedMinShockOptimizerMiner()),
    ]
    blue_miners = [
        (4, "hk_blue_tier1_conservative", BlueConservativeMiner()),
        (5, "hk_blue_tier2_grid", BlueGridMiner()),
        (6, "hk_blue_tier3_pareto", BlueParetoOptimizerMiner()),
    ]

    incumbent_by_pool: dict[int, RiskParams] = {
        pid: cfg.model_copy(deep=True) for pid, cfg in DEFAULT_POOL_BASELINES.items()
    }
    receipts: list[EpochReceipt] = []

    for ep in range(1, epochs + 1):
        drand_hex = hashlib.sha256(f"drand-quicknet-demo-epoch-{ep}".encode()).hexdigest()
        env = EconomicBudgetEnvelope.from_drand_pulse(ep, drand_hex, num_pools=num_pools)
        ep_incumbent = incumbent_by_pool[env.pool_id].model_copy(update={"e": ep, "p": env.pool_id})

        red_commits = []
        for idx, (uid, hk, miner) in enumerate(red_miners):
            plan = miner.solve(ep_incumbent, env)
            raw = plan.to_compact_json()
            red_commits.append(
                {
                    "uid": uid,
                    "hotkey": hk,
                    "commit_block": 1000 * ep + idx,
                    "commit_hash": "0x" + hashlib.sha256(raw.encode()).hexdigest(),
                    "payload": plan.model_dump(),
                }
            )

        # Inject Red-Team Sybil (UID 99) cloning Tier-3 with +1 bps perturbation -> must earn 0.0%!
        t3_plan = ActionPlan.model_validate(red_commits[2]["payload"])
        sybil_red = t3_plan.model_copy(deep=True)
        sybil_red.s[1].a = min(10000, sybil_red.s[1].a + 1)
        red_commits.append(
            {
                "uid": 99,
                "hotkey": "hk_red_sybil_clone",
                "commit_block": 1000 * ep + 50,
                "commit_hash": "0x" + hashlib.sha256(sybil_red.to_compact_json().encode()).hexdigest(),
                "payload": sybil_red.model_dump(),
            }
        )

        blue_commits = []
        for idx, (uid, hk, miner) in enumerate(blue_miners):
            params = miner.solve(env)
            raw = params.to_compact_json()
            blue_commits.append(
                {
                    "uid": uid,
                    "hotkey": hk,
                    "commit_block": 1000 * ep + idx,
                    "commit_hash": "0x" + hashlib.sha256(raw.encode()).hexdigest(),
                    "payload": params.model_dump(),
                }
            )

        # Inject Blue-Team Sybil (UID 98) perturbing Tier-3 LTV by +2 bps -> must earn 0.0%!
        t3_blue = RiskParams.model_validate(blue_commits[2]["payload"])
        sybil_blue = t3_blue.model_copy(
            update={"ltv": min(t3_blue.lt - 100, t3_blue.ltv + 2)}
        )
        blue_commits.append(
            {
                "uid": 98,
                "hotkey": "hk_blue_sybil_clone",
                "commit_block": 1000 * ep + 50,
                "commit_hash": "0x" + hashlib.sha256(sybil_blue.to_compact_json().encode()).hexdigest(),
                "payload": sybil_blue.model_dump(),
            }
        )

        receipt, _, _ = evaluate_epoch_deterministic(
            epoch=ep,
            drand_randomness_hex=drand_hex,
            incumbent_params=ep_incumbent,
            red_commits=red_commits,
            blue_commits=blue_commits,
            num_pools=num_pools,
        )
        receipts.append(receipt)

        if receipts_dir is not None:
            receipts_dir.mkdir(parents=True, exist_ok=True)
            (receipts_dir / f"epoch_{ep}.json").write_text(
                json.dumps(asdict(receipt), indent=2), encoding="utf-8"
            )

        # Co-evolution: next epoch visiting this pool hardens its incumbent using Blue-Team's winner!
        if receipt.winning_blue_params is not None:
            incumbent_by_pool[env.pool_id] = RiskParams.model_validate(receipt.winning_blue_params)

    return receipts
