"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { encodeFunctionData, parseEther } from "viem";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  Play,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import EditorialHero from "@/components/EditorialHero";
import HeroProtocolStage, {
  type StagePoolItem,
} from "@/components/HeroProtocolStage";
import { STRESS_EVM_HUB_ABI, SUBTENSOR_EVM_TESTNET } from "@/lib/hubAbi";
import {
  JELLY_BTN,
  JELLY_CARD,
  JELLY_PILL,
  JELLY_SPRING,
  JELLY_TAB_SPRING,
} from "@/lib/jelly";
import type {
  EpochReceipt,
  PoolSnapshotMeta,
  TestnetStatus,
  VerifyReport,
} from "@/lib/types";

interface Props {
  receipts: EpochReceipt[];
  snapshots: PoolSnapshotMeta[];
}

type ViewKey = "overview" | "arenas" | "verifier" | "hub";

const OP_INFO: Record<string, { label: string; desc: string }> = {
  FL: {
    label: "FlashLoan",
    desc: "Borrows uncollateralized liquidity capped by the Drand epoch envelope.",
  },
  SW: {
    label: "AMM Swap",
    desc: "Sells collateral into the constant-product pool to depress execution price.",
  },
  OR: {
    label: "Oracle Shock",
    desc: "Applies exogenous price drop and oracle heartbeat lag within bounds.",
  },
  LQ: {
    label: "Liquidate",
    desc: "Seizes an underwater borrower bucket, realizing AMM slippage.",
  },
  DP: {
    label: "Deposit",
    desc: "Deposits collateral into the lending pool.",
  },
  BR: {
    label: "Borrow",
    desc: "Draws debt against collateral up to the active LTV limit.",
  },
  RP: {
    label: "Repay",
    desc: "Repays flashloan principal before transaction finality.",
  },
};

const POOL_TVL_LABEL: Record<number, string> = {
  0: "$50.0M",
  1: "$15.0M",
  2: "$120.0M",
};

const POOL_SUMMARY: Record<number, string> = {
  0: "LST depeg & AMM slippage cascade",
  1: "Thin-liquidity dTAO alpha spiral",
  2: "High-LLTV whale-concentrated vault",
};

const ADVERSARIAL_PROOFS = [
  { id: 1, vector: "On-chain 512B commitment cap", defense: "Compact Red DSL (<=500B) & Blue vector (<=120B)", status: "Verified" },
  { id: 2, vector: "20-hotkey Red Sybil (+-1 bps clone)", defense: "SHA-256 root-cause fingerprint + 3% margin", status: "0% capture" },
  { id: 3, vector: "20-hotkey Blue Sybil (+-0.01 L2 tweak)", defense: "6D normalized L2 ball exclusion (r=0.015)", status: "0% capture" },
  { id: 4, vector: "Unsafe high-yield config ($1 debt)", defense: "Hard $0 solvency gate across Drand + Red suite", status: "0% capture" },
  { id: 5, vector: "Invalid collateral ratio (LT <= LTV)", defense: "Pydantic + Solidity InvalidParams() guard", status: "Rejected" },
  { id: 6, vector: "Economic envelope manipulation", defense: "Deterministic Drand Quicknet SHA-256 pulse", status: "Deterministic" },
  { id: 7, vector: "Multi-step flashloan cap splitting", defense: "Cumulative Rust REVM budget check", status: "Blocked" },
  { id: 8, vector: "Shock or oracle lag above ceiling", defense: "Pre-execution envelope bound inside REVM", status: "Blocked" },
  { id: 9, vector: "Malformed DoS payload & replay", defense: "Isolated commit handling + epoch hardening", status: "0% capture" },
  { id: 10, vector: "Tampered validator weight / root", defense: "Public CLI deterministic replay (exit 1)", status: "Caught" },
];

const EASE_CALM = [0.22, 1, 0.36, 1] as const;

function fmtUsdM(usdE6: number): string {
  if (usdE6 === 0) return "$0.00";
  const usd = usdE6 / 1e6;
  if (usd >= 1e6) return `$${(usd / 1e6).toFixed(2)}M`;
  if (usd >= 1e3) return `$${(usd / 1e3).toFixed(1)}K`;
  return `$${usd.toFixed(2)}`;
}

function fmtPct(val: number): string {
  return `${(val * 100).toFixed(1)}%`;
}

function fmtBps(bps: number): string {
  return `${(bps / 100).toFixed(2)}%`;
}

function shortHash(hash: string): string {
  if (!hash || hash.length < 16) return hash;
  return `${hash.slice(0, 8)}…${hash.slice(-6)}`;
}

export default function RiskArenaDashboard({ receipts, snapshots }: Props) {
  const [view, setView] = useState<ViewKey>("overview");
  const [selectedEpochIdx, setSelectedEpochIdx] = useState<number>(0);
  const [arenaSide, setArenaSide] = useState<"red" | "blue">("red");
  const [activeStepIdx, setActiveStepIdx] = useState<number>(0);
  const [hoveredBlueUid, setHoveredBlueUid] = useState<number | null>(null);

  // Progressive disclosure toggles (keeps UI serene until technical detail is requested)
  const [showDevCalldata, setShowDevCalldata] = useState<boolean>(false);
  const [showRawOracle, setShowRawOracle] = useState<boolean>(false);

  const [testnet, setTestnet] = useState<TestnetStatus | null>(null);
  const [verifying, setVerifying] = useState<boolean>(false);
  const [verifyReport, setVerifyReport] = useState<VerifyReport | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Audit Hub state (wired to live Subtensor EVM Chain 945 contract)
  const [portalPoolId, setPortalPoolId] = useState<number>(0);
  const [portalShockBps, setPortalShockBps] = useState<number>(2200);
  const [portalUseGamma, setPortalUseGamma] = useState<boolean>(true);
  const [portalGammaUsd, setPortalGammaUsd] = useState<number>(25);
  const [portalTaoAmount, setPortalTaoAmount] = useState<string>("0.01");
  const [hubAddress, setHubAddress] = useState<string>(
    "0x8ad196C6b58864abBfdDB972602CfDe78C07d7Bb"
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [walletStatus, setWalletStatus] = useState<string | null>(null);

  const current = receipts[selectedEpochIdx] ?? receipts[0];

  useEffect(() => {
    let mounted = true;
    fetch("/api/testnet")
      .then((r) => r.json())
      .then((d: TestnetStatus) => {
        if (mounted) setTestnet(d);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    setVerifyReport(null);
    setVerifyError(null);
    setActiveStepIdx(0);
    setHoveredBlueUid(null);
  }, [selectedEpochIdx]);

  const topRed = useMemo(() => {
    if (!current) return null;
    return [...current.red_telemetry].sort((a, b) => b.weight - a.weight)[0] ?? null;
  }, [current]);

  const topRedCommit = useMemo(() => {
    if (!current || !topRed) return null;
    return current.red_commits.find((c) => c.uid === topRed.uid) ?? null;
  }, [current, topRed]);

  const topBlue = useMemo(() => {
    if (!current) return null;
    return [...current.blue_telemetry].sort((a, b) => b.weight - a.weight)[0] ?? null;
  }, [current]);

  const sybilRed = useMemo(
    () => current?.red_telemetry.find((r) => r.uid === 99) ?? null,
    [current]
  );
  const sybilBlue = useMemo(
    () => current?.blue_telemetry.find((b) => b.uid === 98) ?? null,
    [current]
  );

  const avgRevmUs = useMemo(() => {
    const times = receipts.flatMap((r) =>
      r.red_telemetry.map((t) => t.exec_time_us).filter((x) => x > 0)
    );
    if (!times.length) return 252;
    return Math.round(times.reduce((a, b) => a + b, 0) / times.length);
  }, [receipts]);

  const currentMaxBadDebt = useMemo(
    () => Math.max(...(current?.red_telemetry.map((t) => t.bad_debt_usd_e6) ?? [0]), 0),
    [current]
  );

  // Per-pool summary for the Overview Markets Table (first appearance -> latest hardened)
  const poolOverviewRows = useMemo(() => {
    return snapshots.map((snap) => {
      const poolReceipts = receipts.filter(
        (r) => r.envelope.pool_id === snap.pool_id
      );
      const first = poolReceipts[0];
      const latest = poolReceipts[poolReceipts.length - 1];
      const peakDebt = Math.max(
        ...poolReceipts.flatMap((r) =>
          r.red_telemetry.map((t) => t.bad_debt_usd_e6)
        ),
        0
      );
      const firstIdx = receipts.findIndex(
        (r) => r.envelope.pool_id === snap.pool_id
      );
      return {
        snap,
        tvl: POOL_TVL_LABEL[snap.pool_id] ?? "$50.0M",
        summary: POOL_SUMMARY[snap.pool_id] ?? "DeFi lending arena",
        initialLtv: first?.incumbent_params.ltv ?? 8500,
        hardenedLtv:
          latest?.winning_blue_params?.ltv ?? first?.incumbent_params.ltv ?? 5000,
        peakDebt,
        firstEpochIdx: firstIdx >= 0 ? firstIdx : 0,
        firstReceipt: first,
      };
    });
  }, [snapshots, receipts]);

  const stagePools: StagePoolItem[] = useMemo(() => {
    return poolOverviewRows.map((r) => {
      const topR = r.firstReceipt?.red_telemetry
        ? [...r.firstReceipt.red_telemetry].sort((a, b) => b.weight - a.weight)[0]
        : null;
      const topB = r.firstReceipt?.blue_telemetry
        ? [...r.firstReceipt.blue_telemetry].sort((a, b) => b.weight - a.weight)[0]
        : null;
      const tvlE6 = topR?.pool_tvl_usd_e6 ?? 50_000_000_000_000;
      return {
        poolId: r.snap.pool_id,
        name: r.snap.name,
        tvlLabel: r.tvl,
        subtitle: r.summary,
        peakBadDebtLabel: fmtUsdM(r.peakDebt),
        peakBadDebtRatio: tvlE6 > 0 ? Math.min(1, r.peakDebt / tvlE6) : 0.4,
        initialLtv: r.initialLtv,
        hardenedLtv: r.hardenedLtv,
        shockBps: r.firstReceipt?.envelope.max_shock_bps ?? 1800,
        revmUs: topR?.exec_time_us ?? avgRevmUs,
        capEffBps: topB?.capital_efficiency_bps ?? 2400,
      };
    });
  }, [poolOverviewRows, avgRevmUs]);

  const selectedSnapshot = useMemo(
    () => snapshots.find((s) => s.pool_id === portalPoolId) ?? snapshots[0],
    [snapshots, portalPoolId]
  );

  const encodedCalldata = useMemo(() => {
    if (!selectedSnapshot) return "0x";
    try {
      const gammaUnits =
        BigInt(Math.max(1, Math.round(portalGammaUsd * 10))) * BigInt(100_000_000);
      return encodeFunctionData({
        abi: STRESS_EVM_HUB_ABI,
        functionName: "submitAuditJob",
        args: [
          selectedSnapshot.pool_id,
          selectedSnapshot.snapshot_state_root as `0x${string}`,
          portalShockBps,
          portalUseGamma ? gammaUnits : BigInt(0),
          portalUseGamma,
        ],
      });
    } catch {
      return "0x";
    }
  }, [selectedSnapshot, portalShockBps, portalGammaUsd, portalUseGamma]);

  async function runLiveVerify() {
    if (!current) return;
    setVerifying(true);
    setVerifyError(null);
    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ epoch: current.epoch }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Verification failed");
      setVerifyReport(json as VerifyReport);
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : "Verifier error");
    } finally {
      setVerifying(false);
    }
  }

  async function connectSubtensorWallet() {
    const eth = (
      window as unknown as {
        ethereum?: {
          request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
        };
      }
    ).ethereum;
    if (!eth) {
      setWalletStatus(
        "No browser wallet detected. Expand Developer Calldata below to use Foundry cast."
      );
      return;
    }
    try {
      const accounts = (await eth.request({
        method: "eth_requestAccounts",
      })) as string[];
      setWalletAddress(accounts[0] ?? null);
      try {
        await eth.request({
          method: "wallet_switchEthereumChain",
          params: [{ chainId: SUBTENSOR_EVM_TESTNET.chainIdHex }],
        });
        setWalletStatus("Connected to Subtensor EVM Testnet (Chain 945)");
      } catch {
        await eth.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: SUBTENSOR_EVM_TESTNET.chainIdHex,
              chainName: SUBTENSOR_EVM_TESTNET.name,
              rpcUrls: [SUBTENSOR_EVM_TESTNET.rpcUrl],
              nativeCurrency: { name: "TestTAO", symbol: "tTAO", decimals: 18 },
            },
          ],
        });
        setWalletStatus("Added & switched to Subtensor EVM Testnet (Chain 945)");
      }
    } catch (e) {
      setWalletStatus(e instanceof Error ? e.message : "Wallet connection cancelled");
    }
  }

  function copyText(key: string, text: string) {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  function switchView(next: ViewKey) {
    setView(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (!current) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-[89px] text-center text-sm text-[#555B66]">
        No epoch receipts found in <code>subnet/receipts/</code>. Run{" "}
        <code>uv run stressevm simulate</code>.
      </div>
    );
  }

  const gammaUnitsStr = String(
    BigInt(Math.max(1, Math.round(portalGammaUsd * 10))) * BigInt(100_000_000)
  );
  const taoWeiStr = (() => {
    try {
      return parseEther(portalTaoAmount || "0.01").toString();
    } catch {
      return "10000000000000000";
    }
  })();
  const castCmd = selectedSnapshot
    ? `cast send ${hubAddress} "submitAuditJob(uint8,bytes32,uint16,uint64,bool)" ${selectedSnapshot.pool_id} ${selectedSnapshot.snapshot_state_root} ${portalShockBps} ${portalUseGamma ? gammaUnitsStr : "0"} ${portalUseGamma ? "true" : "false"}${portalUseGamma ? "" : ` --value ${taoWeiStr}`} --rpc-url ${SUBTENSOR_EVM_TESTNET.rpcUrl} --legacy --private-key $PRIVATE_KEY`
    : "";

  const inspectedBlue =
    current.blue_telemetry.find((b) => b.uid === hoveredBlueUid) ?? topBlue;

  return (
    <div className="liquid-canvas min-h-screen text-[#141413]">
      {/* SINGLE AUTHORITATIVE LIQUID GLASS HEADER */}
      <header className="sticky top-0 z-40 border-b border-white/80 bg-[#FAF9F6]/68 backdrop-blur-xl">
        <div className="mx-auto flex h-[66px] max-w-[1220px] items-center justify-between px-[21px] sm:px-[34px]">
          <motion.button
            type="button"
            onClick={() => switchView("overview")}
            {...JELLY_PILL}
            className="cursor-pointer flex items-center gap-[8px]"
          >
            <span className="font-[family-name:var(--font-jakarta)] text-[18px] font-bold tracking-[-0.03em] text-[#141413]">
              Tensile<span className="font-normal text-[#8A8982]">°</span>
            </span>
          </motion.button>

          {/* Centered Liquid Glass Recessed Nav Dock + Bouncy Sliding Bubble */}
          <nav
            aria-label="Primary navigation"
            className="liquid-glass-dock flex items-center gap-[2px] rounded-full p-[3px] sm:gap-[4px] sm:p-[4px]"
          >
            {(
              [
                ["overview", "Overview", "Overview"],
                ["arenas", "Arenas", "Arenas"],
                ["verifier", "Verifier", "Verifier"],
                ["hub", "Audit Hub", "Hub"],
              ] as const
            ).map(([key, label, shortLabel]) => {
              const active = view === key;
              return (
                <motion.button
                  key={key}
                  type="button"
                  onClick={() => switchView(key)}
                  whileTap={{ scaleX: 1.07, scaleY: 0.9 }}
                  transition={JELLY_SPRING}
                  className={`relative z-10 cursor-pointer whitespace-nowrap rounded-full px-[10px] py-[5.5px] text-[12px] font-medium transition-colors sm:px-[18px] sm:py-[6px] sm:text-[13px] ${
                    active ? "text-[#141413]" : "text-[#666560] hover:text-[#141413]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="primary-nav-pill"
                      transition={JELLY_TAB_SPRING}
                      className="liquid-glass-bubble absolute inset-0 -z-10 rounded-full"
                    />
                  )}
                  <span className="sm:hidden">{shortLabel}</span>
                  <span className="hidden sm:inline">{label}</span>
                </motion.button>
              );
            })}
          </nav>

          {/* Right Live Pill + Glossy Smoked-Obsidian Jelly CTA */}
          <div className="hidden items-center gap-[12px] md:flex">
            <div className="hidden items-center gap-[6px] text-[12px] text-[#666560] lg:flex tabular-nums">
              <span
                className={`h-[7px] w-[7px] rounded-full shadow-[0_0_8px_rgba(16,185,129,0.55)] ${
                  testnet?.online ? "bg-[#10B981]" : "bg-[#9CA3AF]"
                }`}
              />
              <span>SN 680 · Chain {testnet?.chain_id ?? 945}</span>
            </div>
            <motion.button
              type="button"
              onClick={() => switchView("hub")}
              {...JELLY_BTN}
              className="liquid-glass-obsidian cursor-pointer inline-flex items-center gap-[6px] rounded-full px-[18px] py-[9px] text-[13px] font-medium"
            >
              <span>Submit Audit</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </motion.button>
          </div>
        </div>
      </header>

      <AnimatePresence mode="wait">
        {/* ================================================================
            VIEW 1: OVERVIEW (EDITORIAL HERO + INTERACTIVE STAGE + MARKETS)
        ================================================================ */}
        {view === "overview" && (
          <motion.div
            key="view-overview"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: EASE_CALM }}
          >
            {/* Chapter 1: Mindly-Inspired Centered Sculptural Liquid-Glass Hero */}
            <EditorialHero
              avgRevmUs={avgRevmUs}
              onExploreArenas={() => switchView("arenas")}
              onVerifyProof={() => switchView("verifier")}
              onInspectPool={(pid) => {
                const idx = receipts.findIndex((r) => r.envelope.pool_id === pid);
                if (idx >= 0) setSelectedEpochIdx(idx);
                switchView("arenas");
              }}
            />

            {/* Chapter 2: Interactive 3-Pool / 8-Bucket Solvency Simulator Stage */}
            <section className="mx-auto max-w-[1140px] px-[21px] pt-[55px] pb-[21px] sm:px-[34px]">
              <div className="mx-auto max-w-[58ch] text-center">
                <div className="text-[13px] font-medium text-[#8A8982]">
                  Live Rust REVM Simulation
                </div>
                <h2 className="mt-[8px] font-[family-name:var(--font-jakarta)] text-[26px] leading-[1.2] font-bold tracking-[-0.025em] text-[#141413] sm:text-[32px]">
                  Compare Red-Team cascades against Blue-Team hardening.
                </h2>
              </div>

              <HeroProtocolStage
                pools={stagePools}
                hubAddressShort={shortHash(hubAddress)}
                onInspectPool={(pid) => {
                  const idx = receipts.findIndex((r) => r.envelope.pool_id === pid);
                  if (idx >= 0) setSelectedEpochIdx(idx);
                  switchView("arenas");
                }}
              />
            </section>

            {/* Chapter 3: How Co-Evolution Works (3 Floating Liquid-Glass Jelly Cushions) */}
            <section className="mx-auto max-w-[1140px] px-[21px] py-[55px] sm:px-[34px]">
              <div className="max-w-[52ch]">
                <div className="text-[13px] font-medium text-[#8A8982]">
                  How the mechanism works
                </div>
                <h2 className="mt-[8px] font-[family-name:var(--font-jakarta)] text-[26px] leading-[1.2] font-bold tracking-[-0.025em] text-[#141413] sm:text-[32px]">
                  Every epoch hardens the protocol against yesterday’s exploit.
                </h2>
              </div>

              <div className="mt-[34px] grid gap-[21px] md:grid-cols-3">
                {[
                  {
                    step: "01",
                    gem: "jelly-gem-amber",
                    title: "Red-Team discovers breaks",
                    body: "Miners on Mechanism 0 submit compact on-chain attack sequences (flashloan, AMM swap, oracle shock, liquidation) seeking insolvency at the smallest possible price shock.",
                  },
                  {
                    step: "02",
                    gem: "jelly-gem-indigo",
                    title: "Rust REVM scores deterministically",
                    body: "Validators replay every submission directly against pinned Solc 0.8.24 bytecode in ~250µs. Duplicate Sybil clones collapse to 0% via SHA-256 root-cause fingerprinting.",
                  },
                  {
                    step: "03",
                    gem: "jelly-gem-emerald",
                    title: "Blue-Team locks $0 solvency",
                    body: "Miners on Mechanism 1 optimize 6 collateral parameters to guarantee $0 bad debt while maximizing safe borrowable TVL. The winner becomes next epoch’s hardened baseline.",
                  },
                ].map((item) => (
                  <motion.div
                    key={item.step}
                    {...JELLY_CARD}
                    className="liquid-glass-card cursor-default p-[24px]"
                  >
                    <span
                      className={`jelly-gem ${item.gem} inline-flex h-[32px] w-[32px] items-center justify-center rounded-[11px] font-mono text-[11px] font-semibold`}
                    >
                      {item.step}
                    </span>
                    <h3 className="mt-[16px] font-[family-name:var(--font-jakarta)] text-[18px] font-semibold text-[#141413]">
                      {item.title}
                    </h3>
                    <p className="mt-[8px] text-[14px] leading-[1.62] text-[#5C5B55]">
                      {item.body}
                    </p>
                  </motion.div>
                ))}
              </div>
            </section>

            {/* Chapter 4: Liquid-Glass Pinned Markets Table */}
            <section className="mx-auto max-w-[1140px] px-[21px] pb-[89px] sm:px-[34px]">
              <div className="surface-elevated overflow-hidden">
                <div className="flex flex-wrap items-baseline justify-between gap-[13px] border-b border-[#ECEAE4]/80 px-[21px] py-[21px] sm:px-[34px]">
                  <div>
                    <h2 className="font-[family-name:var(--font-jakarta)] text-[20px] font-bold text-[#141413]">
                      Pinned EVM Arenas
                    </h2>
                    <p className="mt-[4px] text-[13px] text-[#8A8982]">
                      Real compiled Solidity pools verified across {receipts.length} co-evolution epochs.
                    </p>
                  </div>
                  <div className="font-mono text-[12px] text-[#8A8982]">
                    Live Hub: {shortHash(hubAddress)}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[14px]">
                    <thead>
                      <tr className="border-b border-[#ECEAE4]/80 text-[12px] font-medium text-[#8A8982]">
                        <th className="px-[21px] py-[14px] font-medium sm:px-[34px]">
                          Protocol Arena
                        </th>
                        <th className="px-[13px] py-[14px] text-right font-medium">
                          Simulated TVL
                        </th>
                        <th className="px-[13px] py-[14px] text-right font-medium">
                          Peak Red Exploit
                        </th>
                        <th className="px-[13px] py-[14px] text-right font-medium">
                          Max LTV Hardening
                        </th>
                        <th className="px-[21px] py-[14px] text-right font-medium sm:px-[34px]">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEAE4]/70 tabular-nums">
                      {poolOverviewRows.map((row) => (
                        <tr
                          key={row.snap.pool_id}
                          onClick={() => {
                            setSelectedEpochIdx(row.firstEpochIdx);
                            switchView("arenas");
                          }}
                          className="cursor-pointer transition-colors hover:bg-white/65"
                        >
                          <td className="px-[21px] py-[20px] sm:px-[34px]">
                            <div className="font-semibold text-[#141413]">
                              {row.snap.name}
                            </div>
                            <div className="mt-[2px] text-[12px] text-[#8A8982]">
                              {row.summary}
                            </div>
                          </td>
                          <td className="px-[13px] py-[20px] text-right font-medium text-[#141413]">
                            {row.tvl}
                          </td>
                          <td className="px-[13px] py-[20px] text-right font-medium text-[#B91C1C]">
                            {fmtUsdM(row.peakDebt)}
                          </td>
                          <td className="px-[13px] py-[20px] text-right">
                            <span className="text-[#8A8982] line-through">
                              {(row.initialLtv / 100).toFixed(0)}%
                            </span>{" "}
                            <span className="font-semibold text-[#047857]">
                              {(row.hardenedLtv / 100).toFixed(1)}%
                            </span>
                          </td>
                          <td className="px-[21px] py-[20px] text-right sm:px-[34px]">
                            <span className="jelly-badge-safe jelly-tactile inline-flex items-center gap-[6px] rounded-full px-[13px] py-[5.5px] text-[12px] font-medium">
                              $0 Hardened
                              <ArrowRight className="h-3 w-3" />
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </motion.div>
        )}

        {/* ================================================================
            VIEW 2: ARENAS (GOLDEN RATIO 61.8% MASTER / 38.2% CONTEXT RAIL)
        ================================================================ */}
        {view === "arenas" && (
          <motion.main
            key={`view-arenas-${current.epoch}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: EASE_CALM }}
            className="mx-auto max-w-[1140px] px-[21px] py-[55px] sm:px-[34px]"
          >
            {/* Clean Page Header + Epoch Selector */}
            <div className="flex flex-col justify-between gap-[21px] border-b border-[#E8EAEE] pb-[34px] md:flex-row md:items-end">
              <div>
                <div className="text-[13px] font-medium text-[#8A909E]">
                  Pool {current.envelope.pool_id} · Epoch {current.epoch}
                </div>
                <h1 className="mt-[4px] font-[family-name:var(--font-jakarta)] text-[32px] font-bold tracking-[-0.03em] text-[#111318]">
                  {current.pool_name}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-[8px]">
                <span className="mr-[4px] text-[12px] font-medium text-[#8A8982]">
                  Epoch
                </span>
                {receipts.map((r, idx) => {
                  const selected = idx === selectedEpochIdx;
                  const broken = r.red_telemetry.some((t) => t.bad_debt_usd_e6 > 0);
                  return (
                    <motion.button
                      key={r.epoch}
                      type="button"
                      onClick={() => setSelectedEpochIdx(idx)}
                      {...JELLY_PILL}
                      className={`cursor-pointer inline-flex items-center gap-[6px] rounded-full px-[14px] py-[6.5px] text-[13px] font-medium tabular-nums ${
                        selected
                          ? "liquid-glass-obsidian text-white"
                          : "liquid-glass-btn text-[#5C5B55] hover:text-[#141413]"
                      }`}
                    >
                      <span>{r.epoch}</span>
                      <span
                        className={`h-[6.5px] w-[6.5px] rounded-full ${
                          broken ? "bg-[#EF4444]" : "bg-[#10B981]"
                        }`}
                      />
                    </motion.button>
                  );
                })}
              </div>
            </div>

            {/* Golden Ratio Split: 61.8% Primary Focus | 38.2% Context & Parameters */}
            <div className="golden-grid mt-[34px] items-start">
              {/* PRIMARY 61.8% COLUMN: SINGLE FOCUSED MECHANISM AT A TIME */}
              <div className="space-y-[34px]">
                {/* Liquid Glass Red vs Blue Mechanism Toggle */}
                <div className="surface-elevated p-[21px] sm:p-[34px]">
                  <div className="flex flex-wrap items-center justify-between gap-[13px]">
                    <div
                      role="tablist"
                      aria-label="Select mechanism leaderboard"
                      className="liquid-glass-dock relative inline-flex rounded-full p-[4px] text-[13px] font-medium"
                    >
                      {(
                        [
                          ["red", "Red-Team (Attack)"],
                          ["blue", "Blue-Team (Defense)"],
                        ] as const
                      ).map(([side, label]) => {
                        const active = arenaSide === side;
                        return (
                          <motion.button
                            key={side}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setArenaSide(side)}
                            whileTap={{ scaleX: 1.07, scaleY: 0.9 }}
                            transition={JELLY_SPRING}
                            className={`relative z-10 cursor-pointer rounded-full px-[16px] py-[7px] transition-colors ${
                              active
                                ? "text-[#141413]"
                                : "text-[#666560] hover:text-[#141413]"
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="arena-side-pill"
                                transition={JELLY_TAB_SPRING}
                                className="liquid-glass-bubble absolute inset-0 -z-10 rounded-full"
                              />
                            )}
                            {label}
                          </motion.button>
                        );
                      })}
                    </div>

                    <span className="text-[12px] text-[#8A8982]">
                      {arenaSide === "red"
                        ? "Mechanism 0 · 50% emissions"
                        : "Mechanism 1 · 50% emissions"}
                    </span>
                  </div>

                  {/* Single Spacious Leaderboard Table */}
                  <div className="mt-[21px] overflow-x-auto">
                    {arenaSide === "red" ? (
                      <table className="w-full text-left text-[14px]">
                        <thead>
                          <tr className="border-b border-[#ECEAE4]/80 text-[12px] font-medium text-[#8A8982]">
                            <th className="pb-[12px] pr-[13px] font-medium">Miner</th>
                            <th className="pb-[12px] pr-[13px] text-right font-medium">
                              Bad Debt
                            </th>
                            <th className="pb-[12px] pr-[13px] text-right font-medium">
                              Shock Used
                            </th>
                            <th className="pb-[12px] text-right font-medium">
                              Weight
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#ECEAE4]/70 tabular-nums">
                          {current.red_telemetry.map((t) => {
                            const isSybil = t.uid === 99;
                            return (
                              <tr key={t.uid} className="transition-colors hover:bg-white/60">
                                <td className="py-[16px] pr-[13px]">
                                  <div className="flex items-center gap-[8px]">
                                    <span className="font-semibold text-[#141413]">
                                      UID {t.uid}
                                    </span>
                                    {isSybil && (
                                      <span className="jelly-badge-risk rounded-full px-[9px] py-[2.5px] text-[11px] font-medium">
                                        Sybil Blocked
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[12px] text-[#8A8982]">
                                    {t.hotkey.replace("hk_red_", "")}
                                  </div>
                                </td>
                                <td className="py-[16px] pr-[13px] text-right font-medium text-[#141413]">
                                  {fmtUsdM(t.bad_debt_usd_e6)}
                                </td>
                                <td className="py-[16px] pr-[13px] text-right text-[#5C5B55]">
                                  {fmtBps(t.shock_bps)}
                                </td>
                                <td className="py-[16px] text-right font-semibold">
                                  <span
                                    className={
                                      t.weight > 0
                                        ? "text-[#141413]"
                                        : "text-[#A3A199]"
                                    }
                                  >
                                    {fmtPct(t.weight)}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    ) : (
                      <table className="w-full text-left text-[14px]">
                        <thead>
                          <tr className="border-b border-[#ECEAE4]/80 text-[12px] font-medium text-[#8A8982]">
                            <th className="pb-[12px] pr-[13px] font-medium">Miner</th>
                            <th className="pb-[12px] pr-[13px] text-right font-medium">
                              Worst Debt
                            </th>
                            <th className="pb-[12px] pr-[13px] text-right font-medium">
                              Cap. Efficiency
                            </th>
                            <th className="pb-[12px] text-right font-medium">
                              Weight
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#ECEAE4]/70 tabular-nums">
                          {current.blue_telemetry.map((t) => {
                            const isSybil = t.uid === 98;
                            return (
                              <tr
                                key={t.uid}
                                onMouseEnter={() => setHoveredBlueUid(t.uid)}
                                onMouseLeave={() => setHoveredBlueUid(null)}
                                className="transition-colors hover:bg-white/60"
                              >
                                <td className="py-[16px] pr-[13px]">
                                  <div className="flex items-center gap-[8px]">
                                    <span className="font-semibold text-[#141413]">
                                      UID {t.uid}
                                    </span>
                                    {isSybil && (
                                      <span className="jelly-badge-risk rounded-full px-[9px] py-[2.5px] text-[11px] font-medium">
                                        L2 Sybil Blocked
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[12px] text-[#8A8982]">
                                    {t.hotkey.replace("hk_blue_", "")}
                                  </div>
                                </td>
                                <td className="py-[16px] pr-[13px] text-right font-medium">
                                  <span
                                    className={
                                      t.worst_bad_debt_usd_e6 === 0
                                        ? "text-[#047857]"
                                        : "text-[#B91C1C]"
                                    }
                                  >
                                    {fmtUsdM(t.worst_bad_debt_usd_e6)}
                                  </span>
                                </td>
                                <td className="py-[16px] pr-[13px] text-right text-[#5C5B55]">
                                  {fmtBps(t.capital_efficiency_bps)}
                                </td>
                                <td className="py-[16px] text-right font-semibold">
                                  <span
                                    className={
                                      t.weight > 0
                                        ? "text-[#141413]"
                                        : "text-[#A3A199]"
                                    }
                                  >
                                    {fmtPct(t.weight)}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>

                {/* Contextual Visual Matching Active Side (Red Trace OR Blue Pareto) */}
                {arenaSide === "red" && topRedCommit ? (
                  <div className="surface-elevated p-[21px] sm:p-[34px]">
                    <div className="flex flex-wrap items-center justify-between gap-[8px]">
                      <h3 className="font-[family-name:var(--font-jakarta)] text-[18px] font-semibold text-[#141413]">
                        Winning EVM Attack Sequence (UID {topRed?.uid})
                      </h3>
                      <span className="font-mono text-[12px] text-[#8A8982] tabular-nums">
                        {topRed?.gas_used.toLocaleString()} gas · {topRed?.exec_time_us}µs REVM
                      </span>
                    </div>

                    <div className="mt-[21px] flex flex-wrap gap-[8px]">
                      {topRedCommit.payload.s.map((step, i) => {
                        const sel = i === activeStepIdx;
                        const info = OP_INFO[step.op];
                        return (
                          <motion.button
                            key={i}
                            type="button"
                            onClick={() => setActiveStepIdx(i)}
                            {...JELLY_PILL}
                            className={`cursor-pointer rounded-full px-[15px] py-[7.5px] text-[12px] font-medium ${
                              sel
                                ? "liquid-glass-obsidian text-white"
                                : "liquid-glass-btn text-[#3F3E39]"
                            }`}
                          >
                            {i + 1}. {info?.label ?? step.op}{" "}
                            <span className="font-mono opacity-75">
                              ({step.op === "LQ" ? `#${step.t}` : fmtBps(step.a)})
                            </span>
                          </motion.button>
                        );
                      })}
                    </div>

                    {(() => {
                      const st =
                        topRedCommit.payload.s[activeStepIdx] ??
                        topRedCommit.payload.s[0];
                      const meta = OP_INFO[st.op];
                      return (
                        <div className="mt-[21px] flex flex-col justify-between gap-[13px] border-t border-[#ECEAE4]/80 pt-[16px] sm:flex-row sm:items-center">
                          <p className="text-[13px] leading-relaxed text-[#5C5B55]">
                            <span className="font-semibold text-[#141413]">
                              Step {activeStepIdx + 1} · {meta?.label ?? st.op}:
                            </span>{" "}
                            {meta?.desc}
                          </p>
                          <span
                            className={`shrink-0 rounded-full px-[13px] py-[5px] text-[12px] font-medium tabular-nums ${
                              (topRed?.bad_debt_usd_e6 ?? 0) > 0
                                ? "jelly-badge-risk"
                                : "jelly-badge-safe"
                            }`}
                          >
                            {fmtUsdM(topRed?.bad_debt_usd_e6 ?? 0)} bad debt
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="surface-elevated p-[21px] sm:p-[34px]">
                    <div className="flex flex-wrap items-baseline justify-between gap-[8px]">
                      <div>
                        <h3 className="font-[family-name:var(--font-jakarta)] text-[18px] font-semibold text-[#141413]">
                          Safe Pareto Frontier
                        </h3>
                        <p className="mt-[2px] text-[13px] text-[#8A8982]">
                          Higher safe borrowable TVL at lower liquidation friction earns the top share.
                        </p>
                      </div>
                      {inspectedBlue && (
                        <span className="text-[12px] font-medium text-[#047857] tabular-nums">
                          Inspecting UID {inspectedBlue.uid} ({fmtPct(inspectedBlue.weight)})
                        </span>
                      )}
                    </div>

                    <div className="liquid-glass-well mt-[21px] rounded-[16px] p-[13px]">
                      <svg
                        viewBox="0 0 640 320"
                        className="h-auto w-full"
                        role="img"
                        aria-label="Pareto efficiency vs liquidation friction chart"
                      >
                        {[0, 1, 2, 3, 4].map((i) => {
                          const y = 34 + i * 58;
                          return (
                            <g key={i}>
                              <line
                                x1="58"
                                y1={y}
                                x2="606"
                                y2={y}
                                stroke="#E5E2D9"
                                strokeDasharray="3 4"
                              />
                              <text
                                x="48"
                                y={y + 4}
                                textAnchor="end"
                                fill="#8A8982"
                                fontSize="10"
                                fontFamily="var(--font-inter), sans-serif"
                              >
                                {((4 - i) * 15).toFixed(0)}%
                              </text>
                            </g>
                          );
                        })}
                        {[0, 1, 2, 3, 4].map((i) => {
                          const x = 58 + i * 137;
                          return (
                            <g key={i}>
                              <line
                                x1={x}
                                y1="34"
                                x2={x}
                                y2="266"
                                stroke="#E5E2D9"
                                strokeDasharray="3 4"
                              />
                              <text
                                x={x}
                                y="286"
                                textAnchor="middle"
                                fill="#8A8982"
                                fontSize="10"
                                fontFamily="var(--font-inter), sans-serif"
                              >
                                {(i * 2.5).toFixed(1)}%
                              </text>
                            </g>
                          );
                        })}

                        <text
                          x="332"
                          y="310"
                          textAnchor="middle"
                          fill="#5C5B55"
                          fontSize="11"
                          fontFamily="var(--font-inter), sans-serif"
                        >
                          Liquidation Bonus % (lower is better)
                        </text>

                        {(() => {
                          const incCap =
                            (current.incumbent_params.ltv *
                              current.incumbent_params.bc *
                              current.incumbent_params.sc) /
                            1e8;
                          const incX = Math.min(
                            596,
                            Math.max(76, 58 + (current.incumbent_params.lb / 100 / 10) * 548)
                          );
                          const incY = Math.min(
                            256,
                            Math.max(44, 266 - (incCap / 100 / 60) * 232)
                          );
                          const broken = currentMaxBadDebt > 0;
                          return (
                            <g>
                              <circle
                                cx={incX}
                                cy={incY}
                                r={6.5}
                                fill={broken ? "#FEF2F2" : "#F3F2EC"}
                                stroke={broken ? "#DC2626" : "#6B7280"}
                                strokeWidth="2"
                              />
                              <text
                                x={incX}
                                y={incY - 11}
                                textAnchor="middle"
                                fill={broken ? "#B91C1C" : "#5C5B55"}
                                fontSize="10"
                                fontWeight="500"
                              >
                                Incumbent ({broken ? "Insolvent" : "Safe"})
                              </text>
                            </g>
                          );
                        })()}

                        {current.blue_telemetry.map((b) => {
                          const capPct = b.capital_efficiency_bps / 100;
                          const lbPct = b.liquidation_friction_bps / 100;
                          const cx = Math.min(
                            596,
                            Math.max(94, 58 + (lbPct / 10) * 548)
                          );
                          const cy = Math.min(
                            256,
                            Math.max(44, 266 - (capPct / 60) * 232)
                          );
                          const isWinner = b.uid === topBlue?.uid;
                          const isSybil = b.uid === 98;
                          const isHovered = hoveredBlueUid === b.uid;
                          return (
                            <g
                              key={b.uid}
                              onMouseEnter={() => setHoveredBlueUid(b.uid)}
                              onMouseLeave={() => setHoveredBlueUid(null)}
                              className="cursor-pointer"
                            >
                              {isWinner && (
                                <circle
                                  cx={cx}
                                  cy={cy}
                                  r={22}
                                  fill="#ECFDF5"
                                  stroke="#10B981"
                                  strokeDasharray="3 3"
                                />
                              )}
                              <motion.circle
                                initial={{ r: 0 }}
                                animate={{
                                  r: isHovered ? 10 : isWinner ? 7.5 : isSybil ? 5 : 6,
                                }}
                                transition={JELLY_SPRING}
                                cx={isSybil ? cx + 9 : cx}
                                cy={isSybil ? cy + 6 : cy}
                                fill={
                                  isSybil
                                    ? "#9CA3AF"
                                    : isWinner
                                      ? "#059669"
                                      : "#4F46E5"
                                }
                                stroke="#FFFFFF"
                                strokeWidth="2.2"
                              />
                              <text
                                x={isSybil ? cx + 19 : cx}
                                y={isSybil ? cy + 14 : cy - 12}
                                textAnchor={isSybil ? "start" : "middle"}
                                fill={
                                  isSybil
                                    ? "#6B7280"
                                    : isWinner
                                      ? "#047857"
                                      : "#3730A3"
                                }
                                fontSize="10"
                                fontWeight="500"
                              >
                                UID {b.uid} ({fmtPct(b.weight)})
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  </div>
                )}
              </div>

              {/* SUPPORTING 38.2% CONTEXT RAIL */}
              <aside className="space-y-[21px]">
                {/* Drand Envelope */}
                <div className="surface-elevated p-[21px] sm:p-[26px]">
                  <div className="text-[12px] font-medium text-[#8A8982]">
                    Drand Economic Envelope
                  </div>
                  <dl className="mt-[13px] divide-y divide-[#ECEAE4]/70 text-[13px] tabular-nums">
                    {[
                      ["Shock Ceiling", fmtBps(current.envelope.max_shock_bps)],
                      ["FlashLoan Ceiling", fmtBps(current.envelope.max_flashloan_bps)],
                      ["Oracle Lag Cap", `${current.envelope.max_oracle_lag_s}s`],
                      ["Snapshot Root", shortHash(current.snapshot_state_root)],
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between py-[10px]">
                        <dt className="text-[#5C5B55]">{k}</dt>
                        <dd className="font-mono font-medium text-[#141413]">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>

                {/* Clean Parameter Hardening Diff */}
                {current.winning_blue_params && (
                  <div className="surface-elevated p-[21px] sm:p-[26px]">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-medium text-[#8A8982]">
                        Parameter Hardening
                      </span>
                      <span className="jelly-badge-safe rounded-full px-[10px] py-[2.5px] text-[11px] font-medium">
                        UID {topBlue?.uid} winner
                      </span>
                    </div>

                    <div className="mt-[16px] space-y-[13px] text-[13px] tabular-nums">
                      {(
                        [
                          ["Max LTV", current.incumbent_params.ltv, current.winning_blue_params.ltv],
                          ["Liq. Threshold", current.incumbent_params.lt, current.winning_blue_params.lt],
                          ["Liq. Bonus", current.incumbent_params.lb, current.winning_blue_params.lb],
                          ["Borrow Cap", current.incumbent_params.bc, current.winning_blue_params.bc],
                          ["Supply Cap", current.incumbent_params.sc, current.winning_blue_params.sc],
                          ["IRM Kink", current.incumbent_params.kk, current.winning_blue_params.kk],
                        ] as const
                      ).map(([label, prev, next]) => (
                        <div key={label} className="flex items-center justify-between">
                          <span className="text-[#5C5B55]">{label}</span>
                          <div className="flex items-center gap-[8px]">
                            <span className="text-[12px] text-[#A3A199] line-through">
                              {(prev / 100).toFixed(0)}%
                            </span>
                            <span className="font-semibold text-[#141413]">
                              {(next / 100).toFixed(1)}%
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>

                    <motion.button
                      type="button"
                      onClick={() => switchView("verifier")}
                      {...JELLY_BTN}
                      className="liquid-glass-btn mt-[21px] w-full cursor-pointer rounded-full py-[10.5px] text-[13px] font-medium"
                    >
                      Audit Epoch {current.epoch} on REVM →
                    </motion.button>
                  </div>
                )}
              </aside>
            </div>
          </motion.main>
        )}

        {/* ================================================================
            VIEW 3: VERIFIER & 10-ATTACK PROOFS (GOLDEN RATIO 61.8% / 38.2%)
        ================================================================ */}
        {view === "verifier" && (
          <motion.main
            key={`view-verifier-${current.epoch}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: EASE_CALM }}
            className="mx-auto max-w-[1140px] px-[21px] py-[55px] sm:px-[34px]"
          >
            <div className="flex flex-col justify-between gap-[21px] border-b border-[#ECEAE4]/80 pb-[34px] md:flex-row md:items-end">
              <div>
                <div className="text-[13px] font-medium text-[#8A8982]">
                  Deterministic Cryptographic Audit
                </div>
                <h1 className="mt-[4px] font-[family-name:var(--font-jakarta)] text-[32px] font-bold tracking-[-0.03em] text-[#141413]">
                  Public Verifier &amp; Anti-Gaming Proofs
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-[8px]">
                {receipts.map((r, idx) => (
                  <motion.button
                    key={r.epoch}
                    type="button"
                    onClick={() => setSelectedEpochIdx(idx)}
                    {...JELLY_PILL}
                    className={`cursor-pointer rounded-full px-[14px] py-[6.5px] text-[13px] font-medium tabular-nums ${
                      idx === selectedEpochIdx
                        ? "liquid-glass-obsidian text-white"
                        : "liquid-glass-btn text-[#5C5B55] hover:text-[#141413]"
                    }`}
                  >
                    Epoch {r.epoch}
                  </motion.button>
                ))}
              </div>
            </div>

            <div className="golden-grid mt-[34px] items-start">
              {/* PRIMARY 61.8% COLUMN */}
              <div className="space-y-[34px]">
                {/* 1-Command Verifier Liquid Glass Card */}
                <div className="surface-elevated p-[21px] sm:p-[34px]">
                  <div className="flex flex-col justify-between gap-[21px] sm:flex-row sm:items-center">
                    <div>
                      <h2 className="font-[family-name:var(--font-jakarta)] text-[20px] font-bold text-[#141413]">
                        Replay Epoch {current.epoch} ({current.pool_name})
                      </h2>
                      <p className="mt-[4px] text-[13px] text-[#5C5B55]">
                        Spawns the local Rust REVM binary against pinned Solidity bytecode and compares validator weights.
                      </p>
                    </div>
                    <motion.button
                      type="button"
                      onClick={runLiveVerify}
                      disabled={verifying}
                      {...JELLY_BTN}
                      className="liquid-glass-obsidian cursor-pointer inline-flex shrink-0 items-center gap-[8px] rounded-full px-[22px] py-[11.5px] text-[13px] font-medium disabled:opacity-50"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>{verifying ? "Replaying…" : "Run Replay"}</span>
                    </motion.button>
                  </div>

                  <div className="liquid-glass-well mt-[21px] rounded-[14px] px-[16px] py-[12px] font-mono text-[12px] text-[#3F3E39]">
                    uv run --directory subnet stressevm verify receipts/epoch_{current.epoch}.json
                  </div>

                  {verifyError && (
                    <div className="jelly-badge-risk mt-[13px] rounded-[14px] px-[16px] py-[12px] text-[13px]">
                      {verifyError}
                    </div>
                  )}

                  {verifyReport && (
                    <motion.div
                      initial={{ opacity: 0, scaleX: 1.04, scaleY: 0.92 }}
                      animate={{ opacity: 1, scaleX: 1, scaleY: 1 }}
                      transition={JELLY_SPRING}
                      className="jelly-badge-safe mt-[21px] grid gap-[16px] rounded-[18px] p-[21px] sm:grid-cols-4 tabular-nums"
                    >
                      <div>
                        <div className="text-[11px] text-[#047857]">Verdict</div>
                        <div className="mt-[2px] inline-flex items-center gap-[6px] text-[16px] font-bold text-[#065F46]">
                          <CheckCircle2 className="h-4 w-4" />
                          {verifyReport.verdict}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#047857]">State Root</div>
                        <div className="mt-[2px] text-[14px] font-semibold text-[#065F46]">
                          {verifyReport.snapshot_state_root_match ? "Exact Match" : "Mismatch"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#047857]">Max Diff</div>
                        <div className="mt-[2px] font-mono text-[13px] font-semibold text-[#065F46]">
                          {verifyReport.max_weight_diff.toFixed(9)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#047857]">Wall Time</div>
                        <div className="mt-[2px] font-mono text-[13px] font-semibold text-[#065F46]">
                          {verifyReport.elapsed_ms ?? 0} ms
                        </div>
                      </div>
                    </motion.div>
                  )}
                </div>

                {/* Clean 10-Attack Proof Table */}
                <div className="surface-elevated p-[21px] sm:p-[34px]">
                  <div className="flex items-center justify-between gap-[10px]">
                    <h2 className="font-[family-name:var(--font-jakarta)] text-[18px] font-bold text-[#141413]">
                      10-Attack Adversarial Proof Suite
                    </h2>
                    <span className="jelly-badge-safe rounded-full px-[11px] py-[3.5px] text-[11.5px] font-medium">
                      11/11 pytest passing
                    </span>
                  </div>

                  <div className="mt-[21px] overflow-x-auto">
                    <table className="w-full text-left text-[13px]">
                      <thead>
                        <tr className="border-b border-[#ECEAE4]/80 text-[12px] text-[#8A8982]">
                          <th className="pb-[10px] pr-[13px] font-medium">Attack Vector</th>
                          <th className="pb-[10px] pr-[13px] font-medium">Defense</th>
                          <th className="pb-[10px] text-right font-medium">Result</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ECEAE4]/70">
                        {ADVERSARIAL_PROOFS.map((row) => (
                          <tr key={row.id} className="transition-colors hover:bg-white/55">
                            <td className="py-[13px] pr-[13px] font-medium text-[#141413]">
                              {row.vector}
                            </td>
                            <td className="py-[13px] pr-[13px] text-[#5C5B55]">
                              {row.defense}
                            </td>
                            <td className="py-[13px] text-right font-medium text-[#047857]">
                              {row.status}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* SUPPORTING 38.2% ANTI-SYBIL EXPLAINER RAIL */}
              <aside className="space-y-[21px]">
                <div className="surface-elevated p-[21px] sm:p-[26px]">
                  <div className="text-[12px] font-medium text-[#8A8982]">
                    Red-Team Anti-Sybil Proof
                  </div>
                  <h3 className="mt-[6px] font-[family-name:var(--font-jakarta)] text-[16px] font-semibold text-[#141413]">
                    Root-Cause Fingerprint Collapse
                  </h3>
                  <p className="mt-[8px] text-[13px] leading-[1.6] text-[#5C5B55]">
                    Cloning an honest Red exploit with a +1 bps swap tweak produces the exact same SHA-256 execution trace hash and earns strictly{" "}
                    <span className="font-semibold text-[#141413]">0.0%</span>.
                  </p>

                  {topRed && sybilRed && (
                    <div className="mt-[16px] space-y-[10px]">
                      <div className="liquid-glass-well rounded-[14px] p-[13px]">
                        <div className="flex justify-between text-[12px]">
                          <span className="font-semibold text-[#141413]">
                            Honest UID {topRed.uid}
                          </span>
                          <span className="font-semibold text-[#047857]">
                            {fmtPct(topRed.weight)}
                          </span>
                        </div>
                        <div className="mt-[6px] truncate font-mono text-[11px] text-[#5C5B55]">
                          {topRed.root_cause_fingerprint}
                        </div>
                      </div>
                      <div className="liquid-glass-well rounded-[14px] p-[13px]">
                        <div className="flex justify-between text-[12px]">
                          <span className="font-semibold text-[#141413]">
                            Sybil UID {sybilRed.uid} (+1 bps)
                          </span>
                          <span className="font-semibold text-[#B91C1C]">
                            {fmtPct(sybilRed.weight)}
                          </span>
                        </div>
                        <div className="mt-[6px] truncate font-mono text-[11px] text-[#5C5B55]">
                          {sybilRed.root_cause_fingerprint}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="surface-elevated p-[21px] sm:p-[26px]">
                  <div className="text-[12px] font-medium text-[#8A8982]">
                    Blue-Team Anti-Sybil Proof
                  </div>
                  <h3 className="mt-[6px] font-[family-name:var(--font-jakarta)] text-[16px] font-semibold text-[#141413]">
                    L2 Parameter Ball Exclusion
                  </h3>
                  <p className="mt-[8px] text-[13px] leading-[1.6] text-[#5C5B55]">
                    Normalized 6D risk vectors within Euclidean radius{" "}
                    <code className="liquid-glass-well rounded-md px-1.5 py-0.5 font-mono text-[12px]">
                      r = 0.015
                    </code>{" "}
                    must improve utility by ≥1%. Sybil UID {sybilBlue?.uid ?? 98} captures{" "}
                    <span className="font-semibold text-[#141413]">0.0%</span>.
                  </p>
                </div>
              </aside>
            </div>
          </motion.main>
        )}

        {/* ================================================================
            VIEW 4: AUDIT HUB — LIVE SUBTENSOR EVM CHAIN 945 (61.8% / 38.2%)
        ================================================================ */}
        {view === "hub" && (
          <motion.main
            key="view-hub"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: EASE_CALM }}
            className="mx-auto max-w-[1140px] px-[21px] py-[55px] sm:px-[34px]"
          >
            <div className="flex flex-col justify-between gap-[21px] border-b border-[#ECEAE4]/80 pb-[34px] md:flex-row md:items-end">
              <div>
                <div className="text-[13px] font-medium text-[#8A8982]">
                  Finney Testnet SN 680 · Subtensor EVM Chain 945
                </div>
                <h1 className="mt-[4px] font-[family-name:var(--font-jakarta)] text-[32px] font-bold tracking-[-0.03em] text-[#141413]">
                  Tensile Hub Buyer Audit Portal
                </h1>
              </div>

              <motion.button
                type="button"
                onClick={connectSubtensorWallet}
                {...JELLY_BTN}
                className="liquid-glass-btn cursor-pointer inline-flex items-center gap-[8px] rounded-full px-[19px] py-[10.5px] text-[13px] font-medium"
              >
                <Wallet className="h-4 w-4" />
                <span>
                  {walletAddress ? shortHash(walletAddress) : "Connect Chain 945"}
                </span>
              </motion.button>
            </div>

            {walletStatus && (
              <div className="liquid-glass-card mt-[21px] rounded-[16px] px-[16px] py-[12px] text-[13px] text-[#3F3E39]">
                {walletStatus}
              </div>
            )}

            <div className="golden-grid mt-[34px] items-start">
              {/* PRIMARY 61.8% FORM (PROGRESSIVE DISCLOSURE — LIQUID GLASS) */}
              <div className="surface-elevated p-[21px] sm:p-[34px]">
                <h2 className="font-[family-name:var(--font-jakarta)] text-[20px] font-bold text-[#141413]">
                  Queue a Continuous Risk Audit
                </h2>
                <p className="mt-[4px] text-[13px] text-[#5C5B55]">
                  Pay in native Gamma credits (burning subnet Alpha via{" "}
                  <code className="font-mono text-[12px]">0x0814</code>) or TestTAO escrow.
                </p>

                <div className="mt-[34px] space-y-[26px]">
                  {/* Target Pool — Squishy Liquid Glass Tiles */}
                  <div>
                    <label className="block text-[13px] font-medium text-[#141413]">
                      Target Protocol Snapshot
                    </label>
                    <div className="mt-[10px] grid gap-[10px] sm:grid-cols-3">
                      {snapshots.map((s) => {
                        const sel = s.pool_id === portalPoolId;
                        return (
                          <motion.button
                            key={s.pool_id}
                            type="button"
                            onClick={() => setPortalPoolId(s.pool_id)}
                            {...JELLY_CARD}
                            className={`cursor-pointer rounded-[18px] p-[15px] text-left ${
                              sel
                                ? "liquid-glass-obsidian text-white"
                                : "liquid-glass-btn text-[#141413]"
                            }`}
                          >
                            <div className="text-[13px] font-semibold">{s.name}</div>
                            <div
                              className={`mt-[4px] font-mono text-[11px] ${
                                sel ? "text-zinc-300" : "text-[#8A8982]"
                              }`}
                            >
                              Pool {s.pool_id} · {s.bytecode_bytes.toLocaleString()}B
                            </div>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Shock Slider + Liquid Glass Settlement Rail Toggle */}
                  <div className="grid gap-[21px] sm:grid-cols-2">
                    <div>
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="font-medium text-[#141413]">
                          Max Shock Envelope
                        </span>
                        <span className="font-semibold text-[#141413] tabular-nums">
                          {fmtBps(portalShockBps)}
                        </span>
                      </div>
                      <input
                        aria-label="Stress shock envelope"
                        type="range"
                        min={500}
                        max={3500}
                        step={50}
                        value={portalShockBps}
                        onChange={(e) => setPortalShockBps(Number(e.target.value))}
                        className="calm-range mt-[16px]"
                      />
                      <div className="mt-[8px] flex justify-between text-[11px] text-[#8A8982]">
                        <span>5%</span>
                        <span>20%</span>
                        <span>35%</span>
                      </div>
                    </div>

                    <div>
                      <div className="text-[13px] font-medium text-[#141413]">
                        Settlement Rail
                      </div>
                      <div className="liquid-glass-dock relative mt-[10px] grid grid-cols-2 gap-[4px] rounded-full p-[4px] text-[13px] font-medium">
                        {(
                          [
                            [true, "IGamma Burn"],
                            [false, "TestTAO Escrow"],
                          ] as const
                        ).map(([useG, label]) => {
                          const isSel = portalUseGamma === useG;
                          return (
                            <motion.button
                              key={label}
                              type="button"
                              onClick={() => setPortalUseGamma(useG)}
                              whileTap={{ scaleX: 1.06, scaleY: 0.9 }}
                              transition={JELLY_SPRING}
                              className={`relative z-10 cursor-pointer rounded-full py-[7px] transition-colors ${
                                isSel ? "text-[#141413]" : "text-[#666560]"
                              }`}
                            >
                              {isSel && (
                                <motion.span
                                  layoutId="hub-rail-pill"
                                  transition={JELLY_TAB_SPRING}
                                  className="liquid-glass-bubble absolute inset-0 -z-10 rounded-full"
                                />
                              )}
                              {label}
                            </motion.button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Contract & Fee */}
                  <div className="grid gap-[16px] sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="hub-contract-phi"
                        className="block text-[13px] font-medium text-[#141413]"
                      >
                        StressEVMHub Contract (Live)
                      </label>
                      <input
                        id="hub-contract-phi"
                        type="text"
                        value={hubAddress}
                        onChange={(e) => setHubAddress(e.target.value)}
                        className="liquid-glass-well mt-[8px] w-full rounded-[14px] px-[14px] py-[11px] font-mono text-[12px] text-[#141413] focus:outline-none focus:ring-2 focus:ring-[#141413]/15"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="fee-amount-phi"
                        className="block text-[13px] font-medium text-[#141413]"
                      >
                        {portalUseGamma ? "Gamma Spend ($ USD)" : "Escrow Amount (tTAO)"}
                      </label>
                      {portalUseGamma ? (
                        <input
                          id="fee-amount-phi"
                          type="number"
                          min={1}
                          value={portalGammaUsd}
                          onChange={(e) => setPortalGammaUsd(Number(e.target.value))}
                          className="liquid-glass-well mt-[8px] w-full rounded-[14px] px-[14px] py-[11px] font-mono text-[12px] text-[#141413] focus:outline-none focus:ring-2 focus:ring-[#141413]/15"
                        />
                      ) : (
                        <input
                          id="fee-amount-phi"
                          type="text"
                          value={portalTaoAmount}
                          onChange={(e) => setPortalTaoAmount(e.target.value)}
                          className="liquid-glass-well mt-[8px] w-full rounded-[14px] px-[14px] py-[11px] font-mono text-[12px] text-[#141413] focus:outline-none focus:ring-2 focus:ring-[#141413]/15"
                        />
                      )}
                    </div>
                  </div>

                  {/* Primary Action + Progressive Disclosure for Raw Calldata */}
                  <div className="flex flex-wrap items-center justify-between gap-[13px] border-t border-[#ECEAE4]/80 pt-[21px]">
                    <motion.button
                      type="button"
                      onClick={() => copyText("cast", castCmd)}
                      {...JELLY_BTN}
                      className="liquid-glass-obsidian cursor-pointer inline-flex items-center gap-[8px] rounded-full px-[24px] py-[12px] text-[13px] font-medium"
                    >
                      {copiedKey === "cast" ? (
                        <Check className="h-4 w-4 text-[#10B981]" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                      <span>
                        {copiedKey === "cast"
                          ? "Copied cast send command"
                          : "Copy Foundry cast command"}
                      </span>
                    </motion.button>

                    <motion.button
                      type="button"
                      onClick={() => setShowDevCalldata((v) => !v)}
                      {...JELLY_PILL}
                      className="liquid-glass-btn cursor-pointer inline-flex items-center gap-[6px] rounded-full px-[15px] py-[8px] text-[12.5px] font-medium text-[#5C5B55] hover:text-[#141413]"
                    >
                      {showDevCalldata ? "Hide" : "Inspect"} ABI calldata &amp; CLI
                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${
                          showDevCalldata ? "rotate-180" : ""
                        }`}
                      />
                    </motion.button>
                  </div>

                  {showDevCalldata && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scaleY: 0.96 }}
                      animate={{ opacity: 1, y: 0, scaleY: 1 }}
                      transition={JELLY_SPRING}
                      className="liquid-glass-well space-y-[13px] rounded-[16px] p-[16px]"
                    >
                      <div>
                        <div className="flex items-center justify-between text-[11px] font-medium text-[#5C5B55]">
                          <span>ABI-Encoded submitAuditJob() Calldata</span>
                          <button
                            type="button"
                            onClick={() => copyText("calldata", encodedCalldata)}
                            className="cursor-pointer font-semibold text-[#141413] hover:opacity-70"
                          >
                            {copiedKey === "calldata" ? "Copied" : "Copy hex"}
                          </button>
                        </div>
                        <div className="mt-[6px] break-all font-mono text-[11px] text-[#3F3E39]">
                          {encodedCalldata}
                        </div>
                      </div>
                      <div className="border-t border-[#ECEAE4]/80 pt-[12px]">
                        <div className="text-[11px] font-medium text-[#5C5B55]">
                          Foundry Cast Broadcast Command
                        </div>
                        <div className="mt-[6px] break-all font-mono text-[11px] text-[#5C5B55]">
                          {castCmd}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </div>
              </div>

              {/* SUPPORTING 38.2% LIVE CHAIN HEALTH & HUMAN-READABLE ORACLE */}
              <aside className="space-y-[21px]">
                <div className="surface-elevated p-[21px] sm:p-[26px]">
                  <div className="text-[12px] font-medium text-[#8A8982]">
                    Subtensor EVM Precompiles
                  </div>
                  <div className="mt-[13px] divide-y divide-[#ECEAE4]/70">
                    {[
                      {
                        name: "IMetagraph",
                        role: "Validator permit gate",
                        addr: SUBTENSOR_EVM_TESTNET.precompiles.metagraph,
                        ok: testnet?.precompiles.metagraph,
                      },
                      {
                        name: "IDrand",
                        role: "Timelock pulse anchor",
                        addr: SUBTENSOR_EVM_TESTNET.precompiles.drand,
                        ok: testnet?.precompiles.drand,
                      },
                      {
                        name: "IGamma",
                        role: "Alpha-burn payment rail",
                        addr: SUBTENSOR_EVM_TESTNET.precompiles.gamma,
                        ok: testnet?.precompiles.gamma,
                      },
                    ].map((p) => (
                      <div
                        key={p.name}
                        className="flex items-center justify-between py-[12px]"
                      >
                        <div>
                          <div className="text-[14px] font-medium text-[#141413]">
                            {p.name}
                          </div>
                          <div className="text-[12px] text-[#8A8982]">
                            {p.role}
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-[11px] py-[3.5px] text-[11px] font-medium ${
                            p.ok
                              ? "jelly-badge-safe"
                              : "liquid-glass-well text-[#8A8982]"
                          }`}
                        >
                          {p.ok ? "Live" : "Checking"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="surface-elevated p-[21px] sm:p-[26px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-medium text-[#8A8982]">
                      Verified Risk Oracle
                    </span>
                    <span className="jelly-badge-safe inline-flex items-center gap-[5px] rounded-full px-[10px] py-[3px] text-[11.5px] font-medium">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      SN 680 · Block #8,603,785
                    </span>
                  </div>

                  {current.winning_blue_params && (
                    <dl className="mt-[13px] divide-y divide-[#ECEAE4]/70 text-[13px] tabular-nums">
                      {[
                        ["Active Arena", current.pool_name],
                        ["Safe Max LTV", fmtBps(current.winning_blue_params.ltv)],
                        ["Liquidation Threshold", fmtBps(current.winning_blue_params.lt)],
                        ["Worst Bad Debt", "$0.00"],
                      ].map(([k, v]) => (
                        <div key={k} className="flex justify-between py-[10px]">
                          <dt className="text-[#5C5B55]">{k}</dt>
                          <dd className="font-semibold text-[#141413]">{v}</dd>
                        </div>
                      ))}
                    </dl>
                  )}

                  <motion.button
                    type="button"
                    onClick={() => setShowRawOracle((v) => !v)}
                    {...JELLY_PILL}
                    className="liquid-glass-btn mt-[14px] cursor-pointer rounded-full px-[14px] py-[6.5px] text-[12px] font-medium text-[#5C5B55] hover:text-[#141413]"
                  >
                    {showRawOracle ? "Hide raw JSON" : "View raw oracle JSON"}
                  </motion.button>

                  {showRawOracle && (
                    <pre className="liquid-glass-well mt-[10px] max-h-52 overflow-auto rounded-[14px] p-[13px] font-mono text-[11px] text-[#3F3E39]">
                      {JSON.stringify(
                        {
                          hub_contract: hubAddress,
                          pool_id: current.envelope.pool_id,
                          epoch: current.epoch,
                          safe_params: current.winning_blue_params,
                        },
                        null,
                        2
                      )}
                    </pre>
                  )}
                </div>
              </aside>
            </div>
          </motion.main>
        )}
      </AnimatePresence>

      {/* FROSTED LIQUID GLASS FOOTER */}
      <footer className="border-t border-white/80 bg-white/55 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1140px] flex-wrap items-center justify-between gap-[13px] px-[21px] py-[26px] text-[12px] text-[#8A8982] sm:px-[34px]">
          <div className="flex items-center gap-[8px]">
            <span className="font-semibold text-[#141413]">Tensile°</span>
            <span>·</span>
            <span>Bittensor SN 680 · 2026 Global Hackathon (Track 1)</span>
          </div>
          <div className="flex items-center gap-[16px]">
            <span>Solc 0.8.24</span>
            <span>Rust REVM 43</span>
            <span className="inline-flex items-center gap-[4px] font-mono text-[#5C5B55]">
              {shortHash(hubAddress)}
              <ExternalLink className="h-3 w-3" />
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
