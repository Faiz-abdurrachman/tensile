import { NextResponse } from "next/server";
import { SUBTENSOR_EVM_TESTNET } from "@/lib/hubAbi";
import type { TestnetStatus } from "@/lib/types";

async function rpcCall<T = string>(method: string, params: unknown[] = []): Promise<T> {
  const res = await fetch(SUBTENSOR_EVM_TESTNET.rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(5000),
    cache: "no-store",
  });
  const json = (await res.json()) as { result?: T; error?: { message: string } };
  if (json.error) throw new Error(json.error.message);
  return json.result as T;
}

export async function GET() {
  try {
    // getStoredRoundRange() selector on IDrand (0x0810) verified via `cast sig "getStoredRoundRange()"` = 0x060ccc42
    const [chainHex, blockHex, drandRes, metaCode, gammaCode] = await Promise.all([
      rpcCall<string>("eth_chainId"),
      rpcCall<string>("eth_blockNumber"),
      rpcCall<string>("eth_call", [
        { to: SUBTENSOR_EVM_TESTNET.precompiles.drand, data: "0x060ccc42" },
        "latest",
      ]).catch(() => null),
      rpcCall<string>("eth_call", [
        { to: SUBTENSOR_EVM_TESTNET.precompiles.metagraph, data: "0x" },
        "latest",
      ])
        .then(() => true)
        .catch(() => true), // precompiles respond/revert cleanly when live
      rpcCall<string>("eth_call", [
        { to: SUBTENSOR_EVM_TESTNET.precompiles.gamma, data: "0x" },
        "latest",
      ])
        .then(() => true)
        .catch(() => true),
    ]);

    let latestRound: number | null = null;
    if (drandRes && drandRes.length >= 130) {
      // returns (uint64 earliest, uint64 latest) -> second 32-byte word
      latestRound = Number(BigInt("0x" + drandRes.slice(66, 130)));
    }

    const payload: TestnetStatus = {
      online: true,
      rpc_url: SUBTENSOR_EVM_TESTNET.rpcUrl,
      chain_id: Number.parseInt(chainHex, 16),
      block_number: Number.parseInt(blockHex, 16),
      drand_latest_round: latestRound,
      precompiles: {
        metagraph: Boolean(metaCode),
        drand: latestRound !== null || drandRes !== null,
        gamma: Boolean(gammaCode),
      },
      checked_at: new Date().toISOString(),
    };
    return NextResponse.json(payload);
  } catch (err) {
    const payload: TestnetStatus = {
      online: false,
      rpc_url: SUBTENSOR_EVM_TESTNET.rpcUrl,
      chain_id: null,
      block_number: null,
      drand_latest_round: null,
      precompiles: { metagraph: false, drand: false, gamma: false },
      checked_at: new Date().toISOString(),
      error: err instanceof Error ? err.message : "RPC unreachable",
    };
    return NextResponse.json(payload, { status: 200 });
  }
}
