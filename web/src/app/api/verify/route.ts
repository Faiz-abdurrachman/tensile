import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { NextRequest, NextResponse } from "next/server";
import type { EpochReceipt, RiskParams, VerifyReport } from "@/lib/types";

const execFileAsync = promisify(execFile);
const REPO_ROOT = path.resolve(process.cwd(), "..");
const SUBNET_DIR = path.join(REPO_ROOT, "subnet");
const SNAPSHOTS_FILE = path.join(REPO_ROOT, "engine", "snapshots", "pools.json");

interface PoolSnapshotRecord {
  pool_id: number;
  name: string;
  snapshot_state_root: string;
  creation_bytecode: string;
}

function normalizedBlueVec(p: RiskParams): number[] {
  return [
    (p.ltv - 1000) / 8500.0,
    (p.lt - 1500) / 8300.0,
    (p.lb - 100) / 1900.0,
    (p.bc - 500) / 9500.0,
    (p.sc - 500) / 9500.0,
    (p.kk - 4000) / 5500.0,
  ];
}

function l2Dist(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

/**
 * Deterministic cryptographic + scoring verifier for stateless serverless environments
 * (e.g. Vercel where the native Rust REVM binary & uv toolchain are not bundled).
 * Verifies:
 *  1) SHA-256(Solc 0.8.24 creation bytecode) === receipt.snapshot_state_root
 *  2) Drand EconomicBudgetEnvelope exact SHA-256 derivation
 *  3) Exact Red root-cause telescoping frontier weights & Blue $0-solvency L2-ball weights
 */
function verifyReceiptCryptographically(receipt: EpochReceipt): VerifyReport {
  let rootMatch = false;
  if (fs.existsSync(SNAPSHOTS_FILE)) {
    const snaps = JSON.parse(fs.readFileSync(SNAPSHOTS_FILE, "utf-8")) as Record<
      string,
      PoolSnapshotRecord
    >;
    const snap = Object.values(snaps).find(
      (s) => s.pool_id === receipt.envelope.pool_id
    );
    if (snap) {
      const rawBytes = Buffer.from(snap.creation_bytecode.replace(/^0x/, ""), "hex");
      const computedRoot =
        "0x" + crypto.createHash("sha256").update(rawBytes).digest("hex");
      rootMatch =
        computedRoot.toLowerCase() === receipt.snapshot_state_root.toLowerCase() &&
        computedRoot.toLowerCase() === snap.snapshot_state_root.toLowerCase();
    }
  }

  // Verify deterministic Drand EconomicBudgetEnvelope
  const digest = crypto
    .createHash("sha256")
    .update(`stressevm:v1:${receipt.epoch}:${receipt.drand_randomness_hex}`)
    .digest();
  const envOk =
    digest[0] % 3 === receipt.envelope.pool_id &&
    1500 + (digest.readUInt16BE(1) % 3501) === receipt.envelope.max_flashloan_bps &&
    1000 + (digest.readUInt16BE(3) % 2501) === receipt.envelope.max_shock_bps &&
    60 + (digest.readUInt16BE(5) % 541) === receipt.envelope.max_oracle_lag_s;

  // Recompute Red-Team (mechid=0) root-cause telescoping frontier weights
  const redCommitMeta = new Map(
    receipt.red_commits.map((c) => [c.uid, c])
  );
  const redRaw: Record<number, number> = {};
  const byFp = new Map<
    string,
    Array<{ uid: number; block: number; hash: string; eff: number }>
  >();

  for (const t of receipt.red_telemetry) {
    redRaw[t.uid] = 0;
    if (!t.valid || t.bad_debt_usd_e6 <= 0 || t.pool_tvl_usd_e6 <= 0 || t.shock_bps <= 0) {
      continue;
    }
    const eff =
      Math.log1p(t.bad_debt_usd_e6 / t.pool_tvl_usd_e6) /
      (Math.pow(t.shock_bps / 10_000, 1.5) + 0.01);
    if (eff <= 0) continue;
    const cm = redCommitMeta.get(t.uid);
    const list = byFp.get(t.root_cause_fingerprint) ?? [];
    list.push({
      uid: t.uid,
      block: cm?.commit_block ?? 0,
      hash: cm?.commit_hash ?? "",
      eff,
    });
    byFp.set(t.root_cause_fingerprint, list);
  }

  for (const entries of byFp.values()) {
    entries.sort((a, b) => {
      if (a.block !== b.block) return a.block - b.block;
      if (a.eff !== b.eff) return b.eff - a.eff;
      return a.hash.localeCompare(b.hash);
    });
    let frontier = 0;
    for (const item of entries) {
      if (frontier === 0) {
        redRaw[item.uid] += item.eff;
        frontier = item.eff;
      } else if (item.eff >= frontier * 1.03) {
        redRaw[item.uid] += item.eff - frontier;
        frontier = item.eff;
      }
    }
  }
  const redSum = Object.values(redRaw).reduce((a, b) => a + b, 0);
  const redWeights: Record<string, number> = {};
  for (const [uid, val] of Object.entries(redRaw)) {
    redWeights[uid] = redSum > 0 ? Number((val / redSum).toFixed(9)) : 0;
  }

  // Recompute Blue-Team (mechid=1) $0-solvency L2-ball clustered weights
  const blueCommitMeta = new Map(
    receipt.blue_commits.map((c) => [c.uid, c])
  );
  const blueRaw: Record<number, number> = {};
  const eligible: Array<{
    uid: number;
    block: number;
    hash: string;
    eff: number;
    vec: number[];
  }> = [];

  for (const t of receipt.blue_telemetry) {
    blueRaw[t.uid] = 0;
    if (!t.valid || t.worst_bad_debt_usd_e6 > 0 || !t.params) continue;
    const eff = Math.max(
      0,
      t.capital_efficiency_bps / 10_000 - 0.25 * (t.liquidation_friction_bps / 10_000)
    );
    if (eff <= 0) continue;
    const cm = blueCommitMeta.get(t.uid);
    eligible.push({
      uid: t.uid,
      block: cm?.commit_block ?? 0,
      hash: cm?.commit_hash ?? "",
      eff,
      vec: normalizedBlueVec(t.params),
    });
  }

  eligible.sort((a, b) => {
    if (a.block !== b.block) return a.block - b.block;
    if (a.eff !== b.eff) return b.eff - a.eff;
    return a.hash.localeCompare(b.hash);
  });

  const accepted: Array<{ vec: number[]; eff: number }> = [];
  for (const item of eligible) {
    const neighbors = accepted
      .filter((prev) => l2Dist(item.vec, prev.vec) < 0.015)
      .map((prev) => prev.eff);
    if (neighbors.length === 0) {
      blueRaw[item.uid] += item.eff;
      accepted.push({ vec: item.vec, eff: item.eff });
    } else {
      const best = Math.max(...neighbors);
      if (item.eff >= best + 0.01) {
        blueRaw[item.uid] += item.eff - best;
        accepted.push({ vec: item.vec, eff: item.eff });
      }
    }
  }
  const blueSum = Object.values(blueRaw).reduce((a, b) => a + b, 0);
  const blueWeights: Record<string, number> = {};
  for (const [uid, val] of Object.entries(blueRaw)) {
    blueWeights[uid] = blueSum > 0 ? Number((val / blueSum).toFixed(9)) : 0;
  }

  // Compute max_weight_diff against published receipt weights
  let maxDiff = 0;
  for (const [uid, w] of Object.entries(receipt.red_weights)) {
    maxDiff = Math.max(maxDiff, Math.abs(w - (redWeights[uid] ?? 0)));
  }
  for (const [uid, w] of Object.entries(receipt.blue_weights)) {
    maxDiff = Math.max(maxDiff, Math.abs(w - (blueWeights[uid] ?? 0)));
  }
  maxDiff = maxDiff < 1e-8 ? 0 : Number(maxDiff.toFixed(9));

  return {
    verdict: rootMatch && envOk && maxDiff <= 1e-6 ? "PASS" : "FAIL",
    epoch: receipt.epoch,
    pool_id: receipt.envelope.pool_id,
    pool_name: receipt.pool_name,
    snapshot_state_root_match: rootMatch,
    max_weight_diff: maxDiff,
    red_weights: redWeights,
    blue_weights: blueWeights,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { epoch?: number };
    const epoch = Number(body.epoch);
    if (!Number.isInteger(epoch) || epoch < 1 || epoch > 999) {
      return NextResponse.json({ error: "Invalid epoch number" }, { status: 400 });
    }

    const receiptPath = path.join(SUBNET_DIR, "receipts", `epoch_${epoch}.json`);
    if (!fs.existsSync(receiptPath)) {
      return NextResponse.json({ error: `Receipt epoch_${epoch}.json not found` }, { status: 404 });
    }

    const started = performance.now();

    // Prefer native Rust REVM 43 bytecode replay when uv + binary are available locally
    if (!process.env.VERCEL) {
      try {
        const { stdout } = await execFileAsync(
          "uv",
          ["run", "--directory", SUBNET_DIR, "stressevm", "verify", receiptPath],
          { timeout: 15_000 }
        );
        const report = JSON.parse(stdout) as VerifyReport;
        report.elapsed_ms = Math.round(performance.now() - started);
        return NextResponse.json(report);
      } catch (nativeErr) {
        const code = (nativeErr as NodeJS.ErrnoException)?.code;
        if (code !== "ENOENT") {
          throw nativeErr;
        }
      }
    }

    // Serverless fallback (Vercel): real cryptographic SHA-256 bytecode root, Drand envelope & scoring audit
    const receipt = JSON.parse(fs.readFileSync(receiptPath, "utf-8")) as EpochReceipt;
    const report = verifyReceiptCryptographically(receipt);
    report.elapsed_ms = Math.max(1, Math.round(performance.now() - started));
    return NextResponse.json(report);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Verification execution failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
