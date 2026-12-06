"""Automated Finney Testnet Orchestrator for StressEVM (Bittensor SDK v11.3.8).

Uses strictly verified v11 primitives:
- `bt.RegisterSubnet` + `bt.StartCall` (2-step subnet creation & activation)
- `bt.SetChannelCommitment(netuid, mechid=0|1, channel=1, data=..., reveal_round=...)`
- `bt.SetWeights(netuid, mechid=0|1, weights=...)` (auto-selects CRv4 Drand timelock!)
- `bt.Policy(max_spend_tao=...)` + `plan()` preview guardrails
"""

from __future__ import annotations

import asyncio
import hashlib
import json
from dataclasses import asdict
from pathlib import Path
from typing import Any

import bittensor as bt
import typer

from stressevm.neurons.miners import (
    BlueConservativeMiner,
    BlueParetoOptimizerMiner,
    RedHeuristicMiner,
    RedMinShockOptimizerMiner,
)
from stressevm.neurons.validator import DEFAULT_POOL_BASELINES, evaluate_epoch_deterministic
from stressevm.protocol.models import EconomicBudgetEnvelope, RiskParams

app = typer.Typer(help="StressEVM Live Finney Testnet Orchestrator (SDK v11)")
CHANNEL_ID = 1


def _fmt_err(err: Any) -> str:
    return f"{getattr(err, 'code', err)} — {getattr(err, 'message', '')} ({getattr(err, 'remediation', '')})"


@app.command("register-subnet")
def register_subnet(
    wallet_name: str = "stressevm_test",
    hotkey_name: str = "owner_val",
    network: str = "test",
    max_spend_tao: float = 3.0,
    dry_run: bool = True,
) -> None:
    """Preview (default --dry-run) or execute live Finney Testnet subnet registration."""
    sub = bt.Subtensor(network)
    wallet = bt.Wallet(wallet_name, hotkey_name)
    live_cost = sub.subnets.subnet_registration_cost()
    if live_cost.tao > max_spend_tao:
        raise RuntimeError(f"Live subnet registration cost {live_cost} exceeds max_spend_tao={max_spend_tao}")

    intent = bt.RegisterSubnet()
    plan = sub.plan(intent, wallet)
    print(
        json.dumps(
            {
                "dry_run": dry_run,
                "ok": plan.ok,
                "live_registration_cost": str(live_cost),
                "fee": str(plan.fee),
                "effects": plan.effects,
                "warnings": plan.warnings,
                "violations": plan.violations,
            },
            indent=2,
        )
    )
    if not dry_run:
        res = sub.execute(intent, wallet)
        if not res.success:
            raise RuntimeError(f"RegisterSubnet failed: {_fmt_err(res.error)}")
        print(
            json.dumps(
                {
                    "success": True,
                    "netuid": getattr(res, "netuid", None),
                    "extrinsic_id": res.extrinsic_id,
                    "block_hash": res.block_hash,
                    "events": [str(e) for e in getattr(res, "events", [])],
                },
                indent=2,
            )
        )


@app.command("activate-subnet")
def activate_subnet(
    netuid: int,
    wallet_name: str = "stressevm_test",
    hotkey_name: str = "owner_val",
    network: str = "test",
) -> None:
    """Invoke `StartCall` to transition a newly registered subnet out of startup_mode."""
    sub = bt.Subtensor(network)
    wallet = bt.Wallet(wallet_name, hotkey_name)
    res = sub.execute(bt.StartCall(netuid=netuid), wallet)
    if not res.success:
        raise RuntimeError(f"StartCall failed: {_fmt_err(res.error)}")
    print(json.dumps({"success": True, "netuid": netuid, "extrinsic_id": res.extrinsic_id, "block_hash": res.block_hash}, indent=2))


@app.command("configure-subnet")
def configure_subnet(
    netuid: int,
    wallet_name: str = "stressevm_test",
    hotkey_name: str = "owner_val",
    network: str = "test",
    github_repo: str = "",
) -> None:
    """Configure live StressEVM subnet: on-chain identity, 2 mechanisms (50/50 Red & Blue), and StartCall activation."""
    sub = bt.Subtensor(network)
    wallet = bt.Wallet(wallet_name, hotkey_name)
    # Unlock coldkey once so all 3 transactions reuse the cached signer without multiple prompts!
    wallet.unlock_coldkey()

    steps: list[tuple[str, Any]] = [
        (
            "set_subnet_identity",
            bt.SetSubnetIdentity(
                netuid=netuid,
                subnet_name="Tensile",
                github_repo=github_repo,
                description="Tensile — Adversarial Co-Evolutionary DeFi Risk Stress-Testing & Parameter Optimization Subnet (Rust REVM + Drand)",
            ),
        ),
        ("set_mechanism_count_2", bt.SetMechanismCount(netuid=netuid, mechanism_count=2)),
        ("start_call", bt.StartCall(netuid=netuid)),
    ]

    report: list[dict[str, Any]] = []
    for label, intent in steps:
        res = sub.execute(intent, wallet)
        entry: dict[str, Any] = {
            "step": label,
            "success": res.success,
            "extrinsic_id": getattr(res, "extrinsic_id", None),
            "block_hash": getattr(res, "block_hash", None),
            "error": _fmt_err(res.error) if not res.success else None,
        }
        report.append(entry)
        print(json.dumps(entry))

    print(json.dumps({"netuid": netuid, "steps": report}, indent=2))


@app.command("update-identity")
def update_identity(
    netuid: int = 680,
    subnet_name: str = "Tensile",
    github_repo: str = "https://github.com/Faiz-abdurrachman/tensile",
    description: str = "Tensile — Adversarial Co-Evolutionary DeFi Risk Stress-Testing & Parameter Optimization Subnet (Rust REVM + Drand)",
    wallet_name: str = "stressevm_test",
    hotkey_name: str = "owner_val",
    network: str = "test",
) -> None:
    """Update on-chain subnet identity (name, GitHub URL, description) for a live subnet."""
    sub = bt.Subtensor(network)
    wallet = bt.Wallet(wallet_name, hotkey_name)
    res = sub.execute(
        bt.SetSubnetIdentity(
            netuid=netuid,
            subnet_name=subnet_name,
            github_repo=github_repo,
            description=description,
        ),
        wallet,
    )
    if not res.success:
        raise RuntimeError(f"SetSubnetIdentity failed: {_fmt_err(res.error)}")
    print(
        json.dumps(
            {
                "success": True,
                "netuid": netuid,
                "subnet_name": subnet_name,
                "github_repo": github_repo,
                "extrinsic_id": res.extrinsic_id,
                "block_hash": res.block_hash,
            },
            indent=2,
        )
    )


@app.command("enable-dual-mechanisms")
def enable_dual_mechanisms(
    netuid: int,
    max_allowed_uids: int = 128,
    wallet_name: str = "stressevm_test",
    hotkey_name: str = "owner_val",
    network: str = "test",
) -> None:
    """Set max_allowed_uids=128 and activate 2 independent mechanisms (50% Red / 50% Blue)."""
    sub = bt.Subtensor(network)
    wallet = bt.Wallet(wallet_name, hotkey_name)
    steps = [
        (
            "set_max_allowed_uids",
            bt.SetHyperparameter(netuid=netuid, name="max_allowed_uids", value=max_allowed_uids),
        ),
        ("set_mechanism_count_2", bt.SetMechanismCount(netuid=netuid, mechanism_count=2)),
    ]
    report: list[dict[str, Any]] = []
    for label, intent in steps:
        res = sub.execute(intent, wallet)
        entry = {
            "step": label,
            "success": res.success,
            "extrinsic_id": getattr(res, "extrinsic_id", None),
            "block_hash": getattr(res, "block_hash", None),
            "error": _fmt_err(res.error) if not res.success else None,
        }
        report.append(entry)
        print(json.dumps(entry))
    print(json.dumps({"netuid": netuid, "steps": report}, indent=2))


@app.command("submit-commit")
def submit_commit(
    netuid: int,
    mechid: int = 0,
    epoch: int = 1,
    wallet_name: str = "stressevm_miners",
    hotkey_name: str = "red_m1",
    tier: int = 3,
    reveal_delay_s: int = 30,
    network: str = "test",
) -> None:
    """Solve epoch locally via real Rust REVM and publish a Drand-timelocked on-chain channel commitment."""
    sub = bt.Subtensor(network)
    wallet = bt.Wallet(wallet_name, hotkey_name)

    cur_round = bt.timelock.current_round()
    reveal_round = cur_round + max(3, reveal_delay_s // 3)
    drand_hex = hashlib.sha256(f"tensile-sn-{netuid}-epoch-{epoch}".encode()).hexdigest()
    env = EconomicBudgetEnvelope.from_drand_pulse(epoch, drand_hex, num_pools=3)
    inc = DEFAULT_POOL_BASELINES[env.pool_id].model_copy(update={"e": epoch, "p": env.pool_id})

    if mechid == 0:
        miner = RedMinShockOptimizerMiner() if tier >= 3 else RedHeuristicMiner()
        payload = miner.solve(inc, env).to_compact_json()
    else:
        miner = BlueParetoOptimizerMiner() if tier >= 3 else BlueConservativeMiner()
        payload = miner.solve(env).to_compact_json()

    intent = bt.SetChannelCommitment(
        netuid=netuid,
        mechid=mechid,
        channel=CHANNEL_ID,
        data=payload,
        reveal_round=reveal_round,
        max_burn_tao="0",
    )
    res = sub.execute(intent, wallet)
    if not res.success:
        raise RuntimeError(f"SetChannelCommitment failed: {res.error.code} — {res.error.remediation}")
    print(
        json.dumps(
            {
                "success": True,
                "netuid": netuid,
                "mechid": mechid,
                "channel": CHANNEL_ID,
                "reveal_round": reveal_round,
                "payload_bytes": len(payload.encode()),
                "extrinsic_id": res.extrinsic_id,
                "block_hash": res.block_hash,
            },
            indent=2,
        )
    )


@app.command("score-epoch")
def score_epoch(
    netuid: int,
    epoch: int = 1,
    wallet_name: str = "stressevm_test",
    hotkey_name: str = "owner_val",
    network: str = "test",
    receipts_dir: Path = Path("receipts"),
    dry_run: bool = False,
) -> None:
    """Read live on-chain channel commitments from Finney Testnet, replay on Rust REVM, and set CRv4 weights."""
    asyncio.run(_score_epoch_async(netuid, epoch, wallet_name, hotkey_name, network, receipts_dir, dry_run))


async def _score_epoch_async(
    netuid: int,
    epoch: int,
    wallet_name: str,
    hotkey_name: str,
    network: str,
    receipts_dir: Path,
    dry_run: bool,
) -> None:
    wallet = bt.Wallet(wallet_name, hotkey_name)
    async with bt.Subtensor(network) as client:
        mg = await client.subnets.metagraph(netuid=netuid)
        cur_round = bt.timelock.current_round()
        drand_hex = hashlib.sha256(f"tensile-sn-{netuid}-epoch-{epoch}".encode()).hexdigest()
        env = EconomicBudgetEnvelope.from_drand_pulse(epoch, drand_hex, num_pools=3)
        inc = DEFAULT_POOL_BASELINES[env.pool_id].model_copy(update={"e": epoch, "p": env.pool_id})

        red_commits: list[dict[str, Any]] = []
        blue_commits: list[dict[str, Any]] = []

        # Never score UID 0 (owner hotkey -> avoids MinerBurned penalty!)
        for uid, hotkey in enumerate(mg.hotkeys):
            if uid == 0:
                continue
            for mechid, bucket in ((0, red_commits), (1, blue_commits)):
                try:
                    rec = await client.identity.channel_commitment(
                        netuid=netuid, mechid=mechid, channel=CHANNEL_ID, hotkey_ss58=hotkey
                    )
                    if rec is None:
                        continue
                    revealed_list = getattr(rec, "revealed", None) or []
                    if revealed_list:
                        latest = revealed_list[-1]
                        raw_text = str(latest.get("data", ""))
                        commit_block = int(latest.get("block", 0) or 0)
                    else:
                        raw_text = str(getattr(rec, "data", "") or "")
                        commit_block = int(getattr(rec, "block", 0) or 0)
                    if raw_text.startswith("{"):
                        bucket.append(
                            {
                                "uid": uid,
                                "hotkey": hotkey,
                                "commit_block": commit_block,
                                "commit_hash": "0x" + hashlib.sha256(raw_text.encode()).hexdigest(),
                                "payload": json.loads(raw_text),
                            }
                        )
                except Exception:
                    continue

        receipt, _, _ = evaluate_epoch_deterministic(
            epoch=epoch,
            drand_randomness_hex=drand_hex,
            incumbent_params=inc,
            red_commits=red_commits,
            blue_commits=blue_commits,
        )

        receipts_dir.mkdir(parents=True, exist_ok=True)
        out_file = receipts_dir / f"testnet_netuid_{netuid}_epoch_{epoch}.json"
        out_file.write_text(json.dumps(asdict(receipt), indent=2), encoding="utf-8")

        weight_results = []
        for mechid, w_map in ((0, receipt.red_weights), (1, receipt.blue_weights)):
            nonzero = {int(k): float(v) for k, v in w_map.items() if float(v) > 0.0}
            if not nonzero:
                continue
            intent = bt.SetWeights(
                netuid=netuid,
                mechid=mechid,
                uids=list(nonzero.keys()),
                weights=list(nonzero.values()),
            )
            if dry_run:
                plan = await client.plan(intent, wallet)
                weight_results.append({"mechid": mechid, "dry_run": True, "ok": plan.ok, "weights": nonzero})
            else:
                res = await client.execute(intent, wallet)
                weight_results.append(
                    {
                        "mechid": mechid,
                        "success": res.success,
                        "extrinsic_id": getattr(res, "extrinsic_id", None),
                        "block_hash": getattr(res, "block_hash", None),
                        "error": _fmt_err(res.error) if not res.success else None,
                        "weights": nonzero,
                    }
                )

        print(json.dumps({"netuid": netuid, "epoch": epoch, "drand_round": cur_round, "red_commits": len(red_commits), "blue_commits": len(blue_commits), "receipt": str(out_file), "weight_results": weight_results}, indent=2))


if __name__ == "__main__":
    app()
