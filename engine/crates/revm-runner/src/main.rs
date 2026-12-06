//! Fast batch JSON stdin -> stdout CLI bridge for Python Bittensor validators & miners.

use revm_runner::{evaluate_on_revm, load_snapshots, ActionPlan, EconomicEnvelope, EvalResult, RiskParams};
use serde::Deserialize;
use std::io::{self, Read};
use std::path::PathBuf;

#[derive(Deserialize)]
struct EvalRequest {
    plan: ActionPlan,
    params: RiskParams,
    env: EconomicEnvelope,
}

#[derive(Deserialize)]
#[serde(untagged)]
enum InputPayload {
    Single(EvalRequest),
    Batch(Vec<EvalRequest>),
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let snap_path = if let Some(pos) = args.iter().position(|a| a == "--snapshots") {
        PathBuf::from(args.get(pos + 1).expect("missing --snapshots value"))
    } else {
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../snapshots/pools.json")
    };

    let snapshots = load_snapshots(&snap_path).expect("failed to load pool snapshots");

    let mut input = String::new();
    io::stdin().read_to_string(&mut input).expect("read stdin");

    let payload: InputPayload = serde_json::from_str(&input).expect("invalid JSON request");
    match payload {
        InputPayload::Single(req) => {
            let snap = snapshots
                .get(&req.env.pool_id)
                .expect("unknown pool_id in snapshots");
            let res: EvalResult = evaluate_on_revm(&req.plan, &req.params, &req.env, snap);
            println!("{}", serde_json::to_string(&res).unwrap());
        }
        InputPayload::Batch(reqs) => {
            let results: Vec<EvalResult> = reqs
                .into_iter()
                .map(|req| {
                    let snap = snapshots
                        .get(&req.env.pool_id)
                        .expect("unknown pool_id in snapshots");
                    evaluate_on_revm(&req.plan, &req.params, &req.env, snap)
                })
                .collect();
            println!("{}", serde_json::to_string(&results).unwrap());
        }
    }
}
