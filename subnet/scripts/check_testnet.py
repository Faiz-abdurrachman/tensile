"""Pre-flight checker for Finney Testnet (bittensor==11.3.8) + Drand Quicknet."""

from __future__ import annotations

import json
import bittensor as bt


def main() -> None:
    sub = bt.Subtensor("test")
    reg_cost = sub.subnets.subnet_registration_cost() if hasattr(sub.subnets, "subnet_registration_cost") else None
    info = {
        "sdk_version": bt.__version__,
        "network": "test (wss://test.finney.opentensor.ai:443)",
        "live_block": sub.block,
        "finalized_block": sub.finalized_block,
        "drand_current_round": bt.timelock.current_round(),
        "subnet_registration_cost": str(reg_cost) if reg_cost is not None else "run: btcli -n test query subnet-registration-cost --json",
    }
    print(json.dumps(info, indent=2))


if __name__ == "__main__":
    main()
