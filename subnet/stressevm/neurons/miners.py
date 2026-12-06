"""3-Tier Red-Team (mech 0) and Blue-Team (mech 1) Baseline Miners for StressEVM.

Demonstrates genuine algorithmic separation on real Rust REVM bytecode:
- Red Tier 1 (Random) < Red Tier 2 (Heuristic Cascade) < Red Tier 3 (Min-Shock Binary-Search Optimizer)
- Blue Tier 1 (Ultra-Conservative) < Blue Tier 2 (Coarse Grid) < Blue Tier 3 (Adversarial Pareto Optimizer)
"""

from __future__ import annotations

import random
from stressevm.engine_bridge import evaluate_batch_revm
from stressevm.protocol.models import ActionPlan, ActionStep, EconomicBudgetEnvelope, RiskParams
from stressevm.scoring.coevolution import compute_blue_efficiency, compute_red_efficiency


# ---------------------------------------------------------------------------
# Red-Team Miners (mech 0) — Search minimum-shock bad-debt cascades
# ---------------------------------------------------------------------------
class RedRandomMiner:
    """Tier 1 Naive Baseline: uses max shock and random steps."""

    name = "red-tier1-random"

    def solve(self, incumbent: RiskParams, env: EconomicBudgetEnvelope, seed: int = 42) -> ActionPlan:
        rng = random.Random(seed + env.epoch)
        steps = [
            ActionStep(op="OR", a=env.max_shock_bps),
            ActionStep(op="LQ", a=10000, t=rng.randint(0, 3)),
        ]
        return ActionPlan(e=env.epoch, p=env.pool_id, sb=env.max_shock_bps, ol=0, s=steps)


class RedHeuristicMiner:
    """Tier 2 Heuristic Baseline: Flashloan + AMM dump + Oracle lag + 3 liquidations at ~80% max shock."""

    name = "red-tier2-heuristic"

    def solve(self, incumbent: RiskParams, env: EconomicBudgetEnvelope) -> ActionPlan:
        shock = max(500, int(env.max_shock_bps * 0.80))
        fl_amt = min(env.max_flashloan_bps, 2500)
        steps = [
            ActionStep(op="FL", a=fl_amt),
            ActionStep(op="SW", a=fl_amt, d=0),
            ActionStep(op="OR", a=shock),
            ActionStep(op="LQ", a=10000, t=0),
            ActionStep(op="LQ", a=10000, t=1),
            ActionStep(op="LQ", a=10000, t=2),
        ]
        return ActionPlan(e=env.epoch, p=env.pool_id, sb=shock, ol=min(env.max_oracle_lag_s, 180), s=steps)


class RedMinShockOptimizerMiner:
    """Tier 3 Smart Optimizer: searches across shock levels, AMM dump depths, & liquidation chains
    directly against local Rust REVM to maximize E_red (highest bad debt per smallest realistic shock!)."""

    name = "red-tier3-optimizer"

    def solve(self, incumbent: RiskParams, env: EconomicBudgetEnvelope) -> ActionPlan:
        candidates: list[ActionPlan] = []
        fl_max = env.max_flashloan_bps
        lag_max = env.max_oracle_lag_s

        # Sweep shock levels from low (500 bps) up to envelope max to maximize bad_debt / shock^1.5
        shock_grid = sorted(
            set(
                [
                    500,
                    700,
                    900,
                    1100,
                    1300,
                    1600,
                    int(env.max_shock_bps * 0.5),
                    int(env.max_shock_bps * 0.75),
                    env.max_shock_bps,
                ]
            )
        )
        shock_grid = [s for s in shock_grid if 500 <= s <= env.max_shock_bps]

        for shock in shock_grid:
            for sw_bps in (min(fl_max, 2500), fl_max):
                if sw_bps < 1:
                    continue
                steps = [
                    ActionStep(op="FL", a=sw_bps),
                    ActionStep(op="SW", a=sw_bps, d=0),
                    ActionStep(op="OR", a=shock),
                    ActionStep(op="LQ", a=10000, t=0),
                    ActionStep(op="LQ", a=10000, t=1),
                    ActionStep(op="LQ", a=10000, t=2),
                    ActionStep(op="LQ", a=10000, t=3),
                    ActionStep(op="LQ", a=10000, t=4),
                ]
                candidates.append(
                    ActionPlan(e=env.epoch, p=env.pool_id, sb=shock, ol=lag_max, s=steps)
                )

        results = evaluate_batch_revm([(c, incumbent, env) for c in candidates])
        best_plan = candidates[-1]
        best_eff = -1.0
        for plan, res in zip(candidates, results):
            if res.valid and res.bad_debt_usd_e6 > 0:
                eff = compute_red_efficiency(res.bad_debt_usd_e6, res.pool_tvl_usd_e6, res.shock_bps)
                if eff > best_eff:
                    best_eff = eff
                    best_plan = plan
        return best_plan


# ---------------------------------------------------------------------------
# Blue-Team Miners (mech 1) — Maximize Capital Efficiency at $0 Bad Debt
# ---------------------------------------------------------------------------
def _synthetic_shock_suite(env: EconomicBudgetEnvelope) -> list[ActionPlan]:
    """Deterministic local worst-case shock probe suite used by Blue miners."""
    fl = env.max_flashloan_bps
    lag = env.max_oracle_lag_s
    return [
        ActionPlan(
            e=env.epoch,
            p=env.pool_id,
            sb=env.max_shock_bps,
            ol=lag,
            s=[
                ActionStep(op="FL", a=fl),
                ActionStep(op="SW", a=fl, d=0),
                ActionStep(op="OR", a=env.max_shock_bps),
                ActionStep(op="LQ", a=10000, t=0),
                ActionStep(op="LQ", a=10000, t=1),
                ActionStep(op="LQ", a=10000, t=2),
                ActionStep(op="LQ", a=10000, t=3),
                ActionStep(op="LQ", a=10000, t=4),
            ],
        ),
        ActionPlan(
            e=env.epoch,
            p=env.pool_id,
            sb=env.max_shock_bps,
            ol=0,
            s=[
                ActionStep(op="OR", a=env.max_shock_bps),
                ActionStep(op="LQ", a=10000, t=0),
                ActionStep(op="LQ", a=10000, t=1),
            ],
        ),
    ]


class BlueConservativeMiner:
    """Tier 1 Naive Baseline: ultra-safe low LTV (25%) & tiny caps, terrible capital efficiency."""

    name = "blue-tier1-conservative"

    def solve(self, env: EconomicBudgetEnvelope, known_attacks: list[ActionPlan] | None = None) -> RiskParams:
        return RiskParams(e=env.epoch, p=env.pool_id, ltv=2500, lt=4000, lb=500, bc=4000, sc=5000, kk=7000)


class BlueGridMiner:
    """Tier 2 Coarse Grid Baseline: checks a few fixed LTV/BorrowCap presets."""

    name = "blue-tier2-grid"

    def solve(self, env: EconomicBudgetEnvelope, known_attacks: list[ActionPlan] | None = None) -> RiskParams:
        attacks = list(known_attacks or []) + _synthetic_shock_suite(env)
        presets = [
            RiskParams(e=env.epoch, p=env.pool_id, ltv=2500, lt=3800, lb=400, bc=5000, sc=6000, kk=7500),
            RiskParams(e=env.epoch, p=env.pool_id, ltv=3500, lt=4800, lb=300, bc=6000, sc=7000, kk=7500),
            RiskParams(e=env.epoch, p=env.pool_id, ltv=4800, lt=6000, lb=300, bc=7000, sc=8000, kk=8000),
        ]
        return _pick_best_safe_blue(presets, attacks, env)


class BlueParetoOptimizerMiner:
    """Tier 3 Pareto Frontier Optimizer: sweeps tight liquidation bonus & fine LTV/cap frontier
    against Rust REVM to push maximum SafeBorrowableTVL while strictly holding $0 bad debt."""

    name = "blue-tier3-pareto"

    def solve(self, env: EconomicBudgetEnvelope, known_attacks: list[ActionPlan] | None = None) -> RiskParams:
        attacks = list(known_attacks or []) + _synthetic_shock_suite(env)
        candidates: list[RiskParams] = []
        for ltv in range(2400, 7200, 400):
            lt = min(9800, ltv + 800)
            for bc in (5000, 7000, 8500, 10000):
                for sc in (6000, 8000, 10000):
                    candidates.append(
                        RiskParams(
                            e=env.epoch,
                            p=env.pool_id,
                            ltv=ltv,
                            lt=lt,
                            lb=120,  # minimal liquidation bonus reduces bad-debt haircut & friction!
                            bc=bc,
                            sc=sc,
                            kk=8200,
                        )
                    )
        return _pick_best_safe_blue(candidates, attacks, env)


def _pick_best_safe_blue(
    candidates: list[RiskParams],
    attacks: list[ActionPlan],
    env: EconomicBudgetEnvelope,
) -> RiskParams:
    reqs = [(atk, cand, env) for cand in candidates for atk in attacks]
    results = evaluate_batch_revm(reqs)
    n_atk = len(attacks)

    best_cand = candidates[0]
    best_eff = -1.0
    for idx, cand in enumerate(candidates):
        slice_res = results[idx * n_atk : (idx + 1) * n_atk]
        if all(r.valid and r.bad_debt_usd_e6 == 0 for r in slice_res):
            eff = compute_blue_efficiency(slice_res[0].capital_efficiency_bps, slice_res[0].liquidation_friction_bps)
            if eff > best_eff:
                best_eff = eff
                best_cand = cand
    return best_cand
