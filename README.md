# Tensile — Adversarial Co-Evolutionary DeFi Stress-Testing Subnet on Bittensor (`SN 680`)

> **2026 Bittensor Global Hackathon — Track 1: Build a Subnet**
> **Live Dashboard**: [`https://tensile.faizzz.web.id`](https://tensile.faizzz.web.id) · **Live Finney Testnet**: **`NetUID 680`** · **Live Subtensor EVM (`945`)**: `0x8ad196C6b58864abBfdDB972602CfDe78C07d7Bb`
>
> **Tensile** (*tensile strength × Bittensor*) is a deterministic Rust REVM bytecode stress-testing & Pareto-optimal DeFi risk parameter optimization subnet, live on **Bittensor Finney Testnet (`NetUID 680`)** with dual mechanisms (`mechid=0` Red-Team 50% / `mechid=1` Blue-Team 50%), Drand-timelocked on-chain channel commitments, and Subtensor EVM (`IGamma`, `IMetagraph`, `IDrand`).

---

## Why Tensile?

DeFi protocols lose billions to liquidation cascades, oracle staleness, and thin-liquidity AMM spirals—while paying `$250K–$8M/yr` to centralized risk firms using opaque simulations.

**Tensile** turns continuous DeFi risk hardening into a permissionless, **asymmetric verifiable commodity** on Bittensor:
- **Red-Team Miners (`mechid = 0`, 50%)** search adversarial attack graphs (`FL`, `SW`, `DP`, `BR`, `OR`, `LQ`, `RP`) minimizing exogenous shock `sb` to expose insolvency on pinned Solidity EVM bytecode.
- **Blue-Team Miners (`mechid = 1`, 50%)** solve a 6D constrained optimization `(ltv, lt, lb, bc, sc, kk)` holding strictly **`$0` bad debt** across Drand shocks + live Red-Team exploits while maximizing safe capital efficiency.
- **Co-Evolution Loop**: Winning Blue parameters harden the protocol for the next epoch; winning Red exploits immediately enter the Blue adversarial test suite.
- **Zero Miner HTTP Servers**: 100% Drand-timelocked on-chain channel commitments (`<= 500B` Red DSL, `<= 120B` Blue vector), eliminating SSRF and split-brain validator scoring.
- **Organic Alpha-Burn Demand**: DeFi protocols queue custom risk audits via Tensile Hub ([`StressEVMHub.sol`](contracts/src/StressEVMHub.sol)) on Subtensor EVM (`Chain ID 945 / 964`), burning subnet Alpha natively through `IGamma (0x0814)`.

---

## Verified Benchmarks & Live Testnet Results

| Layer | Suite | Result | Key Metric |
| :--- | :--- | :--- | :--- |
| **Live Finney Testnet (`NetUID 680`)** | `register_network` + `start_call` + `mech=2` | **LIVE & STARTED** | Identity **`Tensile`** (`8605204-0006`), **2 Mechanisms 50/50** (`8603814-0006`), `max_allowed_uids = 128`, CRv4 enabled |
| **Live Dual-Mech Emissions (`SN 680`)** | Non-owner miners + Drand + CRv4 `SetWeights` | **50/50 DISTRIBUTING** | `UID 1` Red (`8603943-0006`, `$6.76M` in `330µs`) → CRv4 `8603950-0006`; `UID 2` Blue (`8603946-0007`, `$0.00`) → CRv4 `8603953-0006`; **Block `8,605,007` Emission: `UID 1 = 73.8B (50%)`, `UID 2 = 73.8B (50%)`** |
| **Live Subtensor EVM (`Chain 945`)** | `StressEVMHub.sol` + `submitAuditJob` | **DEPLOYED & BOUND** | `0x8ad196C6b58864abBfdDB972602CfDe78C07d7Bb` (`netuid() == 680`, AuditJob #1 + `IDrand` round `34,594,780`) |
| **Solidity Contracts** (`contracts/`) | `forge test -vvv` | **7/7 PASS** | `StressEVMHub` (`IGamma`, `IMetagraph`, `IDrand`) + 3 Real DeFi Arenas (`$185M` simulated TVL) |
| **Rust REVM Engine** (`engine/`) | `cargo test --release` | **3/3 PASS** | Real Cancun EVM bytecode execution in **~0.51 ms** (`507–518 µs`) per run |
| **Bittensor v11 Subnet** (`subnet/`) | `uv run pytest -v` | **11/11 PASS** | Full **10-Attack Adversarial Proof Suite** + 6-Epoch 3-Pool E2E Co-Evolution (`0.0%` Red & Blue Sybil) |
| **1-Command Public Verifier** | `stressevm verify` | **PASS** | `snapshot_state_root_match: true`, `max_weight_diff: 0.0` |
| **Risk Arena Dashboard** (`web/`) | `pnpm build` | **PASS** | Liquid Glass 4-View Risk Terminal + Live Chain ID 945 RPC + On-Demand Rust REVM Replay |

---

## Monorepo Architecture

```text
stressevm/
├── shared/schemas/          # Frozen Day-0 JSON schemas (ActionPlan <=500B, RiskParams <=120B, EvalResult)
├── contracts/               # Foundry (Solc 0.8.24 Cancun)
│   ├── src/StressEVMHub.sol # Organic audit queue (IGamma 0x0814) + Risk Oracle (IMetagraph 0x0802 + IDrand 0x0810)
│   ├── src/pools/           # 3 Pinned Arenas: LendingPoolV3 ($50M), SubtensorAlphaVault ($15M), MorphoBlueIsoPool ($120M)
│   └── script/DeployHub.s.sol
├── engine/                  # Rust REVM (revm 43 + alloy-sol-types)
│   ├── crates/revm-runner/  # Sub-millisecond deterministic EVM bytecode runner CLI
│   └── snapshots/pools.json # Pinned creation bytecodes + SHA-256 snapshot_state_root hashes
├── subnet/                  # Bittensor SDK v11.3.8 Python Subnet
│   ├── stressevm/protocol/  # Pydantic v2 models + Drand Quicknet deterministic EconomicBudgetEnvelope
│   ├── stressevm/scoring/   # Telescoping Root-Cause Red scoring + Hard $0 Solvency L2-Clustered Blue scoring
│   ├── stressevm/neurons/   # 3-Tier Red/Blue Miners, Deterministic Validator, Live Finney Testnet Orchestrator
│   ├── stressevm/verifier/  # 1-Command Public Verifier CLI (`stressevm simulate` & `stressevm verify`)
│   └── tests/adversarial/   # 10-Attack Anti-Gaming Proof Suite + 6-Epoch 3-Pool E2E Test
├── web/                     # Next.js 15 + Tailwind v4 + viem Liquid Glass Risk Arena Dashboard
└── docs/                    # PROPOSAL_CHECKPOINT1.md, MECHANISM.md, TESTNET_EVIDENCE.md, LIMITATIONS.md
```

---

## Quickstart (Reproduce Everything in 60 Seconds)

### 1. Solidity Contracts & Bytecode Tests
```bash
cd contracts && forge test -vvv
```

### 2. Rust REVM Engine Release Build & Benchmark
```bash
cargo build --release --manifest-path engine/Cargo.toml
cargo test --release --manifest-path engine/Cargo.toml -- --nocapture
```

### 3. Bittensor v11 10-Attack Proof Suite, 6-Epoch Simulation & 1-Command Public Verifier
```bash
cd subnet
uv sync
uv run pytest -v
uv run stressevm simulate --epochs 6 --out-dir receipts
uv run stressevm verify receipts/epoch_1.json
```

### 4. Risk Arena Dashboard (Live Chain 945 RPC + Interactive Rust REVM Verifier)
```bash
cd web
pnpm install
pnpm dev
# Open http://localhost:3000
```

### 5. Verify Live Finney Testnet (`NetUID 680`), Subtensor EVM (`Chain ID 945`) & Live HTTPS Verifier
```bash
# Live HTTPS deterministic verifier
curl -sS -X POST "https://tensile.faizzz.web.id/api/verify" -H "Content-Type: application/json" -d '{"epoch":1}'

# Local Rust REVM replay of live NetUID 680 Epoch 1 receipt
uv run --directory subnet stressevm verify receipts/testnet_netuid_680_epoch_1.json

# Live Subtensor EVM (Chain ID 945) state
RPC=https://test.finney.opentensor.ai
HUB=0x8ad196C6b58864abBfdDB972602CfDe78C07d7Bb
cast call $HUB "netuid()(uint16)" --rpc-url $RPC        # -> 680
cast call $HUB "nextJobId()(uint256)" --rpc-url $RPC    # -> 2 (AuditJob #1 live on-chain)
```

---

## Documentation

- **Live Testnet & Subtensor EVM Evidence**: [docs/TESTNET_EVIDENCE.md](docs/TESTNET_EVIDENCE.md)
- **Checkpoint #1 Proposal**: [docs/PROPOSAL_CHECKPOINT1.md](docs/PROPOSAL_CHECKPOINT1.md)
- **Formal Mechanism Specification**: [docs/MECHANISM.md](docs/MECHANISM.md)
- **Known Limitations & Roadmap**: [docs/LIMITATIONS.md](docs/LIMITATIONS.md)
