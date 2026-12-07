# Tensile — Checkpoint #1 Project Proposal

- **Hackathon**: 2026 Bittensor Global Hackathon (Federation × HackQuest)
- **Selected Track**: **Track 1 — Build a Subnet**
- **Project Name**: **Tensile** — *Adversarial Co-Evolutionary DeFi Stress-Testing & Parameter Optimization Subnet*
- **Live Web Dashboard**: **[`https://tensile.faizzz.web.id`](https://tensile.faizzz.web.id)** *(anchored on-chain via `set_subnet_identity` `8605204-0006`)*
- **Public GitHub Repository**: **[`https://github.com/Faiz-abdurrachman/tensile`](https://github.com/Faiz-abdurrachman/tensile)**
- **Live Finney Testnet Subnet**: **`NetUID 680`** — **`STARTED`** (`mechanism_count = 2` [50% Red / 50% Blue], `max_allowed_uids = 128`, `CommitRevealWeightsEnabled = True`, **live 50/50 Yuma emissions active on non-owner `UID 1` & `UID 2`**)
- **Live Subtensor EVM Hub (`Chain ID 945`)**: Tensile Hub ([`StressEVMHub.sol`](../contracts/src/StressEVMHub.sol)) at **`0x8ad196C6b58864abBfdDB972602CfDe78C07d7Bb`** (`netuid() == 680`, live Audit Job #1 + `IDrand` round `34,594,780`)

> **30-Second Independent Judge Verification**
> 1. **Live Risk Arena + One-Click Deterministic Replay**: Open [`https://tensile.faizzz.web.id`](https://tensile.faizzz.web.id) or run:
>    ```bash
>    curl -sS -X POST "https://tensile.faizzz.web.id/api/verify" \
>      -H "Content-Type: application/json" -d '{"epoch":1}'
>    # -> {"verdict":"PASS","pool_name":"LendingPoolV3","snapshot_state_root_match":true,"max_weight_diff":0,"red_weights":{...,"99":0},"blue_weights":{...,"98":0},"elapsed_ms":2}
>    ```
> 2. **Live Subtensor EVM (`Chain ID 945`) On-Chain State**:
>    ```bash
>    cast call 0x8ad196C6b58864abBfdDB972602CfDe78C07d7Bb "netuid()(uint16)" --rpc-url https://test.finney.opentensor.ai    # -> 680
>    cast call 0x8ad196C6b58864abBfdDB972602CfDe78C07d7Bb "nextJobId()(uint256)" --rpc-url https://test.finney.opentensor.ai # -> 2
>    ```
> 3. **Local Rust REVM Replay of Live `NetUID 680` Epoch 1 Receipt**:
>    ```bash
>    uv run --directory subnet stressevm verify receipts/testnet_netuid_680_epoch_1.json
>    # -> {"verdict": "PASS", "pool_name": "SubtensorAlphaVault", "snapshot_state_root_match": true, "max_weight_diff": 0.0}
>    ```

---

## 1. Executive Summary & Market Problem

DeFi lending markets, stablecoin CDPs, perpetual DEXs, and curated vaults (Aave, Morpho, Euler, Curve, and emerging Subtensor EVM dTAO vaults) secure over **$100B+ in TVL**. Yet continuous economic risk management is controlled by a two-firm oligopoly (**Chaos Labs** and **Gauntlet**) charging **$250K–$1M+/yr** for mid-tier protocols and **$3M–$8M/yr** for Tier-1 DAOs—highlighted in April 2026 when Chaos Labs walked away from Aave V4's proposed $5M/yr renewal demanding $8M/yr.

Centralized risk retainers break down in three ways:
1. **Black-Box Off-Chain Modeling**: Protocols pay millions for private Monte Carlo spreadsheets rather than reproducible simulations executed against deployed Solidity bytecode.
2. **Static Coverage on a Moving Surface**: A small quant firm cannot continuously search the combinatorial attack surface (flashloans + thin AMM exit depth + oracle lag + multi-bucket liquidation cascades) as liquidity shifts every block.
3. **Unverifiable Recommendations**: DAOs and vault curators cannot independently prove that proposed parameters (`LTV`, `LiquidationThreshold`, `LiquidationBonus`, `BorrowCap`, `SupplyCap`, `Kink`) hold `$0` bad debt under adversarial multi-step execution.

**Tensile** (*tensile strength × Bittensor*) replaces opaque risk retainers with an open, cryptographically verifiable Bittensor subnet (**live on Finney Testnet `NetUID 680`**) where global quant, MEV, and RL miners co-evolve **economic exploit traces (Red-Team)** and **safe risk parameterizations (Blue-Team)** against real compiled Solidity EVM bytecode—deterministically verified in **~0.51 ms** (`507–518 µs`) on CPU via **Rust REVM 43**.

---

## 2. Proposed Solution, Asymmetric Verification & White-Space Moat

### Why Economic Stress-Testing Fits Bittensor Natively
DeFi economic risk exhibits **textbook asymmetric verification**:
- **Hard to Produce (Miner Search)**: Finding minimum-shock, multi-step flashloan + AMM slippage + oracle-lag + liquidation-cascade traces—or solving 6D Pareto-optimal risk surfaces across volatile collateral regimes—is an NP-hard search problem over high-dimensional EVM state.
- **Sub-Millisecond & Deterministic to Verify (Validator Execution)**: Replaying a miner's compact action plan or evaluating a parameter vector on a pinned EVM snapshot inside **Rust REVM 43** takes **~0.51 ms on CPU** with **0% false positives** and zero subjective LLM-as-a-judge drift.
- **Perpetual Moving Target**: Every new collateral asset, AMM liquidity shift, oracle heartbeat change, or vault upgrade alters the EVM state space—preventing commoditization by a single static foundation model.

### Competitive Landscape & Zero-Clone Proof

| Dimension | **Tensile (`SN 680`)** | Chaos Labs / Gauntlet | Static Smart-Contract Audit Subnets (e.g., Bitsec) | Local Fuzzers (Echidna / Foundry) |
| :--- | :--- | :--- | :--- | :--- |
| **Target Failure Class** | **Economic solvency & liquidation cascades** (valid code, broken parameters) | Economic risk modeling | **Code bugs** (reentrancy, access control, integer overflow) | Unit/property code invariants |
| **Execution Ground Truth** | **Real compiled Solidity EVM bytecode** in Rust REVM 43 (`~0.51 ms`) | Off-chain proprietary Python/Monte Carlo models | LLM / static analyzers (subjective or noisy) | Local single-developer CPU |
| **Verification Objectivity** | **100% deterministic**, 1-command public replay (`max_weight_diff = 0.0`) | Opaque PDF / dashboard reports | Non-deterministic / human triage needed | No continuous adversarial incentive |
| **Defense Output** | **Auto-synthesized Pareto-optimal safe parameters** published on-chain | Manual governance forum proposals | Vulnerability report only | Failing call sequence only |
| **Annual Buyer Cost** | **$30K–$600K/yr** via Gamma Alpha-burn (`IGamma 0x0814`) | **$250K–$8M/yr** centralized retainer | Per-commit audit fees | Internal engineering payroll |

Tensile occupies an **unoccupied white space** on Bittensor mainnet: existing security subnets audit Solidity syntax bugs, whereas Tensile continuously hardens live economic risk parameters against adversarial capital-market execution.

---

## 3. Technical Architecture & Live On-Chain Proof (`NetUID 680` + Chain `945`)

```text
+-------------------------+        IGamma (0x0814) / TAO Escrow     +-----------------------------+
|  DeFi Protocol / DAO /  | --------------------------------------> |   Tensile Hub               |
|  Vault Curator (Buyer)  |        submitAuditJob(...)              |   (StressEVMHub.sol, 945)   |
+-------------------------+                                         |   0x8ad196...07d7Bb (SN680) |
                                                                    +--------------+--------------+
             IMetagraph (0x0802) & IDrand (0x0810)                                 | publishEpochVerdict
                                                                                   v & getLatestSafeParams
+-------------------------+   100% On-Chain Drand-Timelocked        +-----------------------------+
| Red Miners (mech 0, 50%)|   Commitments (<=500B / <=120B)         |   Bittensor SDK v11.3.8     |
| Blue Miners(mech 1, 50%)| --------------------------------------> |   NetUID 680 (CRv4, 2 Mechs)|
+-------------------------+   (Zero HTTP reveal servers -> 0 SSRF)  +--------------+--------------+
                                                                                   |
                                                                      Deterministic REVM (~0.51ms)
                                                                                   v
                                                                    +-----------------------------+
                                                                    |  Rust REVM 43 Engine        |
                                                                    |  (engine/crates/revm-runner)|
                                                                    |  - LendingPoolV3 ($50M)     |
                                                                    |  - SubtensorAlphaVault($15M)|
                                                                    |  - MorphoBlueIsoPool ($120M)|
                                                                    +-----------------------------+
```

### Core Components (Built, Tested & Running Live)
1. **Rust REVM 43 Deterministic Engine ([`engine/crates/revm-runner`](../engine/crates/revm-runner))**:
   - Executes pinned, SHA-256 hashed Solc `0.8.24` (Cancun) pool creation bytecodes offline in **~0.51 ms/run** (`cargo test --release`: **3/3 PASS**).
   - Evaluates three realistic compiled Solidity DeFi pools (`$185M` aggregate simulated TVL, `forge test`: **7/7 PASS**): **`LendingPoolV3`** ($50M LST depeg + AMM slippage), **`SubtensorAlphaVault`** ($15M thin-liquidity dTAO Alpha spiral), and **`MorphoBlueIsoPool`** ($120M 91.5% LLTV whale-concentrated vault).
2. **Live Bittensor SDK v11.3.8 Dual-Mechanism Subnet (`NetUID 680`)**:
   - Native **`mechanism_count = 2`** (50% Red `mechid=0` / 50% Blue `mechid=1`), `max_allowed_uids = 128`, `CommitRevealWeightsEnabled = True` (CRv4 Drand timelock), non-owner miner coldkey isolation (`0` `MinerBurned` overlap).
   - **Zero Miner HTTP Servers**: Red payloads (`<= 500B` structured DeFi DSL) and Blue payloads (`<= 120B` 6D risk vector) live 100% on-chain via Drand-timelocked `SetChannelCommitment`, eliminating SSRF, OOM DoS, and validator split-brain.
3. **Live Subtensor EVM Contract (`StressEVMHub.sol` on Chain ID `945`)**:
   - Deployed at **`0x8ad196C6b58864abBfdDB972602CfDe78C07d7Bb`** integrating verbatim `IGamma` (`0x0814`), `IMetagraph` (`0x0802`), and `IDrand` (`0x0810`) precompiles.
   - `submitAuditJob(..., useGamma)` supports both production Gamma Alpha-burn and TAO escrow fallback; `publishEpochVerdict(...)` verifies live validator permits via `IMetagraph`; `getLatestSafeParams(poolId)` exposes the verified Risk Oracle on-chain.
4. **1-Command Public Verifier (`stressevm verify`) & Live HTTPS Dashboard (`https://tensile.faizzz.web.id`)**:
   - Any judge or DeFi risk guardian can replay any epoch receipt locally in Rust REVM or live via `/api/verify`, verifying bytecode state roots and exact validator weights (`max_weight_diff = 0.0`).

### Live On-Chain Proof Snapshot (`NetUID 680` & Chain `945`)
*Full log with block hashes & CLI verification commands in [docs/TESTNET_EVIDENCE.md](TESTNET_EVIDENCE.md).*

| Milestone | On-Chain Extrinsic / Tx Hash | Verified Live Outcome |
| :--- | :--- | :--- |
| **Register & Activate `NetUID 680`** | `8603717-0006` · `8603776-0005` | `SubnetLifecycleState.STARTED`, `tempo = 360`, CRv4 enabled |
| **Dual Mechanisms (50/50 Red/Blue)** | `8603810-0008` · `8603814-0006` | `max_allowed_uids = 128`, `mechanism_count = 2` |
| **On-Chain Identity (`Tensile`)** | `8605204-0006` | Anchors `Tensile`, `https://tensile.faizzz.web.id`, GitHub repo |
| **Non-Owner Miners + Drand Commits** | `8603943-0006` (Red) · `8603946-0007` (Blue) | Red `UID 1`: `311B` → **`$6.76M` bad debt** (`330µs` REVM); Blue `UID 2`: `79B` → **`$0.00` bad debt** (LTV `78% → 24%`) |
| **Dual-Mech CRv4 Timelocked Weights** | `8603950-0006` (`m0`) · `8603953-0006` (`m1`) | Auto-revealed `Weights[680] = [(0, [(1, 65535)])]` & `mechid=1` |
| **Live 50/50 Yuma Emissions Active** | Block `8,605,007` (`Emission[680]`) | `UID 0`: `147.6B` (`Dividends: 65534`), **`UID 1` Red: `73.8B` (50.0%)**, **`UID 2` Blue: `73.8B` (50.0%)** |
| **Subtensor EVM Hub + Live `IDrand`** | `0x3e04f108...2db6` · `0x4e028d78...2a1e` | Bound `netuid() == 680`, Audit Job #1 (`0.01 tTAO`), live `IDrand` round `34,594,780` |

---

## 4. Incentive Mechanism Design & Verified Anti-Gaming Proofs

*Full formal specification in [docs/MECHANISM.md](MECHANISM.md); exact implementation in [`coevolution.py`](../subnet/stressevm/scoring/coevolution.py) & [`lib.rs`](../engine/crates/revm-runner/src/lib.rs).*

### Co-Evolution Loop
Each epoch $e$, every validator derives an identical Drand-seeded Economic Budget Envelope $\mathcal{E}_e = (\text{pool\_id}, B_{\text{flash}}, \delta_{\max}, \Delta t_{\text{oracle}})$ from `SHA256("stressevm:v1:" || e || drand_pulse)` so miners cannot use unrealistic infinite-capital exploits.

- **Mechanism 0 — Red-Team (`50%` emission): Severity-Efficiency + Telescoping Root-Cause Deduplication**:
  $$E_{\text{red}}(i) = \frac{\ln\!\left(1 + \text{BadDebt}_i / \text{PoolTVL}\right)}{\left(\text{ShockBps}_i / 10000\right)^{1.5} + 0.01}$$
  Traces violating $\mathcal{E}_e$ or yielding `$0` bad debt score `0.0`. Valid traces are canonicalized inside Rust REVM to:
  $$\text{fp}_i = \text{SHA256}(\texttt{pool\_id} \,\|\, \texttt{unique\_sorted\_ops} \,\|\, \texttt{cascade\_depth} \,\|\, \texttt{violated\_invariant})$$
  Within each equivalence class $\text{fp}$, commits are ordered chronologically by `(commit_block, -E_red, commit_hash)`. The first valid discoverer establishes frontier $F$; any later commit in the same class earns **`0.0`** unless it beats $F$ by $\ge \varepsilon_{\text{red}} = 3\%$ (`margin_eps = 0.03`), earning only the marginal delta $E_{\text{red}} - F$.

- **Mechanism 1 — Blue-Team (`50%` emission): Hard `$0` Solvency Gate + L2-Clustered Pareto Utility**:
  Each 6D candidate $\theta_j = (\text{ltv}, \text{lt}, \text{lb}, \text{bc}, \text{sc}, \text{kk})$ is replayed across **3 deterministic Drand shock tiers** (`50%`, `75%`, `100%` of $\delta_{\max}$) **plus up to the top-3 winning Red-Team attacks** from `mechid = 0`. Any trace yielding `BadDebt > 0` triggers an immediate **`0.0` hard solvency gate**. Surviving configs are scored on:
  $$E_{\text{blue}}(j) = \max\!\left(0,\; \frac{\text{CapitalEfficiencyBps}_j}{10000} - \lambda \cdot \frac{\text{LiquidationFrictionBps}_j}{10000}\right), \quad \lambda = 0.25$$
  where $\text{CapitalEfficiencyBps} = \lfloor \text{ltv} \cdot \text{bc} \cdot \text{sc} / 10^8 \rfloor$. Ordered chronologically by `(commit_block, -E_blue, commit_hash)`, any candidate within normalized 6D L2 radius `cluster_radius = 0.015` of an earlier accepted vector earns **`0.0`** unless it improves efficiency by $\ge$ `improve_eps = 0.01`. The winning $\theta^*_e$ automatically hardens the pool's incumbent state for its next epoch.

### Explicit Threat Model & Verified Adversarial Suite (`uv run pytest -v`: 11/11 PASS)

| Attack Vector | Tensile Structural Defense | Verified Result |
| :--- | :--- | :--- |
| **`±1 bps` Red Sybil / `±0.01` Blue Sybil Farming** | Rust REVM Root-Cause Canonicalization (`mechid 0`) + 6D L2-Ball Dominance (`mechid 1`) | **0.0% reward capture** |
| **Cross-Epoch Sandbagging / Static Replay** | Winning Blue $\theta^*_e$ automatically hardens $\theta_{e+1}$ + fresh Drand shock envelopes | **6-epoch 3-pool E2E verified** |
| **Weight Copying & Mempool Front-Running** | Mandatory **Commit-Reveal v4** (`CommitRevealWeightsEnabled = True`) + Drand encrypted commits | **Live on `NetUID 680`** |
| **Selective Reveal / Validator Split-Brain / SSRF** | **Zero miner HTTP servers.** Compact `<=500B` / `<=120B` payloads live 100% on-chain | **Verified `<=512B`** |
| **Unsafe Yield Farming & Malformed DoS Payloads** | Hard `$0` bad-debt solvency gate + strict Pydantic/Solidity bounds + isolated rejection | **0.0% reward capture** |
| **Tampered Validator Weights / Swapped Bytecode** | Deterministic 1-command replay (`stressevm verify`) against pinned Solc `0.8.24` SHA-256 roots | **Caught (exit 1)** |

---

## 5. Commercial Sustainability, dTAO Value Capture & Miner Economics

Tensile is engineered from Day 1 to be **subnet-profitable**—generating external B2B cash flows that programmatically buy and burn Tensile Alpha via Subtensor's native **`IGamma` (`0x0814`)** precompile, rather than relying on perpetual TAO emission subsidies.

### Pricing Tiers & Organic Alpha Buy-and-Burn Flywheel

| Customer Tier | Target Buyer | Pricing (Paid in `$1`-Pegged Gamma → Burns Alpha) | Deliverable |
| :--- | :--- | :--- | :--- |
| **Vault Curator Guard** | Morpho Blue / Euler V2 curators, Subtensor EVM dTAO vaults | **$2,500 / mo** (`$30K/yr`) | Continuous 24/7 stress-testing + verified safe LLTV/cap ceiling feed |
| **Mid-Tier Lending DAO** | L2 lending markets, stablecoin CDPs (`$50M–$500M` TVL) | **$15,000 / mo** (`$180K/yr`) | Custom mainnet fork snapshots + on-chain `getLatestSafeParams(poolId)` Risk Oracle |
| **Tier-1 Protocol Retainer** | Multi-billion TVL lending / perp protocols (`$1B+` TVL) | **$50,000 / mo** (`$600K/yr` — **8–13× cheaper** than Chaos Labs) | Multi-pool continuous co-evolution + pre-upgrade governance simulation proofs |

**Unit Economics Proof**: Signing just **25 vault curators** (`$750K/yr`) + **10 mid-tier DAOs** (`$1.8M/yr`) drives **$2.55M/yr in direct organic Gamma spend**, continuously burning Tensile Alpha on Subtensor independent of speculative emissions.

### CPU-Only Miner Economics (Anti-Death-Spiral Design)
Unlike GPU-heavy inference or training subnets where miners bleed `$1,500–$3,000/mo` per H100 node and capitulate whenever Alpha dips, Tensile is a **low-CapEx algorithmic intelligence subnet**:
- **Hardware Footprint**: Running Rust REVM 43 (`~0.51 ms/eval` = `~1,950 evals/sec/core`) with evolutionary search or lightweight RL runs comfortably on a **`$40–$80/mo` 8-vCPU commodity server**.
- **Edge Source**: Profitability comes from better DeFi search heuristics, AMM/liquidation math, and optimization algorithms—not raw hardware leasing—keeping miner participation sticky through early dTAO price discovery.

### 3-Phase Go-To-Market (Beachhead → Multi-Chain Scale)
1. **Beachhead (Months 1–3)**: Native **Subtensor EVM (`Chain ID 964`) dTAO vaults & lending protocols**—zero bridge friction since `StressEVMHub.sol` already lives natively on Subtensor EVM.
2. **Expansion (Months 4–9)**: Independent **Morpho Blue & Euler V2 vault curators** (e.g., mid-sized curators priced out of $3M+ retainers who still need verifiable risk certification to attract institutional LPs).
3. **Scale (Months 10+)**: Multi-chain Ethereum, Arbitrum, and Base lending DAOs consuming verified parameter bounds via cross-chain oracle relays + pre-upgrade CI/CD audit gates.

---

## 6. Bittensor v11 Integration & Execution Roadmap

Built end-to-end on **`bittensor==11.3.8`** (`intents -> plan() -> execute()`), **Commit-Reveal v4**, native **Dual-Mechanism (`mechanism_count = 2`)**, Drand-timelocked **Channel Commitments**, and **Subtensor EVM (`Chain ID 945 / 964`)**.

| Phase | Dates (UTC+7 / WIB) | Status & Concrete Milestones |
| :--- | :--- | :--- |
| **Sprint 0: Checkpoint #1 & Live Testnet `NetUID 680`** | Dec 6 – Dec 9, 2026 | ✅ **COMPLETE** — Registered & activated live Finney Testnet **`NetUID 680`** (`STARTED`, on-chain identity `"Tensile"` [`8605204-0006`], **`mechanism_count = 2`** 50/50 Red/Blue [`8603814-0006`]), deployed & bound `StressEVMHub.sol` on Chain `945` (`0x8ad196...7d7Bb`), executed live Audit Job #1 (`IDrand` round `34,594,780`), and launched HTTPS dashboard at `https://tensile.faizzz.web.id`. |
| **Sprint 1: Rust REVM 43 Core, 10-Attack Proofs & UI** | Dec 6 – Dec 17, 2026 | ✅ **COMPLETE EARLY** — 3 compiled Solc `0.8.24` pools (`forge test`: 7/7), Rust REVM 43 runner (`~0.51 ms`, `cargo test`: 3/3), 10-attack adversarial proof suite (`pytest`: 11/11), 1-command `stressevm verify` CLI + live `/api/verify`, and Next.js 15 Liquid Glass Risk Arena Dashboard. |
| **Sprint 2: Live Multi-Miner Soak & Checkpoint #2** | Dec 10 – Dec 22, 2026 | 🔄 **IN PROGRESS (Epoch 1 Live!)** — Non-owner Red (`UID 1`) & Blue (`UID 2`) miners already live on `NetUID 680` with Drand channel commits (`8603943-0006`, `8603946-0007`), dual-mechanism CRv4 `SetWeights` (`8603950-0006`, `8603953-0006`), and verified 50/50 Yuma emissions (`[147.6B, 73.8B, 73.8B]`). Remaining for CP #2: multi-epoch live soak (`>= 5` epochs + live Sybil `0.0%` miner), on-chain `StressEVMHub.publishEpochVerdict(...)` (verifying `IMetagraph 0x0802`), and first-draft demo video. |
| **Soak Period (Holiday Buffer)** | Dec 23 – Jan 2, 2027 | Continuous live `NetUID 680` soak accumulating 20+ on-chain scored epochs and real multi-pool co-evolution telemetry. |
| **Sprint 3 & 4: Mainnet Fork Snapshots, Demo Video & Final** | Jan 3 – Jan 12, 2027 | Expand mainnet fork snapshot coverage (PyO3 + Rayon parallel REVM batching), record polished 3-minute live demo walkthrough, finalize Bitstarter GTM pitch deck, submit before Jan 12, 2027 22:59 WIB. |

---

## 7. Supporting Technical Documentation

- **Live On-Chain Evidence Log (`NetUID 680` & Chain `945`)**: [docs/TESTNET_EVIDENCE.md](TESTNET_EVIDENCE.md)
- **Formal Incentive Mechanism Specification**: [docs/MECHANISM.md](MECHANISM.md)
- **Known Limitations, Assumptions & Production Path**: [docs/LIMITATIONS.md](LIMITATIONS.md)
- **Quickstart & Reproducibility Guide**: [README.md](../README.md)
