# Tensile — Checkpoint #1 Project Proposal

- **Hackathon**: 2026 Bittensor Global Hackathon (Federation × HackQuest)
- **Selected Track**: **Track 1 — Build a Subnet**
- **Project Name**: **Tensile** — *Adversarial Co-Evolutionary DeFi Stress-Testing & Parameter Optimization Subnet*
- **Live Web Dashboard**: **[`https://tensile.faizzz.web.id`](https://tensile.faizzz.web.id)** *(anchored on-chain via `SetSubnetIdentity` `8605204-0006`)*
- **Live Finney Testnet Subnet**: **`NetUID 680`** — **`STARTED`** (**`mechanism_count = 2`** [50% Red / 50% Blue], `max_allowed_uids = 128`, `CommitRevealWeightsEnabled = True`, **live 50/50 Yuma emissions distributing to non-owner `UID 1` & `UID 2`**)
- **Live Subtensor EVM Hub (`Chain ID 945`)**: Tensile Hub ([`StressEVMHub.sol`](../contracts/src/StressEVMHub.sol)) at **`0x8ad196C6b58864abBfdDB972602CfDe78C07d7Bb`** (`netuid() == 680` bound via Tx `0x12085fc7...48e3`; Live Audit Job #1 + `IDrand` round `34,594,780` via Tx `0x4e028d78...2a1e`)
- **Full On-Chain Evidence Log**: [docs/TESTNET_EVIDENCE.md](TESTNET_EVIDENCE.md)

---

## 1. Executive Summary & Market Problem

DeFi protocols secure over $100B+ in TVL across lending markets, stablecoins, perpetual DEXs, and curated vaults (Aave, Morpho, Euler, Curve, and emerging Subtensor-EVM vaults). Yet economic risk management remains dominated by a centralized oligopoly (**Chaos Labs**, **Gauntlet**) charging **$3M–$8M per year per protocol**—highlighted in April 2026 when Chaos Labs walked away from Aave V4's proposed $5M/yr renewal demanding $8M/yr.

Worse, centralized risk retainers suffer from three structural flaws:
1. **Opaque Off-Chain Modeling**: Protocols pay millions for black-box Monte Carlo spreadsheets rather than reproducible simulations on actual deployed EVM bytecode.
2. **Static Coverage**: A small centralized quant team cannot continuously search the combinatorial, multi-protocol attack surface (flashloans + thin DEX liquidity + oracle lag + liquidation cascades) as collateral pools and liquidity depths shift every block.
3. **Misaligned Verification**: Protocols cannot independently verify whether recommended risk parameters (`LTV`, `LiquidationThreshold`, `LiquidationBonus`, `BorrowCap`, `SupplyCap`) truly hold `$0` bad debt under adversarial multi-step execution.

**Tensile** (*tensile strength × Bittensor*) replaces opaque $5M/yr risk retainers with an open, cryptographically verifiable Bittensor subnet (`NetUID 680` live on Finney Testnet) where global quant/MEV/RL miners continuously co-evolve **economic attack traces (Red-Team)** and **safe risk parameterizations (Blue-Team)** against real compiled Solidity EVM bytecode—verified deterministically in **~0.51 ms** (`507–518 µs`) on CPU using **Rust REVM 43**.

---

## 2. Proposed Solution & Why Bittensor?

Economic stress-testing exhibits **textbook asymmetric verification**:
- **Hard to Produce (Miner Search)**: Discovering minimum-shock, multi-step flashloan + AMM slippage + liquidation-cascade traces—or solving Pareto-optimal multi-parameter risk surfaces across volatile collateral regimes—is an NP-hard search problem across high-dimensional EVM state spaces.
- **Cheap & Deterministic to Verify (Validator Execution)**: Replaying a miner's compact action plan or evaluating a parameter vector on a pinned EVM state snapshot inside **Rust REVM 43** takes **~0.51 ms on CPU** with **0% false positives** and zero subjective LLM-as-a-judge drift.

Unlike commodity GPU/inference subnets, **Tensile** is a **high-margin, low-CapEx intelligence subnet** where miners compete via algorithmic search quality (evolutionary optimization, RL, symbolic/MEV heuristics) rather than raw GPU rental, making miner economics resilient to token volatility. Because every new collateral token, AMM curve, oracle feed, or protocol upgrade reshapes the EVM state space, this is a perpetual moving-target frontier that cannot be commoditized by a static frontier LLM release.

---

## 3. Technical Architecture

```text
+-------------------------+        GammaPrecompile (0x0814)         +-----------------------------+
|  DeFi Protocol / DAO /  | --------------------------------------> |   Tensile Hub               |
|  Vault Curator (Buyer)  |        Submit Custom Audit Job          |   (StressEVMHub.sol, 945)   |
+-------------------------+                                         |   0x8ad196...07d7Bb (SN680) |
                                                                    +--------------+--------------+
             MetagraphPrecompile (0x0802) & DrandPrecompile (0x0810)               | Publish Verified
                                                                                   v Safe Params θ*
+-------------------------+   100% On-Chain Drand-Timelocked        +-----------------------------+
| Red Miners (mech 0, 50%)|   Commitments (<=500B / <=120B)         |   Bittensor SDK v11.3.8     |
| Blue Miners(mech 1, 50%)| --------------------------------------> |   NetUID 680 (CRv4, 2 Mechs)|
+-------------------------+   (Zero HTTP reveal servers -> 0 SSRF)  +--------------+--------------+
                                                                                   |
                                                                      Deterministic CLI (~0.51ms)
                                                                                   v
                                                                    +-----------------------------+
                                                                    |  Rust REVM 43 Engine        |
                                                                    |  (engine/crates/revm-runner)|
                                                                    |  - LendingPoolV3 ($50M)     |
                                                                    |  - SubtensorAlphaVault($15M)|
                                                                    |  - MorphoBlueIsoPool ($120M)|
                                                                    +-----------------------------+
```

### Core Components (Already Built & Verified)
1. **Rust REVM 43 Deterministic Engine (`engine/crates/revm-runner`)**:
   - Executes pinned, SHA-256 hashed Solc `0.8.24` (Cancun) EVM pool creation bytecodes offline in **~510 µs/trace** (`cargo test --release`: 3/3 passing), guaranteeing 100% deterministic validator consensus.
   - Evaluates three realistic compiled Solidity DeFi arenas parameterized per epoch by Drand randomness: (a) **`LendingPoolV3`** ($50M TVL LST Depeg + AMM Slippage), (b) **`SubtensorAlphaVault`** ($15M TVL Thin-Liquidity dTAO Alpha Spiral), and (c) **`MorphoBlueIsoPool`** ($120M TVL 91.5% LLTV Whale-Concentrated Vault).
2. **Live Bittensor SDK v11 Subnet (`NetUID 680`, `bittensor==11.3.8`)**:
   - Live **Dual-Mechanism (`mechanism_count = 2`, Extrinsic `8603814-0006`)** separating **Red-Team (`mechid = 0`, 50%)** and **Blue-Team (`mechid = 1`, 50%)**, with `CommitRevealWeightsEnabled = True` (CRv4 Drand timelock) and `max_allowed_uids = 128` (`8603810-0008`).
   - **100% On-Chain Drand-Timelocked Channel Commitments**: Red-Team miners submit compact Structured DeFi Action-Plan DSL payloads (`<=500B`); Blue-Team miners submit compact 6D risk vectors (`<=120B`). Zero miner-hosted HTTP reveal servers completely eliminates SSRF, OOM DoS, and selective-reveal split-brain across validators.
3. **Live Subtensor EVM Contract (Tensile Hub / `StressEVMHub.sol` on Chain ID `945` at `0x8ad196C6b58864abBfdDB972602CfDe78C07d7Bb`)**:
   - Integrates **`GammaPrecompile` (`0x...0814`)** so external buyers submit custom risk-audit jobs paid in `$1`-pegged Gamma credits (auto-burning subnet Alpha!), with TestTAO escrow fallback verified live via **Audit Job #1** (Tx `0x4e028d78...2a1e`, live `IDrand` round `34,594,780`).
   - Integrates **`MetagraphPrecompile` (`0x...0802`)** and **`DrandPrecompile` (`0x...0810`)** so authorized validators publish each epoch's verified safe parameter vector $\theta^*$ and worst cascade fingerprint on-chain (`getLatestSafeParams(poolId)`).
4. **1-Command Public Verifier CLI (`stressevm verify receipts/epoch_1.json`) & Next.js 15 Liquid Glass Risk Arena Dashboard**:
   - Any judge or DeFi protocol can independently replay any epoch's commitments in Rust REVM locally and confirm exact validator weights (`verdict: PASS`, `max_weight_diff: 0.0`), alongside a live visual Risk Arena Dashboard displaying interactive 8-bucket solvency horizons, Red-Team attack sequences, Blue-Team Pareto frontiers, live Chain `945` precompile status, and one-click Rust REVM replay.

---

## 4. Incentive Mechanism Design & Anti-Gaming Proofs

### Adversarial Co-Evolution Loop
Each epoch $e$, validators derive a Drand-seeded challenge $(P_e, \theta_e, \mathcal{E}_e)$ where $\theta_e$ is the incumbent risk configuration and $\mathcal{E}_e = (B_{\text{flash}}, \delta_{\max}, \Delta t_{\text{oracle}}, G_{\max})$ defines a realistic **Economic Budget Envelope** (preventing unrealistic infinite-capital exploits).

- **Mechanism 0 — Red-Team Scoring (Economic Attack Efficiency)**:
  $$E_{\text{red}}(m) = \frac{\log(1 + \text{BadDebtUSD}(m) / \text{PoolTVL})}{\left(\text{ShockBps}(m) / 10000\right)^{1.5} + \epsilon_{\text{shock}}}$$
  Traces violating $\mathcal{E}_e$ or yielding `BadDebtUSD == 0` score `0`. Valid traces are mapped to a canonical **Root-Cause Fingerprint** `SHA256(pool_id || ordered_touched_contracts || dex_venue_path || cascade_depth || violated_invariant)`. Within each fingerprint class, commits are ordered chronologically by `(commit_block, -E_red, commit_hash)` with **telescoping marginal frontier credit (`margin_eps = 0.03`)**.
- **Mechanism 1 — Blue-Team Scoring (Solvency-Gated Capital Efficiency)**:
  Each candidate $\theta$ is replayed across `K = 16` Drand-seeded market shocks **plus** the top-3 winning Red-Team traces from `mechid = 0`. Any trace producing `BadDebtUSD > 0` triggers a **hard `0` solvency gate**. Surviving configs are scored on:
  $$E_{\text{blue}}(\theta) = \text{SafeBorrowableTVL}(\theta) \cdot \text{HealthyUtilization}(\theta) - \lambda \cdot \text{LiquidationFriction}(\theta)$$
  Candidates within normalized L2 radius $\tau_{\text{cluster}} = 0.015$ of an earlier valid config must beat it by $\ge \epsilon_{\text{blue}} = 0.01$ to earn marginal credit.

### Explicit Threat Model & Verified Adversarial Proofs (`uv run pytest -v`: 11/11 PASS)
| Attack Vector | Tensile Defense | Verified Result |
| :--- | :--- | :--- |
| **`±1 bps` Red Sybil / `±0.01` Blue Sybil Farming** | Root-Cause State-Diff Canonicalization (`mechid 0`) + 6D L2-Ball Dominance (`mechid 1`) | **0.0% reward capture** |
| **Cross-Epoch Sandbagging / Static Replay** | Winning Blue-Team $\theta^*_e$ hardens $\theta_{e+1}$ automatically + fresh Drand shock envelopes | **6-epoch E2E verified** |
| **Weight Copying & Front-Running** | Mandatory **Commit-Reveal v4** (`CommitRevealWeightsEnabled = True` on `NetUID 680`) | **Live on `NetUID 680`** |
| **Selective Reveal / Validator Split-Brain / SSRF** | **Zero miner HTTP servers.** Compact `<=500B` / `<=120B` payloads live on-chain via Drand timelock | **Verified <=512B** |
| **Unsafe Yield Farming & Malformed Payloads** | Hard `$0` bad-debt solvency gate + Pydantic/Solidity bounds + isolated DoS handling | **0.0% reward capture** |
| **Tampered Validator Weights / State Root** | Public CLI deterministic replay (`stressevm verify`) against pinned Solc `0.8.24` bytecode | **Caught (exit 1)** |

---

## 5. Bittensor Integration & Commercial Sustainability Plan

- **SDK & Runtime Natives**: Built cleanly on consolidated **`bittensor==11.3.8`** (`intents -> plan() -> execute()`), **CRv4**, **Dual-Mechanism (`mechanism_count = 2` live on `NetUID 680`)**, and **Subtensor EVM (`Chain ID 945`)**.
- **External Revenue → Alpha Buy-and-Burn ("Subnet-Profitable")**:
  1. **Continuous Risk Retainers & Pre-Upgrade Audits**: Lending DAOs, Morpho/Euler vault curators, and Subtensor-EVM DeFi protocols purchase continuous audit subscriptions via **Gamma (`1 Gamma = $1 USD`)**, burning subnet Alpha on every job via `IGamma (0x0814)`.
  2. **Verified On-Chain Risk Oracle Feeds**: Automated protocol Risk Guardians read `StressEVMHub.getLatestSafeParams(poolId)` for dynamic parameter bounds.

---

## 6. Execution Roadmap & Live Progress

| Phase | Dates (UTC+7 / WIB) | Status & Concrete Milestones |
| :--- | :--- | :--- |
| **Sprint 0: Checkpoint #1 & Live Testnet `NetUID 680`** | Dec 6 – Dec 9, 2026 | ✅ **COMPLETE** — Registered & activated live Finney Testnet **`NetUID 680`** (`STARTED`, on-chain identity `"Tensile"` [`8605204-0006`], **`mechanism_count = 2`** 50/50 Red/Blue [`8603814-0006`]), deployed & bound `StressEVMHub.sol` on Chain `945` (`0x8ad196...7d7Bb`), executed live Audit Job #1 (`IDrand` round `34,594,780`), and published HTTPS dashboard at `https://tensile.faizzz.web.id`. |
| **Sprint 1: Rust REVM 43 Core, 10-Attack Proofs & UI** | Dec 6 – Dec 17, 2026 | ✅ **COMPLETE EARLY** — 3 compiled Solc `0.8.24` pools (`forge test`: 7/7), Rust REVM 43 runner (~0.51 ms, `cargo test`: 3/3), 10-attack adversarial proof suite (`pytest`: 11/11), 1-command `stressevm verify` CLI + live `/api/verify`, and Next.js 15 Liquid Glass Risk Arena Dashboard. |
| **Sprint 2: Live Multi-Miner Soak & Checkpoint #2** | Dec 10 – Dec 22, 2026 | 🔄 **IN PROGRESS (Epoch 1 Live!)** — Non-owner Red (`UID 1`) & Blue (`UID 2`) miners already registered on `NetUID 680` with live Drand channel commits (`8603943-0006`, `8603946-0007`), dual-mechanism CRv4 `SetWeights` (`8603950-0006`, `8603953-0006`), and verified 50/50 Yuma emissions (`[147600823616, 73800411808, 73800411808]`). Remaining for CP #2: multi-epoch soak (`>= 5` epochs), on-chain `StressEVMHub.publishEpochResult(...)`, and first-draft demo video. |
| **Soak Period (Holiday Buffer)** | Dec 23 – Jan 2, 2027 | Continuous live `NetUID 680` soak accumulating 20+ on-chain scored epochs and real co-evolution telemetry. |
| **Sprint 3 & 4: Mainnet Fork Snapshots, Demo Video & Final** | Jan 3 – Jan 12, 2027 | Expand mainnet fork snapshot coverage, record 3-minute live demo walkthrough, finalize Bitstarter GTM pitch deck, submit before Jan 12, 2027 22:59 WIB. |
