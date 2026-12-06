import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { NextRequest, NextResponse } from "next/server";
import type { VerifyReport } from "@/lib/types";

const execFileAsync = promisify(execFile);
const REPO_ROOT = path.resolve(process.cwd(), "..");
const SUBNET_DIR = path.join(REPO_ROOT, "subnet");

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
    const { stdout } = await execFileAsync(
      "uv",
      ["run", "--directory", SUBNET_DIR, "stressevm", "verify", receiptPath],
      { timeout: 15_000 }
    );
    const elapsedMs = Math.round(performance.now() - started);
    const report = JSON.parse(stdout) as VerifyReport;
    report.elapsed_ms = elapsedMs;

    return NextResponse.json(report);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Verification execution failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
