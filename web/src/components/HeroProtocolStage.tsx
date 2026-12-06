"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { AlertCircle, ShieldCheck } from "lucide-react";
import {
  JELLY_BTN,
  JELLY_CHART_SPRING,
  JELLY_PILL,
  JELLY_SPRING,
  JELLY_TAB_SPRING,
} from "@/lib/jelly";

export interface StagePoolItem {
  poolId: number;
  name: string;
  tvlLabel: string;
  subtitle: string;
  peakBadDebtLabel: string;
  peakBadDebtRatio: number; // 0..1
  initialLtv: number;
  hardenedLtv: number;
  shockBps: number;
  revmUs: number;
  capEffBps: number;
}

interface Props {
  pools: StagePoolItem[];
  hubAddressShort: string;
  onInspectPool: (poolId: number) => void;
}

// 8 borrower leverage buckets mirroring LendingPoolV3 / MorphoBlueIsoPool Position[8]
const LEVERAGE_LADDER = [0.99, 0.96, 0.93, 0.9, 0.86, 0.82, 0.75, 0.65];

export default function HeroProtocolStage({
  pools,
  hubAddressShort,
  onInspectPool,
}: Props) {
  const [selectedPoolId, setSelectedPoolId] = useState<number>(
    pools[2]?.poolId ?? pools[0]?.poolId ?? 0
  );
  const [mode, setMode] = useState<"attack" | "hardened">("hardened");

  const active = useMemo(
    () => pools.find((p) => p.poolId === selectedPoolId) ?? pools[0],
    [pools, selectedPoolId]
  );

  const isHardened = mode === "hardened";

  // Compute health margin height for each of the 8 EVM borrower buckets
  // Horizon line sits at y = 148 inside viewBox 0..920 x 0..242
  const HORIZON_Y = 148;
  const buckets = useMemo(() => {
    const severity = Math.min(1, Math.max(0.28, active.peakBadDebtRatio * 1.45));
    return LEVERAGE_LADDER.map((lev, idx) => {
      // Under Red Attack: high-leverage whale buckets breach below the $0 solvency horizon
      const attackDelta = (0.86 - lev * (0.85 + severity * 0.42)) * 220;
      const attackY = Math.max(46, Math.min(214, HORIZON_Y - attackDelta));

      // Under Blue Hardened: ALL 8 buckets remain comfortably solvent above HORIZON_Y
      const safeMargin = (1.14 - lev * 0.56) * 118 + (idx % 2 === 0 ? 4 : 0);
      const safeY = Math.max(38, Math.min(HORIZON_Y - 22, HORIZON_Y - safeMargin));

      const y = isHardened ? safeY : attackY;
      const insolvent = !isHardened && y > HORIZON_Y;
      return {
        idx,
        x: 92 + idx * 104,
        y,
        insolvent,
        levPct: Math.round(lev * 100),
      };
    });
  }, [active, isHardened]);

  // Smooth spline passing through the 8 bucket tips
  const splinePath = useMemo(() => {
    if (!buckets.length) return "";
    let d = `M ${buckets[0].x} ${buckets[0].y}`;
    for (let i = 0; i < buckets.length - 1; i++) {
      const p0 = buckets[i];
      const p1 = buckets[i + 1];
      const midX = (p0.x + p1.x) / 2;
      d += ` C ${midX} ${p0.y}, ${midX} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    return d;
  }, [buckets]);

  const areaPath = useMemo(() => {
    if (!buckets.length) return "";
    const first = buckets[0];
    const last = buckets[buckets.length - 1];
    return `${splinePath} L ${last.x} ${HORIZON_Y} L ${first.x} ${HORIZON_Y} Z`;
  }, [splinePath, buckets]);

  const strokeColor = isHardened ? "#059669" : "#DC2626";

  return (
    <div className="mx-auto mt-[42px] max-w-[1040px]">
      {/* Outer Thick Liquid Glass Bezel */}
      <div className="liquid-glass-bezel p-[9px]">
        <div className="liquid-glass-card overflow-hidden rounded-[24px]">
          {/* Stage Top Control Bar */}
          <div className="flex flex-col justify-between gap-[16px] border-b border-white/75 px-[21px] py-[18px] sm:flex-row sm:items-center sm:px-[34px]">
            {/* Real Solidity Pool Switcher (Liquid Glass Jelly Pills) */}
            <div className="flex flex-wrap items-center gap-[8px]">
              {pools.map((p) => {
                const sel = p.poolId === active.poolId;
                return (
                  <motion.button
                    key={p.poolId}
                    type="button"
                    onClick={() => setSelectedPoolId(p.poolId)}
                    {...JELLY_PILL}
                    className={`cursor-pointer rounded-full px-[15px] py-[7px] text-[12px] font-medium ${
                      sel
                        ? "liquid-glass-obsidian text-white"
                        : "liquid-glass-btn text-[#5C5B55] hover:text-[#141413]"
                    }`}
                  >
                    {p.name}{" "}
                    <span className={sel ? "text-zinc-300" : "text-[#8A8982]"}>
                      · {p.tvlLabel}
                    </span>
                  </motion.button>
                );
              })}
            </div>

            {/* Liquid Glass Recessed Toggle with Bouncy Sliding Droplet */}
            <div
              role="group"
              aria-label="Switch between Red-Team Exploit and Blue-Team Hardened state"
              className="liquid-glass-dock relative inline-flex self-start rounded-full p-[4px] text-[12px] font-medium sm:self-auto"
            >
              {(
                [
                  ["attack", "Red Exploit"],
                  ["hardened", "Blue Hardened ($0)"],
                ] as const
              ).map(([key, label]) => {
                const isSel = mode === key;
                return (
                  <motion.button
                    key={key}
                    type="button"
                    onClick={() => setMode(key)}
                    whileTap={{ scaleX: 1.07, scaleY: 0.9 }}
                    transition={JELLY_SPRING}
                    className={`relative z-10 cursor-pointer rounded-full px-[14px] py-[6px] transition-colors ${
                      isSel
                        ? "text-[#141413]"
                        : "text-[#666560] hover:text-[#141413]"
                    }`}
                  >
                    {isSel && (
                      <motion.span
                        layoutId="hero-stage-mode-pill"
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

          {/* Stage Centerpiece: Headline Metric + Interactive 8-Bucket Bouncy Solvency Horizon */}
          <div className="px-[21px] pt-[26px] pb-[21px] sm:px-[34px]">
            <div className="flex flex-wrap items-end justify-between gap-[16px]">
              <div>
                <div className="text-[12px] text-[#8A8982]">
                  {isHardened
                    ? `${active.name} · Blue-Team verified parameter state`
                    : `${active.name} · Red-Team cascade under ${(active.shockBps / 100).toFixed(1)}% shock`}
                </div>
                <div className="mt-[6px] flex items-baseline gap-[13px]">
                  <motion.span
                    key={`${active.poolId}-${mode}`}
                    initial={{ opacity: 0, y: 6, scaleX: 1.06, scaleY: 0.92 }}
                    animate={{ opacity: 1, y: 0, scaleX: 1, scaleY: 1 }}
                    transition={JELLY_SPRING}
                    className={`inline-block font-[family-name:var(--font-jakarta)] text-[34px] leading-none font-bold tracking-[-0.03em] tabular-nums sm:text-[42px] ${
                      isHardened ? "text-[#047857]" : "text-[#B91C1C]"
                    }`}
                  >
                    {isHardened ? "$0.00" : active.peakBadDebtLabel}
                  </motion.span>
                  <span className="text-[13px] text-[#8A8982]">
                    {isHardened ? "realized bad debt" : "protocol insolvency"}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-[10px]">
                <motion.span
                  key={mode}
                  initial={{ scaleX: 1.1, scaleY: 0.86 }}
                  animate={{ scaleX: 1, scaleY: 1 }}
                  transition={JELLY_SPRING}
                  className={`inline-flex items-center gap-[6px] rounded-full px-[13px] py-[6px] text-[12px] font-medium ${
                    isHardened ? "jelly-badge-safe" : "jelly-badge-risk"
                  }`}
                >
                  {isHardened ? (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5" />
                      All 8 Buckets Solvent
                    </>
                  ) : (
                    <>
                      <AlertCircle className="h-3.5 w-3.5" />
                      Whale Cascade Breached
                    </>
                  )}
                </motion.span>
                <motion.button
                  type="button"
                  onClick={() => onInspectPool(active.poolId)}
                  {...JELLY_BTN}
                  className="liquid-glass-btn cursor-pointer hidden rounded-full px-[15px] py-[6px] text-[12px] font-medium sm:inline-flex"
                >
                  Inspect Epoch →
                </motion.button>
              </div>
            </div>

            {/* Wide Recessed Liquid-Glass 8-Bucket Solvency Horizon */}
            <div className="liquid-glass-well mt-[21px] rounded-[18px] px-[10px] pt-[14px] pb-[10px]">
              <svg
                viewBox="0 0 920 242"
                className="h-[190px] w-full sm:h-[225px]"
                role="img"
                aria-label={`8-bucket EVM borrower solvency horizon for ${active.name}`}
              >
                <defs>
                  <linearGradient id="stageSafeFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10B981" stopOpacity="0.2" />
                    <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
                  </linearGradient>
                  <linearGradient id="stageRiskFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#EF4444" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="#EF4444" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {/* Quiet horizontal architectural guide lines */}
                {[44, 96, 200].map((y) => (
                  <line
                    key={y}
                    x1="36"
                    y1={y}
                    x2="884"
                    y2={y}
                    stroke="#E5E2D9"
                    strokeDasharray="3 5"
                  />
                ))}

                {/* $0 Solvency Horizon Axis */}
                <line
                  x1="36"
                  y1={HORIZON_Y}
                  x2="884"
                  y2={HORIZON_Y}
                  stroke="#C9C5B9"
                  strokeWidth="1.2"
                />
                <text
                  x="884"
                  y="24"
                  textAnchor="end"
                  fill="#8A8982"
                  fontSize="10"
                  fontFamily="var(--font-inter), sans-serif"
                >
                  Dashed axis = $0 Solvency Horizon · B0–B7 = 8 EVM borrower buckets
                </text>

                {/* Subtle shaded area */}
                <motion.path
                  initial={false}
                  animate={{ d: areaPath }}
                  transition={JELLY_CHART_SPRING}
                  fill={isHardened ? "url(#stageSafeFill)" : "url(#stageRiskFill)"}
                />

                {/* Bouncy Agar-Agar Vertical Stems for each of the 8 EVM borrower positions */}
                {buckets.map((b) => (
                  <g key={b.idx}>
                    <motion.line
                      initial={false}
                      animate={{ y2: b.y }}
                      transition={{
                        ...JELLY_CHART_SPRING,
                        delay: b.idx * 0.025,
                      }}
                      x1={b.x}
                      y1={HORIZON_Y}
                      x2={b.x}
                      stroke={b.insolvent ? "#EF4444" : "#10B981"}
                      strokeOpacity={b.insolvent ? 0.56 : 0.46}
                      strokeWidth="11"
                      strokeLinecap="round"
                    />
                    <text
                      x={b.x}
                      y="234"
                      textAnchor="middle"
                      fill="#8A8982"
                      fontSize="10"
                      fontFamily="var(--font-jetbrains-mono), monospace"
                    >
                      B{b.idx} · {b.levPct}%
                    </text>
                  </g>
                ))}

                {/* Smooth bouncy connecting spline */}
                <motion.path
                  initial={false}
                  animate={{ d: splinePath }}
                  transition={JELLY_CHART_SPRING}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />

                {/* Crisp glossy nodes at each bucket tip */}
                {buckets.map((b) => (
                  <motion.circle
                    key={`dot-${b.idx}`}
                    initial={false}
                    animate={{ cy: b.y }}
                    whileHover={{ r: 7 }}
                    transition={{
                      ...JELLY_CHART_SPRING,
                      delay: b.idx * 0.025,
                    }}
                    cx={b.x}
                    r="5"
                    fill={b.insolvent ? "#DC2626" : strokeColor}
                    stroke="#FFFFFF"
                    strokeWidth="2.4"
                    className="cursor-pointer"
                  />
                ))}
              </svg>
            </div>
          </div>

          {/* Stage Footer Proof Rail (Translucent Frosted Glass Rail) */}
          <div className="grid grid-cols-2 divide-x divide-y divide-[#ECEAE4]/80 border-t border-[#ECEAE4]/80 bg-white/40 text-[12px] sm:grid-cols-4 sm:divide-y-0 tabular-nums">
            <div className="px-[21px] py-[14px]">
              <span className="text-[#8A8982]">Pool TVL</span>
              <div className="mt-[2px] font-semibold text-[#141413]">
                {active.tvlLabel}
              </div>
            </div>
            <div className="px-[21px] py-[14px]">
              <span className="text-[#8A8982]">Max LTV Hardening</span>
              <div className="mt-[2px] font-semibold text-[#141413]">
                <span className="font-normal text-[#A3A199] line-through">
                  {(active.initialLtv / 100).toFixed(0)}%
                </span>{" "}
                <span className="text-[#047857]">
                  {(active.hardenedLtv / 100).toFixed(1)}%
                </span>
              </div>
            </div>
            <div className="px-[21px] py-[14px]">
              <span className="text-[#8A8982]">Rust REVM Replay</span>
              <div className="mt-[2px] font-mono font-medium text-[#141413]">
                {active.revmUs}µs · Cancun
              </div>
            </div>
            <div className="px-[21px] py-[14px]">
              <span className="text-[#8A8982]">Subtensor Hub (945)</span>
              <div className="mt-[2px] font-mono font-medium text-[#141413]">
                {hubAddressShort}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
