"use client";

import { useAccount, useBalance } from "wagmi";
import { formatEther } from "viem";

import {
  Wallet,
  Activity,
  Lock,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  TrendingDown,
  History,
  Layers,
} from "lucide-react";

import { useNFTPerpsAccount } from "@/hooks/useNFTPerpsAccount";

import { useNFTPerpsPortfolio } from "@/hooks/useNFTPerpsPortfolio";

import { SEPOLIA_CHAIN_ID } from "@/lib/contracts/nftPerps";

import AnimatedBalance from "@/components/Portfolio/AnimatedBalance";
import PositionCard from "@/components/Portfolio/PositionCard";

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

const eth = (value?: bigint) =>
  value === undefined ? undefined : Number(formatEther(value));

// --------------------------------------------------
// PORTFOLIO PAGE
// --------------------------------------------------

export default function PortfolioPage() {
  const { address } = useAccount();

  const account = useNFTPerpsAccount();

  const portfolio = useNFTPerpsPortfolio();

  const wallet = useBalance({
    address,
    chainId: SEPOLIA_CHAIN_ID,

    query: {
      enabled: portfolio.ready,
      refetchInterval: 10000,
    },
  });

  // --------------------------------------------------
  // PORTFOLIO CALCULATIONS
  // --------------------------------------------------

  const validAccount = account.isReady && !account.error;

  const stale =
    Boolean(portfolio.error) ||
    !portfolio.updatedAt ||
    Date.now() - portfolio.updatedAt > 45000;

  const complete =
    portfolio.ready &&
    !stale &&
    !portfolio.loading &&
    portfolio.openPositions.every((position) => position.pnl !== undefined);

  const rawPnl = complete
    ? portfolio.openPositions.reduce((sum, position) => sum + position.pnl!, 0n)
    : undefined;

  // Cap estimated equity losses at reserved margin.
  const adjustedPnl = complete
    ? portfolio.openPositions.reduce(
        (sum, position) =>
          sum +
          (position.pnl! < -position.margin ? -position.margin : position.pnl!),
        0n,
      )
    : undefined;

  const total = validAccount ? account.totalWei : undefined;

  const equity =
    total !== undefined && adjustedPnl !== undefined
      ? total + adjustedPnl
      : undefined;

  const pnlTone =
    rawPnl === undefined || rawPnl === 0n
      ? "text-zinc-400"
      : rawPnl < 0n
        ? "text-rose-400"
        : "text-emerald-400";

  const PnlIcon =
    rawPnl !== undefined && rawPnl < 0n ? TrendingDown : TrendingUp;

  const cards = [
    {
      label: "Wallet Balance",
      description: "Sepolia ETH in your wallet",
      value:
        portfolio.ready && !wallet.error ? eth(wallet.data?.value) : undefined,
      icon: Wallet,
    },
    {
      label: "Contract Balance",
      description: "Available + reserved margin",
      value: eth(total),
      icon: ShieldCheck,
    },
    {
      label: "Available Margin",
      description: "Available for new trades",
      value: validAccount ? eth(account.availableWei) : undefined,
      icon: Activity,
    },
    {
      label: "Reserved Margin",
      description: "Locked in active positions",
      value: validAccount ? eth(account.reservedWei) : undefined,
      icon: Lock,
    },
  ];

  function refreshPortfolio() {
    portfolio.refresh();
    void account.refetch();
    void wallet.refetch();
  }

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------

  return (
    <div className="min-h-screen w-full bg-black px-4 pb-28 pt-6 text-white sm:px-6 lg:px-10">
      <div className="mx-auto w-full max-w-none space-y-6">
        {/* PAGE HEADER */}

        <header className="fade-up flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-lime-400/30 bg-lime-400/10 text-lime-400 shadow-[0_0_25px_#a3e63515]">
              <Layers size={27} />
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-lime-400">
                ROBIX / Account Overview
              </p>

              <h1 className="mt-2 text-3xl font-black uppercase tracking-tight sm:text-4xl">
                Your Portfolio
              </h1>

              <p className="mt-2 text-sm text-zinc-400">
                Live Sepolia balances and NFT perpetual positions
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-2 rounded-full border border-lime-400/30 bg-lime-400/10 px-4 py-2 text-xs font-bold text-lime-400">
              <span className="h-2 w-2 rounded-full bg-lime-400 motion-safe:animate-pulse" />
              SEPOLIA TESTNET
            </span>

            <button
              type="button"
              onClick={refreshPortfolio}
              disabled={!portfolio.ready}
              aria-label="Refresh portfolio"
              className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-lime-400 transition hover:border-lime-400/30 hover:bg-zinc-900 disabled:opacity-40"
            >
              <RefreshCw size={18} />
            </button>
          </div>
        </header>

        {/* CONNECTION STATUS */}

        {!portfolio.ready && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
            Connect your wallet on Sepolia and check the contract configuration.
          </div>
        )}

        {portfolio.error && (
          <p
            role="status"
            className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 text-sm text-rose-300"
          >
            {portfolio.error} Last known positions may be stale.
          </p>
        )}

        {account.error && (
          <p className="rounded-xl border border-rose-500/20 p-4 text-sm text-rose-300">
            Unable to retrieve deposited balances.
          </p>
        )}

        {/* MAIN EQUITY CARD */}

        <section className="fade-up relative overflow-hidden rounded-3xl border border-lime-400/20 bg-gradient-to-br from-lime-950/40 via-zinc-950 to-black p-6 shadow-[0_0_45px_#a3e63508] sm:p-9">
          {/* ANIMATED BACKGROUND */}

          <div className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-lime-400/10 blur-3xl motion-safe:animate-pulse" />

          <div className="pointer-events-none absolute -bottom-20 left-1/3 h-48 w-48 rounded-full bg-emerald-400/5 blur-3xl" />

          <div className="relative z-10">
            <p className="text-xs font-bold uppercase tracking-widest text-zinc-400">
              Estimated Trading Equity
            </p>

            <div className="mt-4 break-words text-3xl font-black text-lime-400 sm:text-5xl">
              <AnimatedBalance value={eth(equity)} />
            </div>

            <div
              className={`mt-5 flex flex-wrap items-center gap-3 font-bold ${pnlTone}`}
            >
              <PnlIcon size={21} />

              <AnimatedBalance value={eth(rawPnl)} signed digits={6} />

              <span className="text-xs">Unrealized P&L</span>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <div className="rounded-xl border border-white/10 bg-black/40 px-4 py-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  Active Positions
                </p>

                <p className="mt-2 text-xl font-black text-white">
                  {portfolio.ready && !portfolio.loading && !stale
                    ? portfolio.openPositions.length
                    : "—"}
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-black/40 px-4 py-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  Closed Positions
                </p>

                <p className="mt-2 text-xl font-black text-white">
                  {portfolio.ready && !portfolio.loading && !stale
                    ? portfolio.closedPositions.length
                    : "—"}
                </p>
              </div>
            </div>

            <p className="mt-5 max-w-2xl text-xs leading-5 text-zinc-500">
              Contract balance plus estimated P&L, with losses capped at each
              position's margin for equity. Wallet funds are separate.
              Settlement is not guaranteed by these marks.
            </p>
          </div>
        </section>

        {/* ACCOUNT BALANCE CARDS */}

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map(({ label, description, value, icon: Icon }) => (
            <div
              key={label}
              className="fade-up min-w-0 rounded-2xl border border-zinc-800 bg-zinc-950 p-5 transition-all duration-300 hover:-translate-y-1 hover:border-lime-400/30 hover:shadow-[0_0_25px_#a3e6350c]"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-lime-400/10 bg-lime-400/10">
                <Icon size={20} className="text-lime-400" />
              </div>

              <p className="mt-4 text-xs font-bold uppercase tracking-wider text-zinc-500">
                {label}
              </p>

              <div className="mt-3 break-words text-xl font-black text-white">
                <AnimatedBalance value={value} />
              </div>

              <p className="mt-2 text-xs text-zinc-600">{description}</p>
            </div>
          ))}
        </section>

        {/* ACTIVE POSITIONS */}

        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-black uppercase tracking-wide">
                <Activity size={20} className="text-lime-400" />
                Active Positions
                {portfolio.ready &&
                  !portfolio.loading &&
                  !stale &&
                  `(${portfolio.openPositions.length})`}
              </h2>

              <p className="mt-2 text-xs text-zinc-500">
                Monitor your open NFT perpetual trades
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <span
                className={`h-2 w-2 rounded-full ${
                  stale
                    ? "bg-zinc-500"
                    : "bg-lime-400 motion-safe:animate-pulse"
                }`}
              />
              {portfolio.updatedAt
                ? `Last refresh ${new Date(
                    portfolio.updatedAt,
                  ).toLocaleTimeString()}`
                : "Waiting for contract data"}{" "}
              · 15s polling
            </div>
          </div>

          {portfolio.loading ? (
            <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-10 text-center">
              <RefreshCw
                size={28}
                className="mx-auto animate-spin text-lime-400"
              />

              <p className="mt-4 text-sm text-zinc-400">
                Loading on-chain positions...
              </p>
            </div>
          ) : portfolio.openPositions.length > 0 ? (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              {portfolio.openPositions.map((position) => (
                <PositionCard
                  key={`${address}-${position.id.toString()}`}
                  position={position}
                  stale={stale}
                />
              ))}
            </div>
          ) : portfolio.ready && !portfolio.error && !stale ? (
            <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-12 text-center">
              <Activity size={38} className="mx-auto text-zinc-600" />

              <h3 className="mt-4 font-black text-zinc-300">
                No Active Positions
              </h3>

              <p className="mt-2 text-sm text-zinc-500">
                Your open Sepolia trades will appear here.
              </p>
            </div>
          ) : null}
        </section>

        {/* POSITION HISTORY */}

        <section className="fade-up rounded-3xl border border-zinc-800 bg-zinc-950 p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-lime-400/10 text-lime-400">
              <History size={21} />
            </div>

            <div>
              <h2 className="text-lg font-black uppercase">Position History</h2>

              <p className="mt-1 text-xs text-zinc-500">
                Your closed on-chain positions
              </p>
            </div>
          </div>

          <div className="mt-6 overflow-x-auto">
            {portfolio.closedPositions.length > 0 ? (
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wider text-zinc-500">
                  <tr>
                    {[
                      "ID",
                      "Collection",
                      "Side",
                      "Margin",
                      "Entry Price",
                      "Status",
                    ].map((heading) => (
                      <th key={heading} className="p-3">
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {portfolio.closedPositions.map((position) => (
                    <tr
                      key={position.id.toString()}
                      className="border-t border-zinc-800 transition-colors hover:bg-zinc-900/50"
                    >
                      <td className="p-3 font-mono text-zinc-400">
                        #{position.id.toString()}
                      </td>

                      <td className="p-3 font-bold uppercase">
                        {position.slug ||
                          position.collectionId.slice(0, 12) + "…"}
                      </td>

                      <td className="p-3">
                        <span
                          className={`rounded-lg px-2 py-1 text-xs font-black ${
                            position.isLong
                              ? "bg-emerald-400/10 text-emerald-400"
                              : "bg-rose-400/10 text-rose-400"
                          }`}
                        >
                          {position.isLong ? "LONG" : "SHORT"}{" "}
                          {position.leverage.toString()}x
                        </span>
                      </td>

                      <td className="p-3 font-mono">
                        {formatEther(position.margin)} ETH
                      </td>

                      <td className="p-3 font-mono">
                        {formatEther(position.entryPrice)} ETH
                      </td>

                      <td className="p-3">
                        <span className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs font-bold text-zinc-400">
                          CLOSED
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="py-12 text-center">
                <History size={32} className="mx-auto text-zinc-700" />

                <p className="mt-4 text-sm text-zinc-500">
                  {portfolio.loading ||
                  portfolio.error ||
                  !portfolio.ready ||
                  stale
                    ? "History unavailable"
                    : "No closed positions found."}
                </p>
              </div>
            )}
          </div>

          <p className="mt-4 text-xs leading-5 text-zinc-600">
            Realized P&L is not available from the current contract position
            getter.
          </p>
        </section>

        {/* FOOTER */}

        <footer className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 text-xs leading-5 text-zinc-500">
          <p className="font-bold text-zinc-300">ROBIX Sepolia Portfolio</p>

          <p className="mt-2">
            Testnet only. Prices are indicative, not executable quotes. Paper
            trades are excluded from this portfolio.
          </p>
        </footer>
      </div>
    </div>
  );
}
