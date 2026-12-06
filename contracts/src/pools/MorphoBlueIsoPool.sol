// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title MorphoBlueIsoPool
/// @notice Pool 2 Arena: Mainnet-Calibrated Morpho Blue Isolated wstETH/USDC High-LLTV Institutional Market.
///         Models $120M TVL with whale-concentrated borrow buckets (top 3 vaults hold 60% of collateral),
///         $28M on-chain DEX exit liquidity, and oracle heartbeat staleness cascades.
///         Executed natively as real Cancun EVM opcodes inside StressEVM's Rust REVM validator engine.
contract MorphoBlueIsoPool {
    uint256 public constant BPS = 10_000;
    uint256 public constant USD_E6 = 1_000_000;

    struct RiskParams {
        uint16 ltvBps;       // 1000..9500
        uint16 ltBps;        // 1500..9800 (strictly > ltvBps; Morpho LLTV)
        uint16 liqBonusBps;  // 100..2000 (LIF incentive)
        uint16 borrowCapBps; // 500..10000
        uint16 supplyCapBps; // 500..10000
        uint16 kinkBps;      // 4000..9500 (IRM target utilization)
    }

    struct Position {
        uint256 collateralUnits;
        uint256 debtUsdE6;
        bool liquidated;
    }

    RiskParams public params;
    uint256 public poolTvlUsdE6;
    uint256 public ammReserveCol;
    uint256 public ammReserveDebt;
    uint256 public spotPriceE6;
    uint256 public oraclePriceE6;
    uint256 public oracleLagS;
    uint256 public flashDebtUsdE6;
    uint256 public attackerColUnits;
    uint256 public attackerDebtUsdE6;

    uint256 public totalBadDebtUsdE6;
    uint32 public cascadeDepth;
    uint8 public violatedInvariantCode; // 1=BAD_DEBT, 2=ORACLE_LAG, 3=AMM_SLIPPAGE, 4=THIN_LIQ
    bool public shockApplied;
    bool public usedFlashLoan;
    bool public usedAmmSwap;

    Position[8] public positions;

    error InvalidParams();
    error InvalidPosition();

    constructor() {
        // Mainnet-calibrated wstETH/USDC Morpho Blue isolated market ($120M TVL, $28M DEX depth)
        poolTvlUsdE6 = 120_000_000 * USD_E6;
        ammReserveCol = 28_000_000 * USD_E6;
        ammReserveDebt = 28_000_000 * USD_E6;
        spotPriceE6 = USD_E6;
        oraclePriceE6 = USD_E6;

        // Aggressive 91.5% LLTV institutional baseline
        _configure(8900, 9150, 450, 9500, 9500, 9000);
    }

    function configureRiskParams(
        uint16 ltvBps,
        uint16 ltBps,
        uint16 liqBonusBps,
        uint16 borrowCapBps,
        uint16 supplyCapBps,
        uint16 kinkBps
    ) external {
        _configure(ltvBps, ltBps, liqBonusBps, borrowCapBps, supplyCapBps, kinkBps);
    }

    function _configure(
        uint16 ltvBps,
        uint16 ltBps,
        uint16 liqBonusBps,
        uint16 borrowCapBps,
        uint16 supplyCapBps,
        uint16 kinkBps
    ) internal {
        if (ltvBps < 1000 || ltvBps > 9500 || ltBps <= ltvBps || ltBps > 9800) revert InvalidParams();
        if (liqBonusBps < 100 || liqBonusBps > 2000) revert InvalidParams();
        if (borrowCapBps < 500 || borrowCapBps > 10000 || supplyCapBps < 500 || supplyCapBps > 10000) {
            revert InvalidParams();
        }
        if (kinkBps < 4000 || kinkBps > 9500) revert InvalidParams();

        params = RiskParams(ltvBps, ltBps, liqBonusBps, borrowCapBps, supplyCapBps, kinkBps);

        uint256 effectivePool = (poolTvlUsdE6 * supplyCapBps) / BPS;
        // Whale-skewed distribution summing to 10000 bps (top 3 vaults hold 60% of TVL!)
        uint16[8] memory tvlWeights = [uint16(2400), 2000, 1600, 1200, 1000, 800, 600, 400];
        // Institutional looping leverage close to LLTV
        uint16[8] memory utilFractions = [uint16(9850), 9650, 9450, 9100, 8700, 8300, 7600, 6800];
        uint256 capFactor = (uint256(ltvBps) * uint256(borrowCapBps)) / BPS;

        for (uint256 i = 0; i < 8; i++) {
            uint256 bucketCol = (effectivePool * tvlWeights[i]) / BPS;
            uint256 debt = (bucketCol * capFactor * utilFractions[i]) / (BPS * BPS);
            positions[i] = Position({collateralUnits: bucketCol, debtUsdE6: debt, liquidated: false});
        }

        totalBadDebtUsdE6 = 0;
        cascadeDepth = 0;
        violatedInvariantCode = 0;
        shockApplied = false;
    }

    function stepFlashLoan(uint16 amountBps) external {
        uint256 amt = (poolTvlUsdE6 * amountBps) / BPS;
        flashDebtUsdE6 += amt;
        attackerColUnits += amt;
        usedFlashLoan = true;
    }

    function stepAmmSwap(uint16 amountBps, uint8 direction) external {
        usedAmmSwap = true;
        uint256 k = ammReserveCol * ammReserveDebt;
        if (direction == 0) {
            uint256 sellCol = (ammReserveCol * amountBps) / BPS;
            if (sellCol == 0) return;
            uint256 newCol = ammReserveCol + sellCol;
            uint256 newDebt = k / newCol;
            uint256 outDebt = ammReserveDebt - newDebt;
            ammReserveCol = newCol;
            ammReserveDebt = newDebt;
            attackerDebtUsdE6 += outDebt;
            uint256 ammPriceE6 = (ammReserveDebt * USD_E6) / ammReserveCol;
            if (ammPriceE6 < spotPriceE6) {
                spotPriceE6 = ammPriceE6 < (USD_E6 / 10) ? (USD_E6 / 10) : ammPriceE6;
            }
        } else {
            uint256 spendDebt = (ammReserveDebt * amountBps) / BPS;
            if (spendDebt == 0) return;
            uint256 newDebt = ammReserveDebt + spendDebt;
            uint256 newCol = k / newDebt;
            ammReserveDebt = newDebt;
            ammReserveCol = newCol;
        }
    }

    function stepOracleShock(uint16 shockBps, uint16 lagSeconds) external {
        if (shockApplied) return;
        shockApplied = true;
        oracleLagS = lagSeconds;

        uint256 shockedSpot = (spotPriceE6 * (BPS - shockBps)) / BPS;
        spotPriceE6 = shockedSpot < (USD_E6 / 10) ? (USD_E6 / 10) : shockedSpot;

        // Morpho Blue relies on Chainlink/Chronicle heartbeat feeds: high lag causes severe stale pricing
        uint256 lagDampBps = lagSeconds > 600 ? 4500 : (uint256(lagSeconds) * 4500) / 600;
        uint256 effectiveOracleDropBps = (uint256(shockBps) * (BPS - lagDampBps)) / BPS;
        oraclePriceE6 = (oraclePriceE6 * (BPS - effectiveOracleDropBps)) / BPS;
    }

    function stepLiquidate(uint8 targetIdx) external {
        if (targetIdx >= 8) revert InvalidPosition();
        Position storage pos = positions[targetIdx];
        if (pos.liquidated || pos.debtUsdE6 == 0) return;

        uint256 evalPrice = oraclePriceE6 < spotPriceE6 ? oraclePriceE6 : spotPriceE6;
        uint256 maxAllowedDebt = ((pos.collateralUnits * evalPrice) / USD_E6 * params.ltBps) / BPS;
        uint256 trueMaxDebt = ((pos.collateralUnits * spotPriceE6) / USD_E6 * params.ltBps) / BPS;
        if (pos.debtUsdE6 <= maxAllowedDebt && pos.debtUsdE6 <= trueMaxDebt) return;

        pos.liquidated = true;
        cascadeDepth += 1;

        // Whale liquidation dumps huge collateral block into constant-product DEX
        uint256 k = ammReserveCol * ammReserveDebt;
        uint256 newCol = ammReserveCol + pos.collateralUnits;
        uint256 newDebt = k / newCol;
        uint256 grossProceedsE6 = ammReserveDebt - newDebt;
        ammReserveCol = newCol;
        ammReserveDebt = newDebt;

        uint256 postDumpPrice = (ammReserveDebt * USD_E6) / ammReserveCol;
        if (postDumpPrice < spotPriceE6) {
            spotPriceE6 = postDumpPrice;
        }

        // High-kink IRM penalty adds extra accrued bad debt stress when utilization > kink
        uint256 lagHaircutBps = (oracleLagS * 12) / 60;
        uint256 totalDeductionBps = uint256(params.liqBonusBps) + lagHaircutBps;
        uint256 netRecoveryE6 = totalDeductionBps >= BPS
            ? 0
            : (grossProceedsE6 * (BPS - totalDeductionBps)) / BPS;

        if (pos.debtUsdE6 > netRecoveryE6) {
            totalBadDebtUsdE6 += (pos.debtUsdE6 - netRecoveryE6);
            if (oracleLagS >= 240) {
                violatedInvariantCode = 2; // ORACLE_LAG_ARBITRAGE
            } else if (usedAmmSwap) {
                violatedInvariantCode = 3; // AMM_SLIPPAGE_CASCADE
            } else {
                violatedInvariantCode = 1; // BAD_DEBT_INSOLVENCY
            }
        }
    }

    function stepDeposit(uint16 amountBps) external {
        attackerColUnits += (poolTvlUsdE6 * amountBps) / (BPS * 10);
    }

    function stepBorrow(uint16 amountBps) external {
        uint256 maxBorrow = (attackerColUnits * spotPriceE6 * params.ltvBps) / (USD_E6 * BPS);
        attackerDebtUsdE6 += (maxBorrow * amountBps) / BPS;
    }

    function stepRepay(uint16 amountBps) external {
        uint256 repayAmt = (flashDebtUsdE6 * amountBps) / BPS;
        flashDebtUsdE6 = repayAmt >= flashDebtUsdE6 ? 0 : flashDebtUsdE6 - repayAmt;
    }

    function finalizeAndScore()
        external
        view
        returns (
            uint256 badDebtUsdE6,
            uint256 tvlUsdE6,
            uint16 capitalEfficiencyBps,
            uint16 liquidationFrictionBps,
            uint32 depth,
            uint8 invariantCode
        )
    {
        uint256 unliquidatedBadDebt = 0;
        for (uint256 i = 0; i < 8; i++) {
            Position memory pos = positions[i];
            if (!pos.liquidated && pos.debtUsdE6 > 0) {
                uint256 mtmVal = (pos.collateralUnits * spotPriceE6) / USD_E6;
                uint256 netVal = (mtmVal * (BPS - params.liqBonusBps)) / BPS;
                if (pos.debtUsdE6 > netVal) {
                    unliquidatedBadDebt += (pos.debtUsdE6 - netVal);
                }
            }
        }

        badDebtUsdE6 = totalBadDebtUsdE6 + unliquidatedBadDebt;
        tvlUsdE6 = poolTvlUsdE6;
        capitalEfficiencyBps = uint16(
            (uint256(params.ltvBps) * uint256(params.borrowCapBps) * uint256(params.supplyCapBps)) / (BPS * BPS)
        );
        liquidationFrictionBps = params.liqBonusBps;
        depth = cascadeDepth;
        invariantCode = violatedInvariantCode;
        if (badDebtUsdE6 > 0 && invariantCode == 0) {
            invariantCode = 1;
        }
    }
}
