import fs from "node:fs";
import path from "node:path";
import type { EpochReceipt, PoolSnapshotMeta } from "./types";

const REPO_ROOT = path.resolve(process.cwd(), "..");
const RECEIPTS_DIR = path.join(REPO_ROOT, "subnet", "receipts");
const SNAPSHOTS_FILE = path.join(REPO_ROOT, "engine", "snapshots", "pools.json");

export function loadEpochReceipts(): EpochReceipt[] {
  if (!fs.existsSync(RECEIPTS_DIR)) return [];
  const files = fs
    .readdirSync(RECEIPTS_DIR)
    .filter((f) => /^epoch_\d+\.json$/.test(f))
    .sort((a, b) => {
      const na = Number(a.match(/\d+/)?.[0] ?? 0);
      const nb = Number(b.match(/\d+/)?.[0] ?? 0);
      return na - nb;
    });

  return files.map((file) => {
    const raw = fs.readFileSync(path.join(RECEIPTS_DIR, file), "utf-8");
    return JSON.parse(raw) as EpochReceipt;
  });
}

export function loadPoolSnapshots(): PoolSnapshotMeta[] {
  if (!fs.existsSync(SNAPSHOTS_FILE)) return [];
  const raw = JSON.parse(fs.readFileSync(SNAPSHOTS_FILE, "utf-8")) as Record<
    string,
    { pool_id: number; name: string; snapshot_state_root: string; creation_bytecode: string }
  >;
  return Object.values(raw)
    .map((p) => ({
      pool_id: p.pool_id,
      name: p.name,
      snapshot_state_root: p.snapshot_state_root,
      bytecode_bytes: Math.max(0, (p.creation_bytecode.replace(/^0x/, "").length) / 2),
    }))
    .sort((a, b) => a.pool_id - b.pool_id);
}
