# Tensile (`NetUID 680`) — Live Finney Testnet & Subtensor EVM Evidence Log

All addresses, extrinsics, receipts, and transaction hashes below are **live and independently verifiable** on Bittensor Finney Testnet (`wss://test.finney.opentensor.ai:443`) and Subtensor EVM Testnet (`https://test.finney.opentensor.ai`, Chain ID `945`).

## 1. Live Bittensor Finney Testnet Subnet (`NetUID 680`)

| Field | Verified On-Chain Value |
| :--- | :--- |
| **Assigned `NetUID`** | **`680`** (`SubnetLifecycleState.STARTED` — active emissions & subtoken trading) |
| **Subnet Brand / On-Chain Identity** | **`Tensile`** · Web: [`https://tensile.faizzz.web.id`](https://tensile.faizzz.web.id) · Repo: `https://github.com/Faiz-abdurrachman/tensile` (`CommitRevealWeightsEnabled = True`, `tempo = 360`, `max_allowed_uids = 128`, `mechanism_count = 2`) |
| **Owner / Validator Coldkey (Testnet)** | `5FNnNTH3N5DjCsy6kTzMcusxVsmyHiDdBozUfAKnHRaSGn6P` (`stressevm_test`) |
| **Validator Hotkey (`UID 0`)** | `5CkF1VDZbL48AsL6LcyGpwwecytq6g6PFZ6XVVQXvuw8AG1H` (`owner_val`, `ValidatorPermit = True`) |
| **Separate Non-Owner Miner Coldkey** | `5CZrS4ua6ghR1hLQGR1wuZjSoWcH96S2Pe33MQQxqF1DdnuV` (`stressevm_miners` — zero `MinerBurned` overlap) |
| **Subnet Registration (`register_network`)** | Block `8,603,717` · Extrinsic `8603717-0006` · Tx `0x54c1f0f3f73d7fbc13aa748eb3a2d775599d1bef4f8bd3ef29ac6f0674edf6d1` |
| **Subnet Activation (`start_call`)** | Block `8,603,776` · Extrinsic `8603776-0005` · Block Hash `0x6c5fce34aa36d3847c53fe435bd88b1902eeffef9234bc54e888b2ddba6e050e` |
| **UID Capacity Cap (`max_allowed_uids = 128`)** | Block `8,603,810` · Extrinsic `8603810-0008` · Block Hash `0x8d632a1826133b4001ec265017ce52f5d0fdf13cebc1032a24674e4a3fb36385` |
| **Dual Mechanisms (`mechanism_count = 2`, 50/50)** | Block `8,603,814` · Extrinsic `8603814-0006` · Block Hash `0xaa96e96abde38215e1a687ad7adf645cbab3f654d90f955632b2fad7f0b90ae6` (`mechid=0` Red 50% / `mechid=1` Blue 50%) |
| **On-Chain Identity (`Tensile` + Web + GitHub)** | Block `8,605,204` · Extrinsic `8605204-0006` · Block Hash `0xfed2a0121b731412cb529fe443eb82f21f191da0932939871747cdfdb1ee6bdd` |

## 2. Live End-to-End Dual-Mechanism Scored Epoch on `NetUID 680` (Non-Owner Miners + Drand + CRv4)

| Step | Extrinsic ID | Block Hash | Verified Result |
| :--- | :--- | :--- | :--- |
| **Fund Non-Owner Miners (`2.2 tTAO`)** | `8603927-0005` | `0x61b2a8b234119fa83b6b5885f8067ad8e45b14c72579681fc18a2f45af017795` | Funded `5CZrS4...DnuV` |
| **Stake Validator `UID 0` (`1.0 tTAO`)** | `8603932-0006` | `0xa6f112ca1715a653734b7000947a818afca5272b1a4f833cf0d33682ef4184ae` | `ValidatorPermit[680][0] == True` |
| **Register Red Miner (`UID 1`, `red_m1`)** | `8603933-0007` | `0xaf483e6de3b57c0ceaec7cc3a1292a2060a7f1383717b716c390e362c92ebe06` | `5EgrknsbZL5AXwFDrG49MQf6uxgEuGhNs3huMAc9LcQeekFG` |
| **Register Blue Miner (`UID 2`, `blue_m1`)** | `8603937-0007` | `0x46b8e8e845c16f4f9bb1be9149bbeabd3e50ad3d9a4dd161ba8ba06813c83b69` | `5H8gnQd3oSsoQ1wJ6SjbU4pg9PWhCFadfCskTkM4h6e6tBmT` |
| **Red Drand Channel Commit (`mechid=0, ch=1`)** | `8603943-0006` | `0x5ca9e4227f3b2817955443fc4d0475ea01eb4334a6b87bd7ee6b7446f4ddd3d2` | `311B` DSL auto-revealed at Drand round `34,595,358` → **`$6.76M` bad debt** (`SubtensorAlphaVault`, `330µs` REVM) |
| **Blue Drand Channel Commit (`mechid=1, ch=1`)** | `8603946-0007` | `0x6e4b5b6a238e6002fccfa796c1300cd4673f514f078561690b123a2ed38717fd` | `79B` 6D params auto-revealed at Drand round `34,595,372` → **`$0.00` bad debt** (LTV `78% → 24%`) |
| **CRv4 Timelocked Weights (`mechid=0`, `UID 1: 1.0`)** | **`8603950-0006`** | `0x4c1a3ad6ae2f9ecf8d7e79b0eae0fc7a2435dfebce0bdb507aa437fdbf825b8c` | Auto-revealed: `Weights[680] = [(0, [(1, 65535)])]` |
| **CRv4 Timelocked Weights (`mechid=1`, `UID 2: 1.0`)** | **`8603953-0006`** | `0xb810c99c65baf04e7aa0a8c90b527f046d4fd10627b69fd886d283898615f42c` | Auto-revealed on `mechid=1` |
| **Live 50/50 Dual-Mech Emissions Verified** | Block `8,605,007` | On-chain `Emission[680]` | `UID 0`: `147.6B` (`Dividends: 65534`), **`UID 1` Red: `73.8B` (50.0%)**, **`UID 2` Blue: `73.8B` (50.0%)** |

### Independent Replay Verification of Live `NetUID 680` Epoch 1
```bash
uv run --directory subnet stressevm verify receipts/testnet_netuid_680_epoch_1.json
# -> {"verdict": "PASS", "pool_name": "SubtensorAlphaVault", "snapshot_state_root_match": true, "max_weight_diff": 0.0, "red_weights": {"1": 1.0}, "blue_weights": {"2": 1.0}}
```

## 3. Live Subtensor EVM Deployment & Transactions (`Chain ID 945`)

| Field | Verified On-Chain Value |
| :--- | :--- |
| **Contract** | Tensile Hub (`StressEVMHub.sol`, `Solc 0.8.24`, Cancun) |
| **Contract Address** | `0x8ad196C6b58864abBfdDB972602CfDe78C07d7Bb` |
| **Deploy Tx Hash** | `0x3e04f108f2bde42fa4b03f951bfa4d1235bc2ddf803fb1de2e021a3cdafc2db6` (Block `8,603,209`, `status = 1`, `gasUsed = 1,527,694`) |
| **Bind `NetUID 680` (`setSubnetConfig`)** | `0x12085fc7bb3f2a70ed7b1d047e918902223716f2401c79f89ce1effbb44748e3` (Block `8,603,781`, `status = 1`, `gasUsed = 47,873`, `netuid() == 680`) |
| **Live Audit Job #1 (`submitAuditJob`)** | `0x4e028d7895c2ef142b5bb2b0698e2a1af1af70b8457595605f33779111802a1e` (Block `8,603,785`, `status = 1`, `gasUsed = 169,599`, `0.01 tTAO` escrow on Pool 0 `LendingPoolV3`, **live `IDrand (0x0810)` pulse round `34,594,780`**) |
| **Deployer EVM Address** | `0xcD5B2E6DF0B3C9466fCC1CaEABaC1c04DEfe3257` (funded via extrinsic `8603183-0006`) |
| **Bound Validator Service Hotkey** | `0x1e27701a1dc815cd45129ac254c85c4b22123c268f4ae4d71c3e6e55ef764d43` |
| **Minimum Fees** | `minTaoFeeWei = 0.01 tTAO (1e16 wei)` · `minGammaFee = 0.1 Gamma (1e8)` |

### Independent Subtensor EVM Verification Commands
```bash
RPC=https://test.finney.opentensor.ai
HUB=0x8ad196C6b58864abBfdDB972602CfDe78C07d7Bb
cast call $HUB "owner()(address)" --rpc-url $RPC
cast call $HUB "netuid()(uint16)" --rpc-url $RPC        # -> 680
cast call $HUB "nextJobId()(uint256)" --rpc-url $RPC    # -> 2 (AuditJob #1 live on-chain)
cast call $HUB "serviceHotkey()(bytes32)" --rpc-url $RPC
```

## 4. Six-Epoch Local Multi-Pool Simulation Receipts

Six multi-epoch co-evolution receipts across all 3 compiled Solidity pools (`LendingPoolV3`, `SubtensorAlphaVault`, `MorphoBlueIsoPool`) with active Red & Blue Sybil clones (`0.0%` capture) are committed in `subnet/receipts/epoch_{1..6}.json`:

```bash
uv run --directory subnet stressevm verify receipts/epoch_1.json
```
