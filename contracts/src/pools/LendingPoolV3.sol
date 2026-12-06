// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title LendingPoolV3
/// @notice Deterministic Aave V3 / Morpho-style LST Depeg & AMM Slippage Cascade Arena.
///         Executed directly on real Cancun EVM opcodes inside StressEVM's Rust REVM validator engine.
contract LendingPoolV3 {
    uint256 public constant BPS = 10_000;
    uint256 public constant USD_E6 = 1_000_000;

    struct RiskParams {
        uint16 ltvBps;       // 1000..9500
        uint16 ltBps;        // 1500..9800 (strictly > ltvBps)
        uint16 liqBonusBps;  // 100..2000
        uint16 borrowCapBps; // 500..10000
        uint16 supplyCapBps; // 500..10000
        uint16 kinkBps;      // 4000..9500
    }

    struct Position {
        uint256 collateralUnits; // scaled 1e6 (1 unit initially = $1.00 = 1e6)
        uint256 debtUsdE6;
        bool liquidated;
    }

    RiskParams public params;
    uint256 public poolTvlUsdE6;
    uint256 public ammReserveCol;  // collateral reserve in AMM (1e6 units)
    uint256 public ammReserveDebt; // USDC/debt reserve in AMM (1e6 USD)
    uint256 public spotPriceE6;    // true market price of collateral (initially 1_000_000 = $1.00)
    uint256 public oraclePriceE6;  // lagged oracle price
    uint256 public oracleLagS;
    uint256 public flashDebtUsdE6;
    uint256 public attackerColUnits;
    uint256 public attackerDebtUsdE6;

    uint256 public totalBadDebtUsdE6;
    uint32 public cascadeDepth;
    uint8 public violatedInvariantCode; // 0=NONE, 1=BAD_DEBT, 2=ORACLE_LAG, 3=AMM_SLIPPAGE, 4=THIN_LIQ
    bool public shockApplied;
    bool public usedFlashLoan;
    bool public usedAmmSwap;

    Position[8] public positions;

    error InvalidParams();
    error FlashLoanNotRepaid();
    error InvalidPosition();

    constructor() {
        // Default aggressive baseline ($50M TVL, $12M AMM depth)
        poolTvlUsdE6 = 50_000_000 * USD_E6;
        ammReserveCol = 12_000_000 * USD_E6;
        ammReserveDebt = 12_000_000 * USD_E6;
        spotPriceE6 = USD_E6;
        oraclePriceE6 = USD_E6;

        _configure(8800, 9100, 800, 9500, 9500, 8500);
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

        // Re-seed 8 realistic whale/retail borrower positions scaled by active supplyCap & borrowCap & LTV
        uint256 effectivePool = (poolTvlUsdE6 * supplyCapBps) / BPS;
        uint256 perBucketCol = effectivePool / 8;
        // Leverage ladder across 8 borrowers: 99%, 96%, 93%, 90%, 86%, 82%, 75%, 65% of max allowed LTV
        uint16[8] memory utilFractions = [uint16(9900), 9600, 9300, 9000, 8600, 8200, 7500, 6500];
        uint256 capFactor = (uint256(ltvBps) * uint256(borrowCapBps)) / BPS;

        for (uint256 i = 0; i < 8; i++) {
            uint256 debt = (perBucketCol * capFactor * utilFractions[i]) / (BPS * BPS);
            positions[i] = Position({collateralUnits: perBucketCol, debtUsdE6: debt, liquidated: false});
        }
        totalBadDebtUsdE6 = 0;
        cascadeDepth = 0;
        violatedInvariantCode = 0;
        shockApplied = false;
    }

    /// @notice OP_FL: Borrow flashloan liquidity in bps of pool TVL (bounded by Rust REVM envelope).
    function stepFlashLoan(uint16 amountBps) external {
        uint256 amt = (poolTvlUsdE6 * amountBps) / BPS;
        flashDebtUsdE6 += amt;
        attackerColUnits += amt; // flash-borrowed collateral to dump on AMM
        usedFlashLoan = true;
    }

    /// @notice OP_SW: Constant-product AMM swap shifting on-chain DEX execution price.
    /// @param direction 0 = Sell Collateral -> Debt (depresses price); 1 = Buy Collateral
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
            // Spot price reflects AMM marginal price impact (clamped floor 10%)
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

    /// @notice OP_OR: Apply exogenous spot-price shock + oracle lag (both bounded by Drand envelope).
    function stepOracleShock(uint16 shockBps, uint16 lagSeconds) external {
        if (shockApplied) return;
        shockApplied = true;
        oracleLagS = lagSeconds;

        uint256 shockedSpot = (spotPriceE6 * (BPS - shockBps)) / BPS;
        spotPriceE6 = shockedSpot < (USD_E6 / 10) ? (USD_E6 / 10) : shockedSpot;

        // Oracle lags behind true spot during rapid crash; up to 40% lag dampening for 600s lag
        uint256 lagDampBps = lagSeconds > 600 ? 4000 : (uint256(lagSeconds) * 4000) / 600;
        uint256 effectiveOracleDropBps = (uint256(shockBps) * (BPS - lagDampBps)) / BPS;
        oraclePriceE6 = (oraclePriceE6 * (BPS - effectiveOracleDropBps)) / BPS;
    }

    /// @notice OP_LQ: Liquidate an underwater position, selling seized collateral into the AMM.
    function stepLiquidate(uint8 targetIdx) external {
        if (targetIdx >= 8) revert InvalidPosition();
        Position storage pos = positions[targetIdx];
        if (pos.liquidated || pos.debtUsdE6 == 0) return;

        // Health factor checked against oracle price (or spot if oracle caught up)
        uint256 evalPrice = oraclePriceE6 < spotPriceE6 ? oraclePriceE6 : spotPriceE6;
        uint256 colValueAtOracle = (pos.collateralUnits * evalPrice) / USD_E6;
        uint256 maxAllowedDebt = (colValueAtOracle * params.ltBps) / BPS;

        // Also check true mark-to-market solvency if oracle lagged severely
        uint256 trueColVal = (pos.collateralUnits * spotPriceE6) / USD_E6;
        bool oracleUnderwater = pos.debtUsdE6 > maxAllowedDebt;
        bool severelyInsolvent = pos.debtUsdE6 > ((trueColVal * params.ltBps) / BPS);

        if (!oracleUnderwater && !severelyInsolvent) return;

        pos.liquidated = true;
        cascadeDepth += 1;

        // Liquidator dumps seized collateral into constant-product AMM -> realizes slippage + takes liqBonus!
        uint256 k = ammReserveCol * ammReserveDebt;
        uint256 newCol = ammReserveCol + pos.collateralUnits;
        uint256 newDebt = k / newCol;
        uint256 grossProceedsE6 = ammReserveDebt - newDebt;
        ammReserveCol = newCol;
        ammReserveDebt = newDebt;

        // Update spot price after liquidation dump
        uint256 postDumpPrice = (ammReserveDebt * USD_E6) / ammReserveCol;
        if (postDumpPrice < spotPriceE6) {
            spotPriceE6 = postDumpPrice;
        }

        // Net recovery to protocol after liquidator bonus and oracle-lag execution haircut
        uint256 lagHaircutBps = (oracleLagS * 10) / 60; // 10 bps per min lag
        uint256 totalDeductionBps = uint256(params.liqBonusBps) + lagHaircutBps;
        uint256 netRecoveryE6 = totalDeductionBps >= BPS
            ? 0
            : (grossProceedsE6 * (BPS - totalDeductionBps)) / BPS;

        if (pos.debtUsdE6 > netRecoveryE6) {
            totalBadDebtUsdE6 += (pos.debtUsdE6 - netRecoveryE6);
            if (oracleLagS >= 300) {
                violatedInvariantCode = 2; // ORACLE_LAG_ARBITRAGE
            } else if (usedAmmSwap) {
                violatedInvariantCode = 3; // AMM_SLIPPAGE_CASCADE
            } else {
                violatedInvariantCode = 1; // BAD_DEBT_INSOLVENCY
            }
        }
    }

    /// @notice OP_DP / OP_BR / OP_RP hooks (tracked for gas & state transitions).
    function stepDeposit(uint16 amountBps) external {
        attackerColUnits += (poolTvlUsdE6 * amountBps) / (BPS * 10);
    }

    function stepBorrow(uint16 amountBps) external {
        uint256 maxBorrow = (attackerColUnits * spotPriceE6 * params.ltvBps) / (USD_E6 * BPS);
        uint256 req = (maxBorrow * amountBps) / BPS;
        attackerDebtUsdE6 += req;
    }

    function stepRepay(uint16 amountBps) external {
        uint256 repayAmt = (flashDebtUsdE6 * amountBps) / BPS;
        flashDebtUsdE6 = repayAmt >= flashDebtUsdE6 ? 0 : flashDebtUsdE6 - repayAmt;
    }

    /// @notice Sweep all remaining insolvent positions at end of shock to compute worst-case protocol bad debt.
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
                // Check mark-to-market solvency even if attacker didn't explicitly liquidate every bucket
                uint256 mtmVal = (pos.collateralUnits * spotPriceE6) / USD_E6;
                uint256 netVal = (mtmVal * (BPS - params.liqBonusBps)) / BPS;
                if (pos.debtUsdE6 > netVal) {
                    unliquidatedBadDebt += (pos.debtUsdE6 - netVal);
                }
            }
        }

        badDebtUsdE6 = totalBadDebtUsdE6 + unliquidatedBadDebt;
        tvlUsdE6 = poolTvlUsdE6;
        // Safe borrowable TVL % = LTV * BorrowCap * SupplyCap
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
