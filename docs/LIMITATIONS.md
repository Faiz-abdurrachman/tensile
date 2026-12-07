# Tensile Known Limitations, Assumptions & Production Roadmap

We explicitly document every current boundary and engineering trade-off so judges, auditors, and DeFi integrators can evaluate **Tensile** (`NetUID 680`) with full transparency.

## 1. Arena Contracts vs. Full Mainnet Fork RPC State

- **Current MVP Scope**: Tensile executes **real compiled Solidity bytecode (Solc 0.8.24, Cancun EVM)** inside **Rust REVM (`revm 43`)** for three canonical DeFi lending/AMM arenas (`LendingPoolV3`, `SubtensorAlphaVault`, `MorphoBlueIsoPool`), pinned by cryptographic SHA-256 `snapshot_state_root` hashes in `engine/snapshots/pools.json`.
- **Limitation**: These contracts model single-pool 8-bucket borrower ladders and constant-product AMM exit liquidity rather than multi-hop Uniswap V3 tick liquidity, Curve StableSwap invariants, or live Ethereum mainnet archive state.
- **Production Path**: Because `revm-runner` already takes standard EVM creation/runtime bytecode and runs on `revm 43`'s `InMemoryDB`, migrating to pinned Ethereum/Arbitrum/Base mainnet block snapshots requires swapping `InMemoryDB` seeding with a deterministic Merkle-verified state snapshot loader (zero change to the Bittensor v11 commitment schema or scoring math).

## 2. Single-Transaction DSL Expressiveness (`<= 500B` On-Chain Cap)

- **Current Design**: Bittensor v11 on-chain channel commitments cap payloads at `512 bytes`, so Red-Team plans are restricted to `<= 8` atomic steps across 7 DeFi primitives (`FL`, `SW`, `DP`, `BR`, `OR`, `LQ`, `RP`).
- **Limitation**: Complex multi-block governance manipulation, custom malicious ERC-20 callback contracts, or arbitrary raw Solidity exploit payloads exceeding 500 bytes cannot fit directly inside a single on-chain channel commitment.
- **Production Path**: Keep the zero-HTTP, 100% on-chain commitment default for deterministic parameter/cascade stress testing, and optionally allow content-addressed CID pointers (`<= 64B` on-chain hash) for arbitrary compiled Foundry exploit PoCs in an Enterprise Audit tier.

## 3. Multi-Mechanism Capacity Cap (`max_allowed_uids * mechanism_count <= 256`)

- **Current Live State**: Tensile's live Finney Testnet subnet **`NetUID 680`** runs native Bittensor v11 dual mechanisms (`mechanism_count = 2`, 50% Red-Team `mechid=0` / 50% Blue-Team `mechid=1`, Extrinsic `8603814-0006`) with `max_allowed_uids = 128` (`8603810-0008`).
- **Limitation**: Under Yuma consensus, runtime enforces `max_allowed_uids * mechanism_count <= 256`, capping each mechanism at 128 UIDs until migrated to Null consensus or higher capacity governance.
- **Mitigation**: `live_testnet.py` cleanly supports native dual-mechanism weight submission (`mechid=0` and `mechid=1`) while keeping `stressevm` deterministic across both mechanisms.

## 4. `MinerBurned` Emission Protection

- On Bittensor Subtensor runtime (`run_coinbase.rs`), directing miner weight to UID `0` or any hotkey owned by the subnet owner's coldkey triggers `MinerBurned`.
- **Mitigation**: Tensile's live validator (`live_testnet.py`) explicitly excludes UID `0` from scoring, and deployment tooling isolates test miners under a separate coldkey (`stressevm_miners`) distinct from the subnet owner/validator coldkey (`stressevm_test`).

## 5. `GammaPrecompile` Liquidity Bootstrapping

- `StressEVMHub.sol` integrates verbatim `IGamma` (`0x0814`), `IMetagraph` (`0x0802`), and `IDrand` (`0x0810`) interfaces from `RaoFoundation/subtensor`.
- On freshly created subnets with thin initial Alpha liquidity, `spendGamma` may encounter higher slippage or minimum burn constraints (`0.1 Gamma = 1e8`). `StressEVMHub.sol` therefore supports both `submitAuditJob(..., useGamma = true)` (production Alpha-burn rail) and `submitAuditJob(..., useGamma = false)` (Testnet TAO escrow fallback).

## 6. Subprocess Batch Bridge Overhead

- Currently, Python invokes the compiled Rust release binary `engine/target/release/revm-runner` in batch JSON stdin/stdout mode (~0.5–0.7 ms per EVM execution, ~1.2 s for all 11 adversarial & 6-epoch E2E tests).
- For mainnet scale (256 miners x 100+ attacks/epoch), the prepared `engine/crates/py-bindings` crate can expose `evaluate_batch_revm` directly in-process via PyO3 + Rayon parallel threads, eliminating JSON serialization overhead and scaling linearly across CPU cores.
