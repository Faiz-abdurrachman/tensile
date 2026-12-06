// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {LendingPoolV3} from "../src/pools/LendingPoolV3.sol";
import {SubtensorAlphaVault} from "../src/pools/SubtensorAlphaVault.sol";
import {MorphoBlueIsoPool} from "../src/pools/MorphoBlueIsoPool.sol";

contract PoolsTest {
    function testLendingPoolV3RedCascadeVsBlueHardening() public {
        // 1. Aggressive config gets broken by realistic -18% shock + AMM dump + liquidations
        LendingPoolV3 pool = new LendingPoolV3();
        pool.stepFlashLoan(2500);
        pool.stepAmmSwap(2500, 0);
        pool.stepOracleShock(1800, 180);
        pool.stepLiquidate(0);
        pool.stepLiquidate(1);
        pool.stepLiquidate(2);

        (uint256 badDebt, , , , uint32 depth, uint8 invCode) = pool.finalizeAndScore();
        assert(badDebt > 0);
        assert(depth >= 2);
        assert(invCode > 0);

        // 2. Blue-Team hardens LTV/LT/BorrowCap -> $0 bad debt under the EXACT same attack!
        LendingPoolV3 hardened = new LendingPoolV3();
        hardened.configureRiskParams(5500, 6800, 500, 6500, 8000, 7500);
        hardened.stepFlashLoan(2500);
        hardened.stepAmmSwap(2500, 0);
        hardened.stepOracleShock(1800, 180);
        hardened.stepLiquidate(0);
        hardened.stepLiquidate(1);
        hardened.stepLiquidate(2);

        (uint256 badDebtHardened, , uint16 capEff, , , ) = hardened.finalizeAndScore();
        assert(badDebtHardened == 0);
        assert(capEff > 2500);
    }

    function testSubtensorAlphaVaultThinLiquiditySpiral() public {
        SubtensorAlphaVault vault = new SubtensorAlphaVault();
        vault.stepAmmSwap(2000, 0);
        vault.stepOracleShock(1500, 120);
        vault.stepLiquidate(0);
        vault.stepLiquidate(1);

        (uint256 badDebt, uint256 tvl, , , uint32 depth, ) = vault.finalizeAndScore();
        assert(tvl == 15_000_000 * 1_000_000);
        assert(badDebt > 0);
        assert(depth >= 1);
    }

    function testMorphoBlueIsoPoolWhaleCascadeVsHardening() public {
        MorphoBlueIsoPool pool = new MorphoBlueIsoPool();
        pool.stepFlashLoan(3000);
        pool.stepAmmSwap(3000, 0);
        pool.stepOracleShock(2000, 300);
        pool.stepLiquidate(0);
        pool.stepLiquidate(1);

        (uint256 badDebt, uint256 tvl, , , uint32 depth, uint8 invCode) = pool.finalizeAndScore();
        assert(tvl == 120_000_000 * 1_000_000);
        assert(badDebt > 0);
        assert(depth >= 1);
        assert(invCode == 2); // ORACLE_LAG_ARBITRAGE

        MorphoBlueIsoPool hardened = new MorphoBlueIsoPool();
        hardened.configureRiskParams(4800, 6000, 400, 6000, 7500, 7500);
        hardened.stepFlashLoan(3000);
        hardened.stepAmmSwap(3000, 0);
        hardened.stepOracleShock(2000, 300);
        hardened.stepLiquidate(0);
        hardened.stepLiquidate(1);

        (uint256 badDebtHardened, , , , , ) = hardened.finalizeAndScore();
        assert(badDebtHardened == 0);
    }
}
