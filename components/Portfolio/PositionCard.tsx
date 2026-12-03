"use client";

import Link from "next/link";
import { formatEther } from "viem";

import { TrendingUp, TrendingDown, ArrowUpRight } from "lucide-react";

import type { PortfolioPosition } from "@/hooks/useNFTPerpsPortfolio";

import AnimatedBalance from "./AnimatedBalance";

type PositionCardProps = {
  position: PortfolioPosition;
  stale?: boolean;
};

export default function PositionCard({
  position: p,
  stale = false,
}: PositionCardProps) {
  const pnl =
    stale || p.pnl === undefined ? undefined : Number(formatEther(p.pnl));

  const margin = Number(formatEther(p.margin));

  const roi =
    pnl === undefined || margin <= 0 ? undefined : (pnl / margin) * 100;

  const tone =
    pnl === undefined || pnl === 0
      ? "text-zinc-300"
      : pnl > 0
        ? "text-emerald-400"
        : "text-rose-400";

  const glow =
    pnl === undefined || pnl === 0
      ? "border-zinc-800"
      : pnl > 0
        ? "border-emerald-500/30 shadow-[0_0_28px_#10b98118]"
        : "border-rose-500/30 shadow-[0_0_28px_#f43f5e18]";

  const Icon = p.isLong ? TrendingUp : TrendingDown;

  const collectionName =
    p.slug?.replaceAll("-", " ") ||
    `Collection ${p.collectionId.slice(0, 10)}…`;

  const details = [
    {
      label: "Entry Price",
      value: p.entryPrice,
    },
    {
      label: "Current Floor",
      value: stale ? undefined : p.price,
    },
    {
      label: "Reserved Margin",
      value: p.margin,
    },
    {
      label: "Position Size",
      value: p.notional,
    },
  ];

  return (
    <article
      className={`fade-up relative min-w-0 overflow-hidden rounded-3xl border bg-zinc-950 p-5 transition-all duration-500 sm:p-6 ${glow}`}
    >
      {/* ANIMATED BACKGROUND GLOW */}

      {pnl !== undefined && pnl !== 0 && (
        <div
          className={`pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full blur-3xl motion-safe:animate-pulse ${
            pnl > 0 ? "bg-emerald-500/10" : "bg-rose-500/10"
          }`}
        />
      )}

      <div className="relative z-10">
        {/* POSITION HEADER */}

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Icon
                size={22}
                className={p.isLong ? "text-emerald-400" : "text-rose-400"}
              />

              <h3 className="break-all text-lg font-black uppercase">
                {collectionName}
              </h3>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span
                className={`rounded-lg px-2.5 py-1 text-xs font-black ${
                  p.isLong
                    ? "bg-emerald-400/10 text-emerald-400"
                    : "bg-rose-400/10 text-rose-400"
                }`}
              >
                {p.isLong ? "LONG" : "SHORT"}
              </span>

              <span className="rounded-lg border border-lime-400/20 bg-lime-400/10 px-2.5 py-1 text-xs font-bold text-lime-400">
                {p.leverage.toString()}x
              </span>

              <span className="text-xs text-zinc-500">#{p.id.toString()}</span>
            </div>
          </div>

          {/* PROFIT AND LOSS */}

          <div className={tone}>
            <p className="text-xs font-bold uppercase tracking-wider">
              Unrealized P&L
            </p>

            <div className="mt-2 text-xl font-black sm:text-2xl">
              <AnimatedBalance value={pnl} signed digits={6} />
            </div>

            <p className="mt-1 text-sm font-bold">
              {roi === undefined
                ? "Price unavailable"
                : `${roi > 0 ? "+" : ""}${roi.toFixed(2)}% on margin`}
            </p>
          </div>
        </div>

        {/* POSITION INFORMATION */}

        <div className="mt-6 grid grid-cols-2 gap-5 border-t border-zinc-800 pt-5">
          {details.map(({ label, value }) => (
            <div key={label}>
              <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                {label}
              </p>

              <p className="mt-2 break-all font-mono text-sm font-bold text-white">
                {typeof value === "bigint" ? `${formatEther(value)} ETH` : "—"}
              </p>
            </div>
          ))}
        </div>

        {/* LIVE PRICE STATUS */}

        <div className="mt-6 flex items-center gap-2 rounded-xl border border-zinc-800 bg-black/50 p-3 text-xs text-zinc-400">
          <span
            className={`h-2 w-2 rounded-full motion-safe:animate-pulse ${
              pnl === undefined
                ? "bg-zinc-500"
                : pnl < 0
                  ? "bg-rose-400"
                  : "bg-emerald-400"
            }`}
          />

          {pnl === undefined
            ? "Waiting for valid market data"
            : "Indicative floor-price mark"}
        </div>

        {/* MANAGE POSITION */}

        {p.slug ? (
          <Link
            href={`/trade/${encodeURIComponent(p.slug)}`}
            className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-lime-400 p-3.5 text-sm font-black text-black transition-colors hover:bg-lime-300"
          >
            Manage Position
            <ArrowUpRight size={17} />
          </Link>
        ) : (
          <p className="mt-4 text-xs leading-5 text-amber-300">
            Add the exact collection slug to NEXT_PUBLIC_PORTFOLIO_SLUGS to
            enable pricing and navigation.
          </p>
        )}
      </div>
    </article>
  );
}
