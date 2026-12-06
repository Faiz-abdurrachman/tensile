"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  Cpu,
  Layers,
  Play,
  ShieldCheck,
} from "lucide-react";
import {
  JELLY_BTN,
  JELLY_GEM,
  JELLY_PILL,
  JELLY_SCULPTURE,
  JELLY_SPRING,
  JELLY_SPRING_SOFT,
} from "@/lib/jelly";

interface Props {
  avgRevmUs: number;
  onExploreArenas: () => void;
  onVerifyProof: () => void;
  onInspectPool: (poolId: number) => void;
}

const EASE = [0.22, 1, 0.36, 1] as const;

export default function EditorialHero({
  avgRevmUs,
  onExploreArenas,
  onVerifyProof,
  onInspectPool,
}: Props) {
  return (
    <section className="relative overflow-hidden border-b border-[#ECEAE4]/80">
      {/* Whisper-soft optical refraction aura behind the geodesic vault so liquid glass lenses glow cleanly */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[54%] left-1/2 -z-10 h-[440px] w-[720px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-75 blur-[72px]"
        style={{
          background:
            "radial-gradient(circle at 30% 45%, rgba(199,210,254,0.42), transparent 55%), radial-gradient(circle at 72% 48%, rgba(253,230,138,0.34), transparent 55%), radial-gradient(circle at 50% 72%, rgba(167,243,208,0.34), transparent 58%)",
        }}
      />

      <div className="relative mx-auto max-w-[1220px] px-[21px] pt-[30px] pb-[28px] sm:px-[34px] lg:pt-[40px] lg:pb-[34px]">
        {/* Top-Right Rotating Circular Editorial Seal (Squishy Jelly Center Star on Hover) */}
        <motion.div
          whileHover={{ scale: 1.08, rotate: 12 }}
          transition={JELLY_SPRING}
          aria-hidden="true"
          className="absolute top-[28px] right-[34px] hidden h-[92px] w-[92px] cursor-pointer items-center justify-center rounded-full lg:flex"
        >
          <svg
            viewBox="0 0 120 120"
            className="spin-slow h-full w-full text-[#18181B]"
          >
            <defs>
              <path
                id="sealPath"
                d="M 60, 60 m -43, 0 a 43,43 0 1,1 86,0 a 43,43 0 1,1 -86,0"
              />
            </defs>
            <text
              fill="currentColor"
              fontSize="7.8"
              fontWeight="600"
              letterSpacing="2.35"
              fontFamily="var(--font-inter), sans-serif"
            >
              <textPath href="#sealPath" startOffset="0%">
                TENSILE · BITTENSOR · RUST REVM ·
              </textPath>
            </text>
          </svg>
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="#141413"
            className="absolute"
          >
            <path d="M12 2L14.2 9.8L22 12L14.2 14.2L12 22L9.8 14.2L2 12L9.8 9.8L12 2Z" />
          </svg>
        </motion.div>

        {/* CENTERED SCULPTURAL SERIF HEADLINE & LIQUID GLASS JELLY CTAs */}
        <div className="relative z-20 mx-auto flex max-w-[760px] flex-col items-center text-center">
          <motion.h1
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={JELLY_SPRING_SOFT}
            className="font-[family-name:var(--font-instrument-serif)] text-[52px] leading-[0.96] font-normal tracking-[-0.025em] text-[#141413] sm:text-[68px] lg:text-[82px]"
          >
            A safer DeFi
            <br />
            <span className="italic">proved on bytecode.</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.08, ease: EASE }}
            className="mt-[16px] max-w-[46ch] text-[14.5px] leading-[1.55] text-[#5C5B55] sm:text-[15.5px]"
          >
            Tensile pits Red-Team exploit miners against Blue-Team optimizers
            to prove $0 bad-debt parameters — deterministically in {avgRevmUs}µs.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...JELLY_SPRING_SOFT, delay: 0.12 }}
            className="mt-[22px] flex flex-wrap items-center justify-center gap-[12px]"
          >
            <motion.button
              type="button"
              onClick={onExploreArenas}
              {...JELLY_BTN}
              className="liquid-glass-obsidian cursor-pointer inline-flex items-center gap-[8px] rounded-full px-[24px] py-[11.5px] text-[13.5px] font-medium"
            >
              <span>Explore arenas</span>
              <ArrowRight className="h-4 w-4" />
            </motion.button>

            <motion.button
              type="button"
              onClick={onVerifyProof}
              {...JELLY_BTN}
              className="liquid-glass-btn cursor-pointer inline-flex items-center gap-[9px] rounded-full px-[21px] py-[11.5px] text-[13.5px] font-medium"
            >
              <span className="jelly-gem flex h-[20px] w-[20px] items-center justify-center rounded-full bg-[#141413] text-white">
                <Play className="ml-[1px] h-2.5 w-2.5 fill-current" />
              </span>
              <span>Verify REVM proof</span>
            </motion.button>
          </motion.div>
        </div>

        {/* CENTERPIECE STAGE: SQUISHY SCULPTURAL VAULT + SWEEPING ARCS + LIQUID GLASS JELLY CARDS */}
        <div className="relative mx-auto mt-[14px] min-h-[340px] max-w-[1120px] sm:min-h-[390px] lg:min-h-[416px]">
          {/* Delicate Sweeping Connector Curves */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1120 416"
            className="pointer-events-none absolute inset-0 z-10 hidden h-full w-full lg:block"
            fill="none"
          >
            <path
              d="M 134 156 C 148 264, 238 308, 368 296"
              stroke="#D5D3CA"
              strokeWidth="1.2"
            />
            <path
              d="M 984 184 C 956 276, 876 286, 774 236"
              stroke="#D5D3CA"
              strokeWidth="1.2"
            />
          </svg>

          {/* Left Flanking Tilted Liquid Glass Cushion (Red-Team Agar-Agar Card) */}
          <motion.button
            type="button"
            onClick={onExploreArenas}
            initial={{ opacity: 0, x: -20, rotate: -9, scale: 0.92 }}
            animate={{ opacity: 1, x: 0, rotate: -6, scale: 1 }}
            whileHover={{ rotate: -1.5, scaleX: 1.045, scaleY: 0.985, y: -7 }}
            whileTap={{ rotate: -3, scaleX: 1.09, scaleY: 0.89, y: 2 }}
            transition={JELLY_SPRING}
            className="liquid-glass-orb cursor-pointer absolute top-[-22px] left-[24px] z-20 hidden w-[194px] rounded-[26px] p-[20px] text-left lg:block"
          >
            <span className="jelly-gem jelly-gem-neutral flex h-[34px] w-[34px] items-center justify-center rounded-full">
              <Activity className="h-4 w-4" />
            </span>
            <div className="mt-[14px] text-[14.5px] leading-[1.25] font-semibold tracking-[-0.015em] text-[#141413]">
              Red-Team
              <br />
              finds breaks.
            </div>
            <p className="mt-[7px] text-[11.5px] leading-[1.48] text-[#6B6A63]">
              Minimal-shock cascades replayed on real EVM bytecode.
            </p>
          </motion.button>

          {/* Right Flanking Tilted Liquid Glass Cushion (Blue-Team Agar-Agar Card) */}
          <motion.button
            type="button"
            onClick={onExploreArenas}
            initial={{ opacity: 0, x: 20, rotate: 9, scale: 0.92 }}
            animate={{ opacity: 1, x: 0, rotate: 6, scale: 1 }}
            whileHover={{ rotate: 1.5, scaleX: 1.045, scaleY: 0.985, y: -7 }}
            whileTap={{ rotate: 3, scaleX: 1.09, scaleY: 0.89, y: 2 }}
            transition={JELLY_SPRING}
            className="liquid-glass-orb cursor-pointer absolute top-[18px] right-[26px] z-20 hidden w-[202px] rounded-[26px] p-[20px] text-left lg:block"
          >
            {/* Glossy Overlapping Jelly Pool Beads */}
            <div className="flex items-center -space-x-2">
              {["P0", "P1", "P2"].map((p, idx) => (
                <span
                  key={p}
                  className={`jelly-gem flex h-[28px] w-[28px] items-center justify-center rounded-full border-2 border-white/95 font-mono text-[9.5px] font-semibold text-white ${
                    idx === 0
                      ? "bg-[#18181B]"
                      : idx === 1
                        ? "bg-[#4338CA]"
                        : "bg-[#059669]"
                  }`}
                >
                  {p}
                </span>
              ))}
              <span className="jelly-gem jelly-gem-neutral flex h-[28px] w-[28px] items-center justify-center rounded-full border-2 border-white/95 text-[11px] font-semibold">
                +
              </span>
            </div>
            <div className="mt-[13px] text-[14.5px] leading-[1.25] font-semibold tracking-[-0.015em] text-[#141413]">
              Blue-Team,
              <br />
              $0 bad debt.
            </div>
            <p className="mt-[7px] text-[11.5px] leading-[1.48] text-[#6B6A63]">
              Pareto-optimal collateral limits locked every epoch.
            </p>
          </motion.button>

          {/* CENTER BESPOKE ARCHITECTURAL SCULPTURE (SQUISHY AGAR-AGAR POKE PHYSICS!) */}
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={JELLY_SPRING_SOFT}
            className="relative z-10 mx-auto flex max-w-[660px] items-center justify-center pt-[22px] sm:pt-[28px]"
          >
            <motion.div
              {...JELLY_SCULPTURE}
              className="cursor-pointer select-none"
              title="Poke the solvency vault"
            >
              <img
                src="/images/hero-vault.png"
                alt="Sculptural monochrome obsidian and frosted crystal geodesic vault representing StressEVM solvency verification"
                className="hero-sculpture-blend w-full max-w-[430px] select-none object-contain sm:max-w-[465px]"
                draggable={false}
              />
            </motion.div>

            {/* ORBITAL LIQUID-GLASS JELLY CARDS (FLOATING WRAPPER + SQUISHY MOTION BUTTON) */}
            {/* Upper-Left Liquid Glass Pill — LendingPoolV3 */}
            <div className="jelly-float-a absolute top-[10%] left-[2%] z-20 sm:left-[5%]">
              <motion.button
                type="button"
                onClick={() => onInspectPool(0)}
                initial={{ opacity: 0, scale: 0.85, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                {...JELLY_PILL}
                className="liquid-glass-orb cursor-pointer flex items-center gap-[10px] rounded-[20px] px-[15px] py-[10.5px] text-left"
              >
                <span className="jelly-gem jelly-gem-emerald flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[11px]">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-[12.5px] font-semibold tracking-[-0.01em] text-[#141413]">
                    LendingPoolV3
                  </div>
                  <div className="text-[11px] font-medium text-[#5C5B55] tabular-nums">
                    $27.9M →{" "}
                    <span className="font-semibold text-[#047857]">$0.00</span>
                  </div>
                </div>
              </motion.button>
            </div>

            {/* Lower-Left Foreground Liquid Glass Pill — MorphoBlueIsoPool */}
            <div className="jelly-float-b absolute bottom-[14%] left-[4%] z-30 sm:left-[10%]">
              <motion.button
                type="button"
                onClick={() => onInspectPool(2)}
                initial={{ opacity: 0, scale: 0.85, y: 14 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                {...JELLY_PILL}
                className="liquid-glass-orb cursor-pointer flex items-center gap-[11px] rounded-[22px] px-[17px] py-[12px] text-left"
              >
                <span className="jelly-gem jelly-gem-indigo flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[12px]">
                  <Layers className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-[13.5px] font-semibold tracking-[-0.01em] text-[#141413]">
                    MorphoBlueIso
                  </div>
                  <div className="text-[11px] font-medium text-[#5C5B55] tabular-nums">
                    $71.96M →{" "}
                    <span className="font-semibold text-[#047857]">$0.00</span>
                  </div>
                </div>
              </motion.button>
            </div>

            {/* Center-Right Liquid Glass Pill — Rust REVM 43 */}
            <div className="jelly-float-c absolute top-[40%] right-[1%] z-30 sm:right-[4%]">
              <motion.button
                type="button"
                onClick={onVerifyProof}
                initial={{ opacity: 0, scale: 0.85, y: 14 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                {...JELLY_PILL}
                className="liquid-glass-orb cursor-pointer flex items-center gap-[10px] rounded-[21px] px-[16px] py-[11.5px] text-left"
              >
                <span className="jelly-gem jelly-gem-amber flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-[11px]">
                  <Cpu className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-[12.5px] font-semibold tracking-[-0.01em] text-[#141413]">
                    Rust REVM 43
                  </div>
                  <div className="text-[11px] font-medium text-[#5C5B55] tabular-nums">
                    {avgRevmUs}µs · 0% Sybil
                  </div>
                </div>
              </motion.button>
            </div>
          </motion.div>

          {/* Bottom-Left Quiet Credibility Anchor + Bouncy Jelly Pool Beads */}
          <div className="mt-[24px] flex items-end justify-between gap-[21px] lg:mt-0">
            <div className="lg:absolute lg:bottom-[8px] lg:left-[18px]">
              <div className="h-[1px] w-[18px] bg-[#C8C6BE]" />
              <p className="mt-[8px] text-[12px] leading-[1.45] text-[#666560]">
                Verified across 3 pools &amp;
                <br />
                $185M simulated TVL.
              </p>
              <div className="mt-[9px] flex items-center -space-x-1.5">
                {[
                  { ch: "L", bg: "bg-[#18181B] text-white", pid: 0 },
                  { ch: "S", bg: "bg-[#52525B] text-white", pid: 1 },
                  { ch: "M", bg: "bg-[#27272A] text-white", pid: 2 },
                ].map((item) => (
                  <motion.button
                    key={item.ch}
                    type="button"
                    onClick={() => onInspectPool(item.pid)}
                    {...JELLY_GEM}
                    className={`jelly-gem cursor-pointer flex h-[26px] w-[26px] items-center justify-center rounded-full border-2 border-white/95 text-[10px] font-semibold ${item.bg}`}
                  >
                    {item.ch}
                  </motion.button>
                ))}
                <motion.button
                  type="button"
                  onClick={onExploreArenas}
                  {...JELLY_GEM}
                  className="jelly-gem jelly-gem-neutral cursor-pointer flex h-[26px] w-[26px] items-center justify-center rounded-full border-2 border-white/95 text-[10px] font-semibold"
                >
                  +
                </motion.button>
              </div>
            </div>

            {/* Bottom-Right Quiet Editorial Tagline */}
            <div className="text-right lg:absolute lg:right-[18px] lg:bottom-[8px]">
              <div className="flex justify-end">
                <motion.svg
                  whileHover={{ rotate: 90, scale: 1.25 }}
                  transition={JELLY_SPRING}
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="#141413"
                  aria-hidden="true"
                  className="cursor-pointer"
                >
                  <path d="M12 2L14.2 9.8L22 12L14.2 14.2L12 22L9.8 14.2L2 12L9.8 9.8L12 2Z" />
                </motion.svg>
              </div>
              <div className="mt-[8px] flex items-center justify-end gap-[8px]">
                <span className="h-[1px] w-[14px] bg-[#C8C6BE]" />
                <span className="text-[12px] leading-[1.4] text-[#666560]">
                  Less bad debt.
                  <br />
                  More solvency.
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
