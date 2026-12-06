# Tensile (`NetUID 680`) — Live Finney Testnet & Subtensor EVM Evidence Log

All addresses, extrinsics, and transaction hashes below are **live and independently verifiable** on Bittensor Finney Testnet (`wss://test.finney.opentensor.ai:443`) and Subtensor EVM Testnet (`https://test.finney.opentensor.ai`, Chain ID `945`).

## 1. Live Bittensor Finney Testnet Subnet (`NetUID 680`)

| Field | Verified On-Chain Value |
| :--- | :--- |
| **Assigned `NetUID`** | **`680`** (`SubnetLifecycleState.STARTED` — active emissions & subtoken trading) |
| **Subnet Brand / On-Chain Identity** | **`Tensile`** (`https://github.com/Faiz-abdurrachman/tensile`, `CommitRevealWeightsEnabled = True`, `tempo = 360`, `max_allowed_uids = 128`, `mechanism_count = 2`) |
| **Owner Coldkey (Testnet Only)** | `5FNnNTH3N5DjCsy6kTzMcusxVsmyHiDdBozUfAKnHRaSGn6P` |
| **Owner / Validator Hotkey (UID 0)** | `5CkF1VDZbL48AsL6LcyGpwwecytq6g6PFZ6XVVQXvuw8AG1H` |
| **Subnet Registration (`register_network`)** | Block `8,603,717` · Extrinsic `8603717-0006` · Tx `0x54c1f0f3f73d7fbc13aa748eb3a2d775599d1bef4f8bd3ef29ac6f0674edf6d1` |
| **On-Chain Identity (`Tensile` + GitHub URL)** | Block `8,603,884` · Extrinsic `8603884-0006` · Block Hash `0x7043afc791a6a8674b7a9e65756164b2484d8e0151accf1fdc54a9593db24b20` |
| **Subnet Activation (`start_call`)** | Block `8,603,776` · Extrinsic `8603776-0005` · Block Hash `0x6c5fce34aa36d3847c53fe435bd88b1902eeffef9234bc54e888b2ddba6e050e` |
| **UID Capacity Cap (`max_allowed_uids = 128`)** | Block `8,603,810` · Extrinsic `8603810-0008` · Block Hash `0x8d632a1826133b4001ec265017ce52f5d0fdf13cebc1032a24674e4a3fb36385` |
| **Dual Mechanisms (`mechanism_count = 2`, 50/50)** | Block `8,603,814` · Extrinsic `8603814-0006` · Block Hash `0xaa96e96abde38215e1a687ad7adf645cbab3f654d90f955632b2fad7f0b90ae6` (`mechid=0` Red-Team 50% / `mechid=1` Blue-Team 50%) |

## 2. Live Subtensor EVM Deployment & Transactions (`Chain ID 945`)

| Field | Verified On-Chain Value |
| :--- | :--- |
| **Contract** | `StressEVMHub.sol` (`Solc 0.8.24`, Cancun) |
| **Contract Address** | `0x8ad196C6b58864abBfdDB972602CfDe78C07d7Bb` |
| **Deploy Tx Hash** | `0x3e04f108f2bde42fa4b03f951bfa4d1235bc2ddf803fb1de2e021a3cdafc2db6` (Block `8,603,209`, `status = 1`, `gasUsed = 1,527,694`) |
| **Bind `NetUID 680` (`setSubnetConfig`)** | `0x12085fc7bb3f2a70ed7b1d047e918902223716f2401c79f89ce1effbb44748e3` (Block `8,603,781`, `status = 1`, `gasUsed = 47,873`, `netuid() == 680`) |
| **Live Audit Job #1 (`submitAuditJob`)** | `0x4e028d7895c2ef142b5bb2b0698e2a1af1af70b8457595605f33779111802a1e` (Block `8,603,785`, `status = 1`, `gasUsed = 169,599`, `0.01 tTAO` escrow on Pool 0 `LendingPoolV3`, **live `IDrand (0x0810)` pulse round `34,594,780`**) |
| **Deployer EVM Address** | `0xcD5B2E6DF0B3C9466fCC1CaEABaC1c04DEfe3257` (funded via extrinsic `8603183-0006`) |
| **Bound Validator Service Hotkey** | `0x1e27701a1dc815cd45129ac254c85c4b22123c268f4ae4d71c3e6e55ef764d43` |
| **Minimum Fees** | `minTaoFeeWei = 0.01 tTAO (1e16 wei)` · `minGammaFee = 0.1 Gamma (1e8)` |

### Independent Verification Commands
```bash
RPC=https://test.finney.opentensor.ai
HUB=0x8ad196C6b58864abBfdDB972602CfDe78C07d7Bb
cast call $HUB "owner()(address)" --rpc-url $RPC
cast call $HUB "netuid()(uint16)" --rpc-url $RPC        # -> 680
cast call $HUB "nextJobId()(uint256)" --rpc-url $RPC    # -> 2 (Job #1 live on-chain)
cast call $HUB "serviceHotkey()(bytes32)" --rpc-url $RPC
```

## 3. Deterministic Rust REVM Verification Receipts

Six multi-epoch co-evolution receipts across all 3 compiled Solidity pools (`LendingPoolV3`, `SubtensorAlphaVault`, `MorphoBlueIsoPool`) are committed in `subnet/receipts/epoch_{1..6}.json` and independently audited via:

```bash
uv run --directory subnet stressevm verify receipts/epoch_1.json
```
