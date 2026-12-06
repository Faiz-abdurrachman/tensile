// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {StressEVMHub} from "../src/StressEVMHub.sol";

interface Vm {
    function envUint(string calldata name) external view returns (uint256);
    function envBytes32(string calldata name) external view returns (bytes32);
    function startBroadcast(uint256 privateKey) external;
    function stopBroadcast() external;
}

/// @title DeployHub
/// @notice Foundry broadcast script to deploy StressEVMHub onto Subtensor EVM Testnet (Chain ID 945)
///         or Mainnet (Chain ID 964) with zero external dependency bloat.
///
/// Usage:
///   STRESSEVM_NETUID=<netuid> \
///   STRESSEVM_HOTKEY_BYTES32=0x<32_byte_ss58_pubkey> \
///   PRIVATE_KEY=0x<evm_deployer_key> \
///   forge script script/DeployHub.s.sol:DeployHub \
///     --rpc-url https://test.finney.opentensor.ai --broadcast --legacy
contract DeployHub {
    Vm internal constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    function run() external returns (StressEVMHub hub) {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        uint16 netuid = uint16(vm.envUint("STRESSEVM_NETUID"));
        bytes32 serviceHotkey = vm.envBytes32("STRESSEVM_HOTKEY_BYTES32");

        // 0.01 TestTAO escrow fallback (1e16 wei) | 0.1 Gamma minimum ($0.10 USD = 1e8 gamma units)
        uint256 minTaoFeeWei = 1e16;
        uint64 minGammaFee = 100_000_000;

        vm.startBroadcast(deployerKey);
        hub = new StressEVMHub(netuid, serviceHotkey, minTaoFeeWei, minGammaFee);
        vm.stopBroadcast();
    }
}
