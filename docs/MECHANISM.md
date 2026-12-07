# Tensile Incentive Mechanism Specification

## 1. Core Commodity & Asymmetric Verification

**Tensile** (*Bittensor `NetUID 680`*) produces a continuous, machine-verifiable digital commodity: **Adversarial DeFi Solvency Proofs & Pareto-Optimal Risk Parameters** executed directly against real compiled Solidity EVM bytecode (`LendingPoolV3`, `SubtensorAlphaVault`, `MorphoBlueIsoPool`, and custom protocol snapshots).

| Property | Miners (Search / Optimization) | Validators (Verification) |
| :--- | :--- | :--- |
| **Red-Team (`mechid = 0`)** | Searches high-dimensional DeFi attack graphs (`FL`, `SW`, `DP`, `BR`, `OR`, `LQ`, `RP`) minimizing exogenous shock `sb` to maximize protocol insolvency. | Replays a compact `<= 500B` JSON DSL inside embedded **Rust REVM (`revm 43`, Cancun)** in **~0.5–0.7 ms** per execution. |
| **Blue-Team (`mechid = 1`)** | Solves a constrained multi-objective optimization over 6 risk levers `(ltv, lt, lb, bc, sc, kk)` to guarantee `$0` bad debt across Drand shocks + live Red-Team zero-days while maximizing capital efficiency. | Replays each candidate `<= 120B` parameter vector against the epoch's deterministic attack suite on the exact same Rust REVM bytecode. |

Because verification runs in sub-millisecond deterministic EVM opcodes with **zero miner HTTP servers**, SSRF, split-brain validator scoring, and nondeterministic LLM grading are eliminated structurally.

---

## 2. Epoch Lifecycle (100% On-Chain Drand-Timelocked)

1. **Deterministic Economic Budget Envelope**:
   At the start of epoch $e$, every honest node derives the exact target pool and economic ceilings from the Drand Quicknet randomness pulse $r_e$:
   $$
   d_e = \text{SHA256}(\texttt{"stressevm:v1:"} \,\|\, e \,\|\, r_e)
   $$
   - `pool_id` $= d_e[0] \bmod 3 \in \{0, 1, 2\}$
   - `max_flashloan_bps` $\in [1500, 5000]$ (15%–50% of pool TVL)
   - `max_shock_bps` $\in [1000, 3500]$ (10%–35% spot-price crash)
   - `max_oracle_lag_s` $\in [60, 600]$ (1–10 minutes oracle heartbeat lag)

2. **Drand-Timelocked On-Chain Channel Commitments (Bittensor SDK v11)**:
   - Red miners publish compact `ActionPlan` (`<= 500B`) via `bt.SetChannelCommitment(netuid, mechid=0, channel=1, data, reveal_round)`.
   - Blue miners publish compact `RiskParams` (`<= 120B`) via `bt.SetChannelCommitment(netuid, mechid=1, channel=1, data, reveal_round)`.
   - Payloads stay encrypted until `reveal_round`, preventing mempool snooping and copy-paste frontrunning.

3. **Deterministic Rust REVM Replay & Cross-Mechanism Co-Evolution**:
   - Validators replay Red plans against the pool's incumbent risk configuration $\theta^{(e-1)}$.
   - The top valid Red exploits automatically join the Drand synthetic shock probes to form the Blue-Team adversarial stress suite $\mathcal{A}_e$.
   - Every Blue candidate $\theta_j$ is evaluated across all $a \in \mathcal{A}_e$.
   - The winning Blue configuration $\theta^{*(e)}$ becomes the pool's hardened incumbent for its next epoch—making static exploits and cross-epoch sandbagging obsolete.

4. **Commit-Reveal v4 Weight Setting & Subtensor EVM Risk Oracle**:
   - Validators emit normalized weights on `mechid=0` (Red, 50% share) and `mechid=1` (Blue, 50% share) via `bt.SetWeights` (auto-selecting CRv4 Drand timelock on Bittensor v11).
   - Authorized live validators (verified on-chain via `IMetagraph` `0x0802`) publish the winning safe parameters and root-cause fingerprint to `StressEVMHub.sol` anchored to `IDrand` (`0x0810`).

---

## 3. Formal Scoring Equations & Anti-Gaming Defenses

### 3.1 Red-Team (`mechid = 0`) — Severity-Efficiency + Telescoping Root-Cause Deduplication

For each valid Red submission $i$ producing bad debt $B_i > 0$ on a pool with TVL $T$ using exogenous shock $s_i \in [500, s_{\max}]$:

$$
E_{\text{red}}(i) = \frac{\ln\!\left(1 + \frac{B_i}{T}\right)}{\left(\frac{s_i}{10000}\right)^{1.5} + 0.01}
$$

Lower exogenous shock required to break the pool yields exponentially stronger reward, preventing brute-force max-shock spam.

**Anti-Sybil Root-Cause Canonicalization**:
Rust REVM computes a deterministic fingerprint from the executed EVM trace:
$$
\text{fp}_i = \text{SHA256}(\texttt{pool\_id} \,\|\, \texttt{unique\_sorted\_ops} \,\|\, \texttt{cascade\_depth} \,\|\, \texttt{violated\_invariant})
$$
Within each root-cause equivalence class $\text{fp}$:
1. Submissions are ordered chronologically by `(commit_block, -E_red, commit_hash)`.
2. The first valid submission establishes frontier $F = E_{\text{red}}(1)$ and earns credit $F$.
3. Any subsequent submission $k$ in the same class earns **strictly `0.0`** unless $E_{\text{red}}(k) \ge (1 + \varepsilon_{\text{red}}) F$ (with $\varepsilon_{\text{red}} = 0.03$), in which case it earns only the strictly positive marginal improvement $\Delta_k = E_{\text{red}}(k) - F$ and updates $F \leftarrow E_{\text{red}}(k)$.

**Theorem (Red Sybil Resistance)**: Cloning an honest attack with $\pm 1\text{ bps}$ parameter tweaks preserves the exact `root_cause_fingerprint` and changes $E_{\text{red}}$ by $< 3\%$, guaranteeing **strictly `0.0%` marginal reward** across $N$ Sybil hotkeys.

### 3.2 Blue-Team (`mechid = 1`) — Hard `$0` Solvency Gate + L2-Clustered Pareto Frontier

For each Blue submission $j$:

1. **Hard Solvency Gate**:
   $$
   \max_{a \in \mathcal{A}_e} \text{BadDebt}(\theta_j, a) > 0 \implies E_{\text{blue}}(j) = 0
   $$
   Even `$1` of bad debt under any Drand shock or Red-Team zero-day zeroes the miner immediately.

2. **Utility Objective (for `$0`-bad-debt survivors)**:
   $$
   E_{\text{blue}}(j) = \max\!\left(0,\; \frac{\text{CapitalEfficiencyBps}_j}{10000} - \lambda \cdot \frac{\text{LiquidationFrictionBps}_j}{10000}\right), \quad \lambda = 0.25
   $$
   where $\text{CapitalEfficiencyBps} = \lfloor \text{ltv} \cdot \text{bc} \cdot \text{sc} / 10^8 \rfloor$.

3. **Anti-Sybil L2 Parameter-Space Clustering**:
   Each valid parameter vector is mapped to normalized coordinates $\hat{v}_j \in [0, 1]^6$. Ordered by `(commit_block, -E_blue, commit_hash)`:
   - If a later submission falls within Euclidean ball $\|\hat{v}_k - \hat{v}_c\|_2 < r_{\text{cluster}}$ ($r_{\text{cluster}} = 0.015$) of any earlier accepted vector $c$, it earns **strictly `0.0`** unless $E_{\text{blue}}(k) \ge \max_c E_{\text{blue}}(c) + \varepsilon_{\text{blue}}$ ($\varepsilon_{\text{blue}} = 0.01$), earning only marginal gain $E_{\text{blue}}(k) - \max_c E_{\text{blue}}(c)$.

---

## 4. Organic Demand & Alpha-Burn Commercial Loop (`StressEVMHub.sol`)

External DeFi DAOs, lending curators (Morpho/Euler/Aave vaults), and Subtensor dTAO vaults submit continuous risk-audit jobs directly on Subtensor EVM (`Chain ID 945` Testnet / `964` Mainnet) via `submitAuditJob(poolId, snapshotStateRoot, maxShockBps, gammaAmount, useGamma)`:
- **Primary Rail (`useGamma = true`)**: Native `IGamma(0x0814).spendGamma(serviceHotkey, netuid, gammaAmount)` burns subnet Alpha proportional to USD audit spend—creating direct organic deflationary demand for **Tensile Alpha** independent of TAO emissions.
- **Testnet Fallback (`useGamma = false`)**: Direct TestTAO escrow (`msg.value >= minTaoFeeWei`) when Gamma liquidity is bootstrapping.
- **On-Chain Consumption**: Authorized validators publish verified epochs via `publishEpochVerdict(...)` (enforcing live `IMetagraph` `0x0802` permit + `IDrand` `0x0810` round stamping), and DeFi risk guardians read `StressEVMHub.getLatestSafeParams(poolId)` as a verifiable Risk Oracle.
