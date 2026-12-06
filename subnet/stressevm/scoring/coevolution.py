"""Formal Red-Team (mech 0) & Blue-Team (mech 1) Anti-Sybil Co-Evolution Scoring Engine."""

from __future__ import annotations

import math
from dataclasses import dataclass


@dataclass(frozen=True)
class RedSubmission:
    uid: int
    hotkey: str
    commit_block: int
    commit_hash: str
    valid: bool
    bad_debt_usd_e6: int
    pool_tvl_usd_e6: int
    shock_bps: int
    root_cause_fingerprint: str


@dataclass(frozen=True)
class BlueSubmission:
    uid: int
    hotkey: str
    commit_block: int
    commit_hash: str
    valid: bool
    worst_bad_debt_usd_e6: int
    capital_efficiency_bps: int
    liquidation_friction_bps: int
    normalized_vec: tuple[float, ...]


def compute_red_efficiency(bad_debt_usd_e6: int, pool_tvl_usd_e6: int, shock_bps: int) -> float:
    """E_red = log(1 + BadDebt / PoolTVL) / ((ShockBps / 10000)^1.5 + 0.01)."""
    if bad_debt_usd_e6 <= 0 or pool_tvl_usd_e6 <= 0 or shock_bps <= 0:
        return 0.0
    numerator = math.log1p(bad_debt_usd_e6 / float(pool_tvl_usd_e6))
    denom = ((shock_bps / 10_000.0) ** 1.5) + 0.01
    return numerator / denom


def score_red_epoch(
    submissions: list[RedSubmission],
    margin_eps: float = 0.03,
) -> dict[int, float]:
    """Score Red-Team (mech 0) with Root-Cause Canonicalization + Telescoping Frontier.

    - Invalid traces or $0 bad-debt traces earn 0.
    - Within each `root_cause_fingerprint` equivalence class, commits are ordered
      chronologically by `(commit_block, -eff, commit_hash)`.
    - Only commits beating the running frontier by >= `margin_eps` (3%) earn marginal delta.
      Near-duplicate `+-1 wei` Sybils in the same class earn strictly 0.0!
    """
    raw_credits: dict[int, float] = {s.uid: 0.0 for s in submissions}

    by_fp: dict[str, list[tuple[RedSubmission, float]]] = {}
    for s in submissions:
        if not s.valid or s.bad_debt_usd_e6 <= 0:
            continue
        eff = compute_red_efficiency(s.bad_debt_usd_e6, s.pool_tvl_usd_e6, s.shock_bps)
        if eff <= 0.0:
            continue
        by_fp.setdefault(s.root_cause_fingerprint, []).append((s, eff))

    for fp, entries in by_fp.items():
        # Chronological first-discovery order; deterministic tie-breakers
        entries.sort(key=lambda item: (item[0].commit_block, -item[1], item[0].commit_hash))
        running_frontier = 0.0
        for sub, eff in entries:
            if running_frontier == 0.0:
                raw_credits[sub.uid] += eff
                running_frontier = eff
            elif eff >= running_frontier * (1.0 + margin_eps):
                delta = eff - running_frontier
                raw_credits[sub.uid] += delta
                running_frontier = eff
            # else: Sybil / non-improving duplicate earns 0.0

    total = sum(raw_credits.values())
    if total <= 0.0:
        return {uid: 0.0 for uid in raw_credits}
    return {uid: val / total for uid, val in raw_credits.items()}


def _l2_dist(a: tuple[float, ...], b: tuple[float, ...]) -> float:
    return math.sqrt(sum((x - y) ** 2 for x, y in zip(a, b)))


def compute_blue_efficiency(
    capital_efficiency_bps: int,
    liquidation_friction_bps: int,
    friction_lambda: float = 0.25,
) -> float:
    """E_blue = CapitalEfficiency - lambda * LiquidationFriction (clamped >= 0)."""
    return max(0.0, (capital_efficiency_bps / 10_000.0) - friction_lambda * (liquidation_friction_bps / 10_000.0))


def score_blue_epoch(
    submissions: list[BlueSubmission],
    cluster_radius: float = 0.015,
    improve_eps: float = 0.01,
) -> dict[int, float]:
    """Score Blue-Team (mech 1) with Hard $0 Solvency Gate + L2-Clustered Pareto Dominance.

    - Any submission with `worst_bad_debt_usd_e6 > 0` across Drand shocks + Red-Team traces scores 0.
    - Valid submissions are sorted chronologically `(commit_block, -eff, commit_hash)`.
    - If a later submission lies within normalized L2 radius `cluster_radius` of an earlier
      accepted vector, it must beat that vector's efficiency by >= `improve_eps` to earn
      marginal delta; otherwise it is collapsed as a `+-0.01` Sybil and earns 0.0!
    """
    raw_credits: dict[int, float] = {s.uid: 0.0 for s in submissions}

    eligible: list[tuple[BlueSubmission, float]] = []
    for s in submissions:
        if not s.valid or s.worst_bad_debt_usd_e6 > 0:
            continue
        eff = compute_blue_efficiency(s.capital_efficiency_bps, s.liquidation_friction_bps)
        if eff > 0.0:
            eligible.append((s, eff))

    eligible.sort(key=lambda item: (item[0].commit_block, -item[1], item[0].commit_hash))

    accepted: list[tuple[tuple[float, ...], float]] = []
    for sub, eff in eligible:
        neighbors = [prev_eff for prev_vec, prev_eff in accepted if _l2_dist(sub.normalized_vec, prev_vec) < cluster_radius]
        if not neighbors:
            raw_credits[sub.uid] += eff
            accepted.append((sub.normalized_vec, eff))
        else:
            best_neighbor = max(neighbors)
            if eff >= best_neighbor + improve_eps:
                raw_credits[sub.uid] += eff - best_neighbor
                accepted.append((sub.normalized_vec, eff))
            # else: +-0.01 Sybil perturbation inside cluster earns strictly 0.0

    total = sum(raw_credits.values())
    if total <= 0.0:
        return {uid: 0.0 for uid in raw_credits}
    return {uid: val / total for uid, val in raw_credits.items()}
