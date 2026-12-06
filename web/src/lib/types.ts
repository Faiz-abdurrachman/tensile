export interface ActionStep {
  op: "FL" | "SW" | "DP" | "BR" | "OR" | "LQ" | "RP";
  a: number;
  d: number;
  t: number;
}

export interface ActionPlan {
  v: number;
  e: number;
  p: number;
  sb: number;
  ol: number;
  s: ActionStep[];
}

export interface RiskParams {
  v: number;
  e: number;
  p: number;
  ltv: number;
  lt: number;
  lb: number;
  bc: number;
  sc: number;
  kk: number;
}

export interface EconomicEnvelope {
  epoch: number;
  pool_id: number;
  max_flashloan_bps: number;
  max_shock_bps: number;
  max_oracle_lag_s: number;
}

export interface RedCommit {
  uid: number;
  hotkey: string;
  commit_block: number;
  commit_hash: string;
  payload: ActionPlan;
}

export interface BlueCommit {
  uid: number;
  hotkey: string;
  commit_block: number;
  commit_hash: string;
  payload: RiskParams;
}

export interface RedTelemetry {
  uid: number;
  hotkey: string;
  valid: boolean;
  error: string | null;
  bad_debt_usd_e6: number;
  pool_tvl_usd_e6: number;
  shock_bps: number;
  cascade_depth: number;
  gas_used: number;
  exec_time_us: number;
  violated_invariant: string;
  root_cause_fingerprint: string;
  weight: number;
}

export interface BlueTelemetry {
  uid: number;
  hotkey: string;
  valid: boolean;
  error: string | null;
  worst_bad_debt_usd_e6: number;
  capital_efficiency_bps: number;
  liquidation_friction_bps: number;
  total_gas_used: number;
  total_exec_time_us: number;
  params: RiskParams | null;
  weight: number;
}

export interface EpochReceipt {
  epoch: number;
  drand_randomness_hex: string;
  envelope: EconomicEnvelope;
  pool_name: string;
  snapshot_state_root: string;
  incumbent_params: RiskParams;
  red_commits: RedCommit[];
  blue_commits: BlueCommit[];
  red_weights: Record<string, number>;
  blue_weights: Record<string, number>;
  winning_blue_params: RiskParams | null;
  red_telemetry: RedTelemetry[];
  blue_telemetry: BlueTelemetry[];
}

export interface PoolSnapshotMeta {
  pool_id: number;
  name: string;
  snapshot_state_root: string;
  bytecode_bytes: number;
}

export interface VerifyReport {
  verdict: "PASS" | "FAIL";
  epoch: number;
  pool_id: number;
  pool_name: string;
  snapshot_state_root_match: boolean;
  max_weight_diff: number;
  red_weights: Record<string, number>;
  blue_weights: Record<string, number>;
  elapsed_ms?: number;
}

export interface TestnetStatus {
  online: boolean;
  rpc_url: string;
  chain_id: number | null;
  block_number: number | null;
  drand_latest_round: number | null;
  precompiles: {
    metagraph: boolean;
    drand: boolean;
    gamma: boolean;
  };
  checked_at: string;
  error?: string;
}
