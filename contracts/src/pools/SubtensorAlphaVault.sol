// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {LendingPoolV3} from "./LendingPoolV3.sol";

/// @title SubtensorAlphaVault
/// @notice Bittensor-native dTAO Alpha thin-liquidity collateralized lending vault.
///         Models thin TAO/Alpha constant-product pool depth ($2.5M AMM vs $15M vault TVL)
///         so liquidation cascades trigger severe slippage spirals unless risk parameters are hardened.
contract SubtensorAlphaVault is LendingPoolV3 {
    constructor() {
        // Thin-liquidity dTAO pool: $15M vault TVL backed by only $2.5M TAO/Alpha AMM liquidity
        poolTvlUsdE6 = 15_000_000 * USD_E6;
        ammReserveCol = 2_500_000 * USD_E6;
        ammReserveDebt = 2_500_000 * USD_E6;
        spotPriceE6 = USD_E6;
        oraclePriceE6 = USD_E6;

        // Initial naive risk parameters (too aggressive for thin dTAO liquidity!)
        _configure(7800, 8400, 1000, 9000, 9000, 8000);
    }
}
