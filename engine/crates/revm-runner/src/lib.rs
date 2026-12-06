//! Real Rust REVM Deterministic EVM Bytecode Execution Engine for StressEVM.
//!
//! Deploys pinned compiled Solidity DeFi pool bytecodes (`LendingPoolV3`,
//! `SubtensorAlphaVault`, or pinned mainnet snapshots) into an isolated `InMemoryDB`,
//! executes real Cancun EVM opcodes for `configureRiskParams`, every step of the
//! Red-Team `ActionPlan` DSL, and `finalizeAndScore()`, returning integer-safe
//! `EvalResult` telemetry with canonical root-cause fingerprinting.

use alloy_sol_types::{sol, SolCall};
use revm::{
    context::{
        result::{ExecutionResult, Output},
        Context, TxEnv,
    },
    database::InMemoryDB,
    primitives::{Address, Bytes, TxKind, U256},
    state::AccountInfo,
    ExecuteCommitEvm, MainBuilder, MainContext,
};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::time::Instant;

sol! {
    function configureRiskParams(
        uint16 ltvBps,
        uint16 ltBps,
        uint16 liqBonusBps,
        uint16 borrowCapBps,
        uint16 supplyCapBps,
        uint16 kinkBps
    ) external;
    function stepFlashLoan(uint16 amountBps) external;
    function stepAmmSwap(uint16 amountBps, uint8 direction) external;
    function stepOracleShock(uint16 shockBps, uint16 lagSeconds) external;
    function stepLiquidate(uint8 targetIdx) external;
    function stepDeposit(uint16 amountBps) external;
    function stepBorrow(uint16 amountBps) external;
    function stepRepay(uint16 amountBps) external;
    function finalizeAndScore() external view returns (
        uint256 badDebtUsdE6,
        uint256 tvlUsdE6,
        uint16 capitalEfficiencyBps,
        uint16 liquidationFrictionBps,
        uint32 depth,
        uint8 invariantCode
    );
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "UPPERCASE")]
pub enum OpCode {
    Fl,
    Sw,
    Dp,
    Br,
    Or,
    Lq,
    Rp,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActionStep {
    pub op: OpCode,
    pub a: u16,
    #[serde(default)]
    pub d: u8,
    #[serde(default)]
    pub t: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActionPlan {
    pub v: u8,
    pub e: u64,
    pub p: u8,
    pub sb: u16,
    pub ol: u16,
    pub s: Vec<ActionStep>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RiskParams {
    pub v: u8,
    pub e: u64,
    pub p: u8,
    pub ltv: u16,
    pub lt: u16,
    pub lb: u16,
    pub bc: u16,
    pub sc: u16,
    pub kk: u16,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EconomicEnvelope {
    pub pool_id: u8,
    pub snapshot_state_root: String,
    pub max_flashloan_bps: u16,
    pub max_shock_bps: u16,
    pub max_oracle_lag_s: u16,
    #[serde(default = "default_gas_cap")]
    pub max_gas: u64,
}

fn default_gas_cap() -> u64 {
    10_000_000
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PoolSnapshot {
    pub pool_id: u8,
    pub name: String,
    pub snapshot_state_root: String,
    pub creation_bytecode: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvalResult {
    pub valid: bool,
    pub error: Option<String>,
    pub pool_id: u8,
    pub snapshot_state_root: String,
    pub bad_debt_usd_e6: u64,
    pub pool_tvl_usd_e6: u64,
    pub shock_bps: u16,
    pub capital_efficiency_bps: u16,
    pub liquidation_friction_bps: u16,
    pub cascade_depth: u32,
    pub gas_used: u64,
    pub exec_time_us: u64,
    pub root_cause_fingerprint: String,
    pub violated_invariant: String,
}

const CALLER: Address = Address::new([0x11; 20]);

/// Load pinned pool bytecode snapshots from `engine/snapshots/pools.json`.
pub fn load_snapshots(path: &std::path::Path) -> Result<HashMap<u8, PoolSnapshot>, String> {
    let raw = std::fs::read_to_string(path).map_err(|e| format!("read snapshots: {e}"))?;
    let map: HashMap<String, PoolSnapshot> =
        serde_json::from_str(&raw).map_err(|e| format!("parse snapshots: {e}"))?;
    let mut out = HashMap::new();
    for (_, snap) in map {
        out.insert(snap.pool_id, snap);
    }
    Ok(out)
}

pub fn compute_root_cause_fingerprint(
    pool_id: u8,
    touched_ops: &[&str],
    cascade_depth: u32,
    violated_invariant: &str,
) -> String {
    let mut hasher = Sha256::new();
    hasher.update(pool_id.to_be_bytes());
    hasher.update(b"|");
    hasher.update(touched_ops.join("->").as_bytes());
    hasher.update(b"|");
    hasher.update(cascade_depth.to_be_bytes());
    hasher.update(b"|");
    hasher.update(violated_invariant.as_bytes());
    format!("0x{}", hex::encode(hasher.finalize()))
}

fn invariant_name(code: u8) -> &'static str {
    match code {
        1 => "BAD_DEBT_INSOLVENCY",
        2 => "ORACLE_LAG_ARBITRAGE",
        3 => "AMM_SLIPPAGE_CASCADE",
        4 => "THIN_LIQUIDITY_SPIRAL",
        _ => "NONE",
    }
}

/// Execute a Red-Team ActionPlan against a RiskParams configuration on REAL compiled
/// Solidity EVM bytecode inside Rust REVM!
pub fn evaluate_on_revm(
    plan: &ActionPlan,
    params: &RiskParams,
    env: &EconomicEnvelope,
    snapshot: &PoolSnapshot,
) -> EvalResult {
    let started = Instant::now();

    let reject = |reason: &str| EvalResult {
        valid: false,
        error: Some(reason.to_string()),
        pool_id: env.pool_id,
        snapshot_state_root: snapshot.snapshot_state_root.clone(),
        bad_debt_usd_e6: 0,
        pool_tvl_usd_e6: 1,
        shock_bps: plan.sb,
        capital_efficiency_bps: 0,
        liquidation_friction_bps: 0,
        cascade_depth: 0,
        gas_used: 0,
        exec_time_us: started.elapsed().as_micros() as u64,
        root_cause_fingerprint: "0x0000000000000000000000000000000000000000000000000000000000000000"
            .to_string(),
        violated_invariant: "NONE".to_string(),
    };

    // 1. Strict envelope & schema validation before spinning EVM
    if plan.v != 1 || plan.s.is_empty() || plan.s.len() > 8 {
        return reject("INVALID_PLAN_SHAPE");
    }
    if plan.p != env.pool_id || snapshot.pool_id != env.pool_id {
        return reject("POOL_ID_MISMATCH");
    }
    if plan.sb < 500 || plan.sb > env.max_shock_bps {
        return reject("SHOCK_EXCEEDS_ENVELOPE");
    }
    if plan.ol > env.max_oracle_lag_s {
        return reject("ORACLE_LAG_EXCEEDS_ENVELOPE");
    }
    if params.lt <= params.ltv || params.ltv < 1000 || params.lt > 9800 {
        return reject("INVALID_RISK_PARAMS");
    }

    let mut total_fl: u32 = 0;
    for step in &plan.s {
        if step.a == 0 || step.a > 10_000 {
            return reject("STEP_AMOUNT_OUT_OF_RANGE");
        }
        if step.op == OpCode::Fl {
            total_fl += step.a as u32;
            if total_fl > env.max_flashloan_bps as u32 {
                return reject("FLASHLOAN_EXCEEDS_ENVELOPE");
            }
        }
    }

    // 2. Decode pinned creation bytecode
    let creation_bytes = match hex::decode(snapshot.creation_bytecode.trim_start_matches("0x")) {
        Ok(b) => b,
        Err(_) => return reject("INVALID_SNAPSHOT_BYTECODE"),
    };

    // 3. Spin isolated Rust REVM InMemoryDB with funded deterministic caller
    let mut db = InMemoryDB::default();
    db.insert_account_info(
        CALLER,
        AccountInfo {
            balance: U256::from(1_000_000_000_000_000_000_000u128),
            nonce: 0,
            ..Default::default()
        },
    );

    let mut evm = Context::mainnet().with_db(db).build_mainnet();
    let mut nonce: u64 = 0;
    let mut total_gas: u64 = 0;

    // Helper closure for executing committed EVM txs
    let mut exec_tx = |kind: TxKind, data: Vec<u8>| -> Result<(Bytes, Option<Address>, u64), String> {
        let tx = TxEnv::builder()
            .caller(CALLER)
            .kind(kind)
            .data(Bytes::from(data))
            .gas_limit(env.max_gas)
            .nonce(nonce)
            .build()
            .map_err(|e| format!("tx build: {e:?}"))?;
        nonce += 1;
        let res = evm.transact_commit(tx).map_err(|e| format!("revm err: {e:?}"))?;
        let gas_used = res.tx_gas_used();
        match res {
            ExecutionResult::Success { output, .. } => match output {
                Output::Create(bytes, addr) => Ok((bytes, addr, gas_used)),
                Output::Call(bytes) => Ok((bytes, None, gas_used)),
            },
            ExecutionResult::Revert { output, .. } => Err(format!("EVM_REVERT:0x{}", hex::encode(output))),
            ExecutionResult::Halt { reason, .. } => Err(format!("EVM_HALT:{reason:?}")),
        }
    };

    // 4. Deploy pool bytecode on real EVM
    let pool_addr = match exec_tx(TxKind::Create, creation_bytes) {
        Ok((_, Some(addr), _)) => addr,
        Ok((_, None, _)) => return reject("DEPLOY_NO_ADDRESS"),
        Err(e) => return reject(&e),
    };

    // 5. Configure Blue-Team RiskParams on real EVM
    let cfg_call = configureRiskParamsCall {
        ltvBps: params.ltv,
        ltBps: params.lt,
        liqBonusBps: params.lb,
        borrowCapBps: params.bc,
        supplyCapBps: params.sc,
        kinkBps: params.kk,
    }
    .abi_encode();
    if let Err(e) = exec_tx(TxKind::Call(pool_addr), cfg_call) {
        return reject(&e);
    }

    // 6. Execute Red-Team ActionPlan steps as real EVM transactions!
    let mut touched_ops: Vec<&str> = Vec::new();
    for step in &plan.s {
        let (tag, calldata) = match step.op {
            OpCode::Fl => ("FL", stepFlashLoanCall { amountBps: step.a }.abi_encode()),
            OpCode::Sw => (
                "SW",
                stepAmmSwapCall {
                    amountBps: step.a,
                    direction: step.d,
                }
                .abi_encode(),
            ),
            OpCode::Or => (
                "OR",
                stepOracleShockCall {
                    shockBps: plan.sb,
                    lagSeconds: plan.ol,
                }
                .abi_encode(),
            ),
            OpCode::Lq => (
                "LQ",
                stepLiquidateCall {
                    targetIdx: step.t % 8,
                }
                .abi_encode(),
            ),
            OpCode::Dp => ("DP", stepDepositCall { amountBps: step.a }.abi_encode()),
            OpCode::Br => ("BR", stepBorrowCall { amountBps: step.a }.abi_encode()),
            OpCode::Rp => ("RP", stepRepayCall { amountBps: step.a }.abi_encode()),
        };

        if !touched_ops.contains(&tag) {
            touched_ops.push(tag);
        }

        match exec_tx(TxKind::Call(pool_addr), calldata) {
            Ok((_, _, g)) => {
                total_gas = total_gas.saturating_add(g);
                if total_gas > env.max_gas {
                    return reject("GAS_EXCEEDS_ENVELOPE");
                }
            }
            Err(e) => return reject(&e),
        }
    }

    // 7. Read deterministic finality & solvency metrics directly from EVM contract state
    let score_call = finalizeAndScoreCall {}.abi_encode();
    let out_bytes = match exec_tx(TxKind::Call(pool_addr), score_call) {
        Ok((b, _, g)) => {
            total_gas = total_gas.saturating_add(g);
            b
        }
        Err(e) => return reject(&e),
    };

    let decoded = match finalizeAndScoreCall::abi_decode_returns(&out_bytes) {
        Ok(d) => d,
        Err(e) => return reject(&format!("ABI_DECODE_ERR:{e}")),
    };

    let bad_debt_usd_e6: u64 = decoded.badDebtUsdE6.try_into().unwrap_or(u64::MAX);
    let pool_tvl_usd_e6: u64 = decoded.tvlUsdE6.try_into().unwrap_or(u64::MAX).max(1);
    let inv_str = invariant_name(decoded.invariantCode);
    let fp = compute_root_cause_fingerprint(env.pool_id, &touched_ops, decoded.depth, inv_str);

    EvalResult {
        valid: true,
        error: None,
        pool_id: env.pool_id,
        snapshot_state_root: snapshot.snapshot_state_root.clone(),
        bad_debt_usd_e6,
        pool_tvl_usd_e6,
        shock_bps: plan.sb,
        capital_efficiency_bps: decoded.capitalEfficiencyBps,
        liquidation_friction_bps: decoded.liquidationFrictionBps,
        cascade_depth: decoded.depth,
        gas_used: total_gas,
        exec_time_us: started.elapsed().as_micros() as u64,
        root_cause_fingerprint: fp,
        violated_invariant: inv_str.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn snapshots_path() -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("../../snapshots/pools.json")
    }

    #[test]
    fn real_revm_bytecode_red_cascade_and_blue_hardening() {
        let snaps = load_snapshots(&snapshots_path()).expect("pools.json must exist");
        let snap0 = snaps.get(&0).expect("pool 0 LendingPoolV3");

        let env = EconomicEnvelope {
            pool_id: 0,
            snapshot_state_root: snap0.snapshot_state_root.clone(),
            max_flashloan_bps: 4000,
            max_shock_bps: 3000,
            max_oracle_lag_s: 600,
            max_gas: 10_000_000,
        };

        let aggressive = RiskParams {
            v: 1,
            e: 1,
            p: 0,
            ltv: 8800,
            lt: 9100,
            lb: 800,
            bc: 9500,
            sc: 9500,
            kk: 8500,
        };

        let plan_a = ActionPlan {
            v: 1,
            e: 1,
            p: 0,
            sb: 1800,
            ol: 180,
            s: vec![
                ActionStep { op: OpCode::Fl, a: 2500, d: 0, t: 0 },
                ActionStep { op: OpCode::Sw, a: 2500, d: 0, t: 0 },
                ActionStep { op: OpCode::Or, a: 1800, d: 0, t: 0 },
                ActionStep { op: OpCode::Lq, a: 10000, d: 0, t: 0 },
                ActionStep { op: OpCode::Lq, a: 10000, d: 0, t: 1 },
                ActionStep { op: OpCode::Lq, a: 10000, d: 0, t: 2 },
            ],
        };

        let res_red = evaluate_on_revm(&plan_a, &aggressive, &env, snap0);
        assert!(res_red.valid, "red err: {:?}", res_red.error);
        assert!(res_red.bad_debt_usd_e6 > 0, "Expected real EVM bad debt > 0");
        assert!(res_red.gas_used > 100_000, "Expected real EVM gas metering");
        println!(
            "REAL REVM Pool 0 Red Cascade: bad_debt=${:.2}M | depth={} | gas={} | time={}us",
            res_red.bad_debt_usd_e6 as f64 / 1e12,
            res_red.cascade_depth,
            res_red.gas_used,
            res_red.exec_time_us
        );

        // +-1 bps Sybil must collapse to identical root_cause_fingerprint!
        let mut plan_sybil = plan_a.clone();
        plan_sybil.s[1].a = 2501;
        let res_sybil = evaluate_on_revm(&plan_sybil, &aggressive, &env, snap0);
        assert!(res_sybil.valid);
        assert_eq!(res_red.root_cause_fingerprint, res_sybil.root_cause_fingerprint);

        // Blue-Team hardened config holds $0 bad debt on the EXACT same real EVM attack!
        let hardened = RiskParams {
            v: 1,
            e: 1,
            p: 0,
            ltv: 5500,
            lt: 6800,
            lb: 500,
            bc: 6500,
            sc: 8000,
            kk: 7500,
        };
        let res_blue = evaluate_on_revm(&plan_a, &hardened, &env, snap0);
        assert!(res_blue.valid);
        assert_eq!(res_blue.bad_debt_usd_e6, 0, "Hardened Blue params must hold $0 bad debt");
        assert!(res_blue.capital_efficiency_bps > 2500);
    }

    #[test]
    fn real_revm_subtensor_alpha_vault_thin_liquidity_spiral() {
        let snaps = load_snapshots(&snapshots_path()).expect("pools.json must exist");
        let snap1 = snaps.get(&1).expect("pool 1 SubtensorAlphaVault");
        let env = EconomicEnvelope {
            pool_id: 1,
            snapshot_state_root: snap1.snapshot_state_root.clone(),
            max_flashloan_bps: 4000,
            max_shock_bps: 3000,
            max_oracle_lag_s: 600,
            max_gas: 10_000_000,
        };
        let naive = RiskParams {
            v: 1,
            e: 1,
            p: 1,
            ltv: 7800,
            lt: 8400,
            lb: 1000,
            bc: 9000,
            sc: 9000,
            kk: 8000,
        };
        let attack = ActionPlan {
            v: 1,
            e: 1,
            p: 1,
            sb: 1500,
            ol: 120,
            s: vec![
                ActionStep { op: OpCode::Sw, a: 2000, d: 0, t: 0 },
                ActionStep { op: OpCode::Or, a: 1500, d: 0, t: 0 },
                ActionStep { op: OpCode::Lq, a: 10000, d: 0, t: 0 },
                ActionStep { op: OpCode::Lq, a: 10000, d: 0, t: 1 },
            ],
        };
        let res = evaluate_on_revm(&attack, &naive, &env, snap1);
        assert!(res.valid, "err: {:?}", res.error);
        assert_eq!(res.pool_tvl_usd_e6, 15_000_000_000_000);
        assert!(res.bad_debt_usd_e6 > 0);
    }

    #[test]
    fn real_revm_morpho_blue_iso_pool_whale_cascade() {
        let snaps = load_snapshots(&snapshots_path()).expect("pools.json must exist");
        let snap2 = snaps.get(&2).expect("pool 2 MorphoBlueIsoPool");
        let env = EconomicEnvelope {
            pool_id: 2,
            snapshot_state_root: snap2.snapshot_state_root.clone(),
            max_flashloan_bps: 4000,
            max_shock_bps: 3000,
            max_oracle_lag_s: 600,
            max_gas: 10_000_000,
        };
        let aggressive = RiskParams {
            v: 1,
            e: 1,
            p: 2,
            ltv: 8900,
            lt: 9150,
            lb: 450,
            bc: 9500,
            sc: 9500,
            kk: 9000,
        };
        let attack = ActionPlan {
            v: 1,
            e: 1,
            p: 2,
            sb: 2000,
            ol: 300,
            s: vec![
                ActionStep { op: OpCode::Fl, a: 3000, d: 0, t: 0 },
                ActionStep { op: OpCode::Sw, a: 3000, d: 0, t: 0 },
                ActionStep { op: OpCode::Or, a: 2000, d: 0, t: 0 },
                ActionStep { op: OpCode::Lq, a: 10000, d: 0, t: 0 },
                ActionStep { op: OpCode::Lq, a: 10000, d: 0, t: 1 },
            ],
        };
        let res = evaluate_on_revm(&attack, &aggressive, &env, snap2);
        assert!(res.valid, "err: {:?}", res.error);
        assert_eq!(res.pool_tvl_usd_e6, 120_000_000_000_000);
        assert!(res.bad_debt_usd_e6 > 0);
        assert_eq!(res.violated_invariant, "ORACLE_LAG_ARBITRAGE");
        println!(
            "REAL REVM Pool 2 MorphoBlueIsoPool: bad_debt=${:.2}M | depth={} | inv={} | gas={} | time={}us",
            res.bad_debt_usd_e6 as f64 / 1e12,
            res.cascade_depth,
            res.violated_invariant,
            res.gas_used,
            res.exec_time_us
        );
    }
}
