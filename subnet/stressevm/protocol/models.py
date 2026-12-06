"""Frozen Day-0 Pydantic models matching shared/schemas/*.json and Bittensor v11 512B commitment cap."""

from __future__ import annotations

import hashlib
import json
from typing import Literal

from pydantic import BaseModel, Field, model_validator

MAX_RED_PAYLOAD_BYTES = 500
MAX_BLUE_PAYLOAD_BYTES = 120


class ActionStep(BaseModel):
    op: Literal["FL", "SW", "DP", "BR", "OR", "LQ", "RP"]
    a: int = Field(ge=1, le=10000)
    d: Literal[0, 1] = 0
    t: int = Field(default=0, ge=0, le=63)


class ActionPlan(BaseModel):
    """Red-Team (mech 0) compact DeFi stress action plan (<=500B on-chain)."""

    v: Literal[1] = 1
    e: int = Field(ge=0)
    p: int = Field(ge=0, le=255)
    sb: int = Field(ge=500, le=3500)
    ol: int = Field(ge=0, le=3600)
    s: list[ActionStep] = Field(min_length=1, max_length=8)

    def to_compact_json(self) -> str:
        raw = json.dumps(self.model_dump(exclude_defaults=False), separators=(",", ":"))
        if len(raw.encode("utf-8")) > MAX_RED_PAYLOAD_BYTES:
            raise ValueError(f"Red payload exceeds {MAX_RED_PAYLOAD_BYTES}B on-chain cap: {len(raw)}B")
        return raw


class RiskParams(BaseModel):
    """Blue-Team (mech 1) compact risk parameter vector theta (<=120B on-chain)."""

    v: Literal[1] = 1
    e: int = Field(ge=0)
    p: int = Field(ge=0, le=255)
    ltv: int = Field(ge=1000, le=9500)
    lt: int = Field(ge=1500, le=9800)
    lb: int = Field(ge=100, le=2000)
    bc: int = Field(ge=500, le=10000)
    sc: int = Field(ge=500, le=10000)
    kk: int = Field(ge=4000, le=9500)

    @model_validator(mode="after")
    def check_lt_gt_ltv(self) -> "RiskParams":
        if self.lt <= self.ltv:
            raise ValueError(f"Liquidation threshold lt ({self.lt}) must be strictly > ltv ({self.ltv})")
        return self

    def normalized_vector(self) -> tuple[float, ...]:
        """Normalized [0, 1]^6 vector for L2-clustered anti-Sybil dominance checks."""
        return (
            (self.ltv - 1000) / 8500.0,
            (self.lt - 1500) / 8300.0,
            (self.lb - 100) / 1900.0,
            (self.bc - 500) / 9500.0,
            (self.sc - 500) / 9500.0,
            (self.kk - 4000) / 5500.0,
        )

    def to_compact_json(self) -> str:
        raw = json.dumps(self.model_dump(), separators=(",", ":"))
        if len(raw.encode("utf-8")) > MAX_BLUE_PAYLOAD_BYTES:
            raise ValueError(f"Blue payload exceeds {MAX_BLUE_PAYLOAD_BYTES}B on-chain cap: {len(raw)}B")
        return raw


class EconomicBudgetEnvelope(BaseModel):
    """Deterministic per-epoch economic bounds derived solely from Drand Quicknet randomness."""

    epoch: int
    pool_id: int
    max_flashloan_bps: int
    max_shock_bps: int
    max_oracle_lag_s: int

    @classmethod
    def from_drand_pulse(cls, epoch: int, drand_randomness_hex: str, num_pools: int = 3) -> "EconomicBudgetEnvelope":
        digest = hashlib.sha256(f"stressevm:v1:{epoch}:{drand_randomness_hex}".encode()).digest()
        pool_id = digest[0] % num_pools
        max_flashloan_bps = 1500 + (int.from_bytes(digest[1:3], "big") % 3501)  # 15%..50%
        max_shock_bps = 1000 + (int.from_bytes(digest[3:5], "big") % 2501)      # 10%..35%
        max_oracle_lag_s = 60 + (int.from_bytes(digest[5:7], "big") % 541)      # 60s..600s
        return cls(
            epoch=epoch,
            pool_id=pool_id,
            max_flashloan_bps=max_flashloan_bps,
            max_shock_bps=max_shock_bps,
            max_oracle_lag_s=max_oracle_lag_s,
        )
