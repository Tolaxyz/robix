"use client";
import ContractWallet from "@/components/trading/ContractWallet";
import { useNFTPerpsAccount } from "@/hooks/useNFTPerpsAccount";
import { useNFTPerpsTrading } from "@/hooks/useNFTPerpsTrading";
import { formatEther, parseEther } from "viem";
import { useState, useEffect, use, useMemo, useRef } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import {
  BadgeCheck,
  TrendingUp,
  TrendingDown,
  Zap,
  ShieldAlert,
  Activity,
  ArrowUpRight,
  Wallet,
  Clock,
  RefreshCw,
  X,
} from "lucide-react";

// --------------------------------------------------
// CONFIGURATION
// --------------------------------------------------

const STARTING_BALANCE = 5; // Virtual ETH
const PRICE_REFRESH_MS = 15_000;
const MAX_CHART_POINTS = 5_000;

// Illustrative maintenance margin rate for the simulator.
// This is NOT an exchange-specific liquidation rule.
const MAINTENANCE_MARGIN_RATE = 0.005;

// --------------------------------------------------
// TYPES
// --------------------------------------------------

type PositionSide = "long" | "short";
type Timeframe = "1D" | "1W" | "1M" | "ALL";
type TradingMode = "paper" | "sepolia";

type CollectionStats = {
  floor_price?: number | string;
  volume?: number | null;
  change_24h?: number | null;
  currency?: string;
  volume_currency?: string | null;
  sales_24h?: number | null;
  high_24h?: number | null;
  low_24h?: number | null;
  name?: string;
  image_url?: string | null;
};

type PricePoint = {
  timestamp: number;
  time: string;
  price: number;
};

type Position = {
  id: string;
  slug: string;
  side: PositionSide;
  entryPrice: number;
  margin: number;
  leverage: number;
  size: number;
  openedAt: number;
};

type ClosedTrade = Position & {
  exitPrice: number;
  pnl: number;
  closedAt: number;
  closeReason: "manual" | "liquidation";
};

type ApiResponse = {
  success?: boolean;
  total?: CollectionStats;
  history?: { timestamp: number; price: number }[];
  updated_at?: number;
  error?: string;
  warning?: string;
};

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

function formatPrice(value: number, digits = 4) {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
}

function formatSigned(value: number, digits = 5) {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(digits)}`;
}

function calculatePnl(position: Position, currentPrice: number) {
  if (position.entryPrice <= 0 || currentPrice <= 0) return 0;

  const direction = position.side === "long" ? 1 : -1;

  return (
    direction *
    ((currentPrice - position.entryPrice) / position.entryPrice) *
    position.size
  );
}

function getCollectionName(slug: string) {
  return slug
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

// --------------------------------------------------
// PAGE
// --------------------------------------------------

export default function TradePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const resolvedParams = use(params);
  const slug = resolvedParams?.slug || "boredapeyachtclub";
  const contractAccount = useNFTPerpsAccount();
  const onchain = useNFTPerpsTrading(slug);
  const [tradingMode, setTradingMode] = useState<TradingMode>("paper");
  const isSepolia = tradingMode === "sepolia";
  // Market data
  const [stats, setStats] = useState<CollectionStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [priceUpdatedAt, setPriceUpdatedAt] = useState<number | null>(null);
  const [priceError, setPriceError] = useState("");
  const [chartData, setChartData] = useState<PricePoint[]>([]);
  const [timeframe, setTimeframe] = useState<Timeframe>("1D");

  // Order form
  const [positionType, setPositionType] = useState<PositionSide>("long");
  const [leverage, setLeverage] = useState(10);
  const [amount, setAmount] = useState("");

  // Paper trading account
  const [balance, setBalance] = useState(STARTING_BALANCE);
  const [position, setPosition] = useState<Position | null>(null);
  const [tradeHistory, setTradeHistory] = useState<ClosedTrade[]>([]);
  const [isTrading, setIsTrading] = useState(false);
  const [tradeMessage, setTradeMessage] = useState("");

  // Prevent duplicate closes from overlapping events.
  const positionRef = useRef<Position | null>(null);
  const balanceRef = useRef(balance);
  const closingRef = useRef(false);

  const floorPrice = Number(stats?.floor_price) || 0;
  const volume =
    typeof stats?.volume === "number" &&
    Number.isFinite(stats.volume) &&
    stats.volume >= 0
      ? stats.volume
      : null;
  const volumeCurrency = stats?.volume_currency;
  const change24h =
    typeof stats?.change_24h === "number" && Number.isFinite(stats.change_24h)
      ? stats.change_24h
      : null;
  const collectionName = stats?.name || getCollectionName(slug);

  // Keep refs synchronized for lifecycle protection.
  useEffect(() => {
    positionRef.current = position;
  }, [position]);

  useEffect(() => {
    balanceRef.current = balance;
  }, [balance]);

  // --------------------------------------------------
  // FETCH REAL MARKET DATA
  // --------------------------------------------------

  useEffect(() => {
    let cancelled = false;
    let requestInProgress = false;
    const controller = new AbortController();

    setChartData([]);
    setLoading(true);

    async function fetchStats() {
      if (cancelled || requestInProgress) return;
      requestInProgress = true;
      setRefreshing(true);

      try {
        const response = await fetch(
          `/api/opensea/${encodeURIComponent(slug)}?timeframe=${timeframe}`,
          { cache: "no-store", signal: controller.signal },
        );
        const data: ApiResponse = await response.json();
        if (!response.ok || !data.success) {
          throw new Error(
            data.error || `Market API returned ${response.status}`,
          );
        }
        const nextStats = data.total;
        const nextPrice = Number(nextStats?.floor_price);
        if (!nextStats || !Number.isFinite(nextPrice) || nextPrice <= 0) {
          throw new Error("A valid floor price is unavailable.");
        }
        if (nextStats.currency?.toUpperCase() !== "ETH") {
          throw new Error("Unsupported floor price currency.");
        }
        if (cancelled) return;

        setStats(nextStats);
        setPriceUpdatedAt(Date.now());
        setPriceError("");

        const points = new Map<number, PricePoint>();
        for (const point of data.history ?? []) {
          if (
            !Number.isFinite(point.timestamp) ||
            point.timestamp <= 0 ||
            point.timestamp > Date.now() ||
            !Number.isFinite(point.price) ||
            point.price <= 0
          )
            continue;
          points.set(point.timestamp, {
            timestamp: point.timestamp,
            time: new Date(point.timestamp).toLocaleString(),
            price: point.price,
          });
        }
        setChartData(
          [...points.values()]
            .sort((a, b) => a.timestamp - b.timestamp)
            .slice(-MAX_CHART_POINTS),
        );
      } catch (error) {
        if (cancelled) return;
        setPriceError(
          error instanceof Error
            ? error.message
            : "Unable to refresh market data.",
        );
        setChartData([]);
      } finally {
        requestInProgress = false;
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    }

    void fetchStats();
    const interval = window.setInterval(fetchStats, PRICE_REFRESH_MS);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(interval);
    };
  }, [slug, timeframe]);

  // --------------------------------------------------
  // POSITION CALCULATIONS
  // --------------------------------------------------

  const unrealizedPnl = position ? calculatePnl(position, floorPrice) : 0;

  const returnOnMargin =
    position && position.margin > 0
      ? (unrealizedPnl / position.margin) * 100
      : 0;

  // Available balance excludes the margin reserved by an open trade.
  const reservedMargin = position?.margin ?? 0;

  // Equity includes the reserved margin and the current unrealized P&L.
  const equity = balance + reservedMargin + unrealizedPnl;

  const onchainAvailable = contractAccount.availableWei ?? 0n;
  const activeBalance = isSepolia
    ? Number(formatEther(onchainAvailable))
    : balance;
  const activeReserved = isSepolia
    ? Number(formatEther(contractAccount.reservedWei ?? 0n))
    : reservedMargin;
  const onchainPosition = onchain.openPositions[0];
  const hasActivePosition = isSepolia
    ? Boolean(onchainPosition)
    : Boolean(position);
  const tradeBusy = isSepolia ? onchain.isBusy : isTrading;
  const activeMessage = isSepolia ? onchain.message : tradeMessage;
  const activeHistory = isSepolia ? onchain.closedPositions : [];

  // Explain why the order cannot be submitted instead of silently disabling it.
  const marginValue = Number(amount);
  const tradeBlockReason = (() => {
    if (hasActivePosition)
      return "Close your existing position before opening another.";
    if (tradeBusy) return "A transaction is already being processed.";
    if (isSepolia && !contractAccount.isReady)
      return "Connect your wallet and switch to the Sepolia network.";
    if (isSepolia && contractAccount.error)
      return "Cannot read contract balance. Check your Sepolia RPC.";
    if (isSepolia && contractAccount.isLoading)
      return "Loading your deposited contract balance...";
    if (isSepolia && contractAccount.availableWei === undefined)
      return "Contract balance has not loaded. Check the contract address and getAccount ABI.";
    if (isSepolia && onchain.isLoadingPositions)
      return "Loading your on-chain positions...";
    if (isSepolia && onchain.error)
      return `Position loading error: ${onchain.error}`;
    if (isSepolia && !onchain.oracleReady)
      return "Sepolia trading client is not configured.";
    if (loading) return "Loading market price...";
    if (priceError || floorPrice <= 0)
      return `A valid floor price is required. ${priceError || "Price unavailable."}`;
    if (isSepolia && onchainAvailable <= 0n)
      return "No available deposited Sepolia ETH. Deposit test ETH in the Contract Wallet above.";
    if (!amount || !Number.isFinite(marginValue) || marginValue <= 0)
      return "Enter a margin amount greater than zero.";
    try {
      if (parseEther(amount) <= 0n) return "Enter a positive margin.";
      if (isSepolia && parseEther(amount) > onchainAvailable)
        return "Margin exceeds your available deposited Sepolia ETH.";
    } catch {
      return "Enter a valid ETH amount with at most 18 decimal places.";
    }
    if (!isSepolia && marginValue > activeBalance)
      return "Margin exceeds your available paper balance.";
    if (!Number.isInteger(leverage) || leverage < 1 || leverage > 25)
      return "Leverage must be between 1x and 25x.";
    return "";
  })();

  const positionNotional = position?.size ?? 0;

  const estimatedLiquidationPrice = useMemo(() => {
    if (!position || position.leverage <= 0) return 0;

    // Simplified isolated-margin model.
    // This is an estimate, not an exchange liquidation price.
    const lossFraction = 1 / position.leverage - MAINTENANCE_MARGIN_RATE;

    if (lossFraction <= 0) return 0;

    return position.side === "long"
      ? position.entryPrice * (1 - lossFraction)
      : position.entryPrice * (1 + lossFraction);
  }, [position]);

  // --------------------------------------------------
  // CHART TIMEFRAME
  // --------------------------------------------------

  const visibleChartData = chartData;

  // --------------------------------------------------
  // OPEN TRADE
  // --------------------------------------------------

  function handleQuickPercent(percent: number) {
    const selectedMargin =
      (isSepolia ? activeBalance : balanceRef.current) * percent;
    setAmount(
      selectedMargin > 0
        ? selectedMargin.toFixed(8).replace(/0+$/, "").replace(/\.$/, "")
        : "",
    );
  }

  async function handleOpenOrder() {
    if (!isSepolia) {
      openTrade();
      return;
    }
    if (tradeBlockReason) {
      setTradeMessage(tradeBlockReason);
      return;
    }
    await onchain.openTrade({
      isLong: positionType === "long",
      marginEth: amount,
      leverage,
      priceError: Boolean(priceError),
    });
    void contractAccount.refetch();
  }

  async function handleCloseOrder() {
    if (!isSepolia) {
      closeTrade("manual");
      return;
    }
    if (!onchainPosition) return;
    await onchain.closeTrade(onchainPosition.id);
    void contractAccount.refetch();
  }

  function openTrade() {
    const currentBalance = balanceRef.current;
    const margin = Number(amount);

    if (positionRef.current) {
      setTradeMessage("Close your existing position first.");
      return;
    }

    if (loading || priceError || floorPrice <= 0) {
      setTradeMessage("A valid current market price is required.");
      return;
    }

    if (!Number.isFinite(margin) || margin <= 0) {
      setTradeMessage("Enter a valid margin greater than zero.");
      return;
    }

    if (margin > currentBalance) {
      setTradeMessage("Your margin exceeds your available balance.");
      return;
    }

    if (leverage < 1 || leverage > 25) {
      setTradeMessage("Choose leverage between 1x and 25x.");
      return;
    }

    const newPosition: Position = {
      id: crypto.randomUUID(),
      slug,
      side: positionType,
      entryPrice: floorPrice,
      margin,
      leverage,
      size: margin * leverage,
      openedAt: Date.now(),
    };

    // Reserve the margin immediately.
    const nextBalance = Number((currentBalance - margin).toFixed(8));

    balanceRef.current = nextBalance;
    positionRef.current = newPosition;

    setBalance(nextBalance);
    setPosition(newPosition);
    setAmount("");
    setTradeMessage(
      `${positionType.toUpperCase()} opened at ${formatPrice(floorPrice)} ETH.`,
    );
  }

  // --------------------------------------------------
  // CLOSE TRADE
  // --------------------------------------------------

  function closeTrade(reason: "manual" | "liquidation" = "manual") {
    const currentPosition = positionRef.current;

    if (
      !currentPosition ||
      loading ||
      priceError ||
      floorPrice <= 0 ||
      closingRef.current
    ) {
      return;
    }

    closingRef.current = true;
    setIsTrading(true);

    try {
      const rawPnl = calculatePnl(currentPosition, floorPrice);

      // A position cannot lose more than its reserved margin.
      const realizedPnl = Math.max(-currentPosition.margin, rawPnl);

      const closedTrade: ClosedTrade = {
        ...currentPosition,
        exitPrice: floorPrice,
        pnl: realizedPnl,
        closedAt: Date.now(),
        closeReason: reason,
      };

      // Release the reserved margin and realize profit/loss.
      const nextBalance = Number(
        (balanceRef.current + currentPosition.margin + realizedPnl).toFixed(8),
      );

      balanceRef.current = nextBalance;
      positionRef.current = null;

      setBalance(nextBalance);
      setPosition(null);
      setTradeHistory((previous) => [closedTrade, ...previous]);

      setTradeMessage(
        `${reason === "liquidation" ? "Position liquidated" : "Position closed"}. ` +
          `Realized P&L: ${formatSigned(realizedPnl)} ETH.`,
      );
    } finally {
      closingRef.current = false;
      setIsTrading(false);
    }
  }

  // --------------------------------------------------
  // SIMULATED LIQUIDATION
  // --------------------------------------------------

  useEffect(() => {
    if (isSepolia || !position || loading || priceError || floorPrice <= 0)
      return;

    // Liquidate if losses reach 95% of reserved margin.
    // This is an illustrative demo rule, not an exchange rule.
    const pnl = calculatePnl(position, floorPrice);

    if (pnl <= -(position.margin * 0.95)) {
      closeTrade("liquidation");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position, floorPrice, isSepolia, loading, priceError]);

  // --------------------------------------------------
  // RESET DEMO ACCOUNT
  // --------------------------------------------------

  function resetAccount() {
    if (positionRef.current) {
      setTradeMessage("Close your open position before resetting the account.");
      return;
    }

    if (closingRef.current) return;

    balanceRef.current = STARTING_BALANCE;

    setBalance(STARTING_BALANCE);
    setTradeHistory([]);
    setTradeMessage("Demo account reset to 5 ETH.");
  }

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------

  return (
    <div className="min-h-screen w-full min-w-0 bg-black px-4 pb-12 pt-6 text-white sm:px-6 lg:px-8">
      <div className="mx-auto w-full min-w-0 max-w-none space-y-5 sm:space-y-6">
        {/* MARKET HEADER */}
        <section className="relative flex flex-col justify-between gap-6 overflow-hidden rounded-3xl border border-white/[0.08] bg-zinc-950/90 p-6 shadow-2xl md:flex-row md:items-center">
          <div className="pointer-events-none absolute -left-12 -top-12 h-48 w-48 rounded-full bg-lime-500/10 blur-3xl" />

          <div className="relative z-10 flex items-center gap-4">
            <div
              key={stats?.image_url || slug}
              className="group relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-lime-400/40 bg-zinc-900 shadow-[0_0_25px_rgba(163,230,53,0.15)] transition-all duration-500 hover:scale-105 sm:h-20 sm:w-20"
            >
              <Activity className="absolute text-lime-400" size={28} />
              {stats?.image_url && (
                <img
                  src={stats.image_url}
                  alt={`${collectionName} collection`}
                  className="relative z-10 h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                  onError={(event) => {
                    event.currentTarget.style.display = "none";
                  }}
                />
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-black uppercase tracking-wider md:text-3xl">
                  {collectionName}
                </h1>
                <BadgeCheck className="text-lime-400" size={22} />
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-lime-400/20 bg-lime-400/10 px-2.5 py-1 text-xs font-bold text-lime-400">
                  Robix Perpetuals
                </span>

                <span
                  className={`flex items-center gap-1 text-xs ${
                    priceError ? "text-rose-400" : "text-zinc-400"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      priceError ? "bg-rose-500" : "bg-lime-400"
                    }`}
                  />
                  {priceError ? "Price feed error" : "Market polling"}
                </span>

                <button
                  type="button"
                  onClick={() => {
                    // The next scheduled refresh will also run automatically.
                    setPriceError((current) => current);
                    window.dispatchEvent(new Event("paper-trade-refresh"));
                  }}
                  className="hidden"
                  aria-hidden="true"
                >
                  Refresh
                </button>
              </div>
            </div>
          </div>

          <div className="relative z-10 grid w-full grid-cols-2 gap-5 border-t border-zinc-800 pt-5 sm:grid-cols-4 md:w-auto md:border-0 md:pt-0">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                Floor Price
              </p>
              <p className="mt-1 font-mono text-xl font-black md:text-2xl">
                {loading && floorPrice <= 0
                  ? "Loading..."
                  : floorPrice > 0
                    ? `${formatPrice(floorPrice)} ETH`
                    : "Unavailable"}
              </p>
            </div>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                24H Change
              </p>
              <p
                className={`mt-1 flex items-center gap-1 font-mono text-xl font-black md:text-2xl ${
                  priceError || change24h === null || change24h === 0
                    ? "text-zinc-400"
                    : change24h > 0
                      ? "text-lime-400"
                      : "text-rose-500"
                }`}
              >
                {!priceError && change24h !== null && change24h > 0 && (
                  <TrendingUp size={18} />
                )}
                {!priceError && change24h !== null && change24h < 0 && (
                  <TrendingDown size={18} />
                )}
                {priceError || change24h === null
                  ? "N/A"
                  : `${change24h > 0 ? "+" : ""}${change24h.toFixed(2)}%`}
              </p>
            </div>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                24H Volume
              </p>
              <p className="mt-1 font-mono text-xl font-black md:text-2xl">
                {!priceError && volume !== null && volumeCurrency
                  ? `${formatPrice(volume, 6)} ${volumeCurrency}`
                  : "N/A"}
              </p>
            </div>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                Demo Equity
              </p>
              <p className="mt-1 font-mono text-xl font-black text-lime-400 md:text-2xl">
                {equity.toFixed(4)} ETH
              </p>
            </div>
          </div>
        </section>

        {/* DATA STATUS */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-950 px-4 py-3">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            {refreshing ? (
              <RefreshCw className="animate-spin text-lime-400" size={14} />
            ) : (
              <Clock size={14} />
            )}

            <span>
              {priceUpdatedAt
                ? `Last successful price fetch: ${new Date(
                    priceUpdatedAt,
                  ).toLocaleTimeString()}`
                : "Waiting for first market price"}
            </span>

            <span className="text-zinc-600">· Refresh interval: 15s</span>
          </div>

          {priceError && (
            <span className="text-xs text-rose-400">{priceError}</span>
          )}
        </div>

        {/* SEPOLIA TESTNET WALLET — separate from paper trading */}
        <div
          id="sepolia-trading-wallet"
          className="relative z-0 w-full scroll-mt-24"
        >
          <ContractWallet />
        </div>

        {/* TRADING MODE */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-lime-400/20 bg-zinc-950 p-4">
          <div>
            <p className="text-sm font-black">Trading Mode</p>
            <p className="text-xs text-zinc-500">
              Paper trading and Sepolia contract trading are separate.
            </p>
          </div>
          <div className="flex rounded-xl border border-zinc-800 bg-black p-1">
            {(["paper", "sepolia"] as TradingMode[]).map((mode) => (
              <button
                type="button"
                key={mode}
                disabled={onchain.isBusy || isTrading}
                onClick={() => {
                  setTradingMode(mode);
                  setAmount("");
                  setTradeMessage("");
                }}
                className={`rounded-lg px-4 py-2 text-xs font-black ${tradingMode === mode ? "bg-lime-400 text-black" : "text-zinc-400"}`}
              >
                {mode === "paper" ? "Paper Trading" : "Sepolia Testnet"}
              </button>
            ))}
          </div>
        </section>
        {/* ACCOUNT OVERVIEW */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-500">
              <Wallet size={15} />
              Available Balance
            </div>
            <p className="mt-3 font-mono text-2xl font-black">
              {activeBalance.toFixed(4)} ETH
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {isSepolia ? "Deposited contract ETH" : "Free virtual funds"}
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-500">
              <ShieldAlert size={15} />
              Reserved Margin
            </div>
            <p className="mt-3 font-mono text-2xl font-black">
              {activeReserved.toFixed(4)} ETH
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {hasActivePosition ? "Used by open position" : "No open position"}
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-500">
              <Activity size={15} />
              {isSepolia ? "Closed Positions" : "Realized P&L"}
            </div>
            <p
              className={`mt-3 font-mono text-2xl font-black ${
                tradeHistory.reduce((sum, trade) => sum + trade.pnl, 0) >= 0
                  ? "text-emerald-400"
                  : "text-rose-400"
              }`}
            >
              {isSepolia
                ? onchain.error || onchain.isLoadingPositions
                  ? "Unavailable"
                  : `${activeHistory.length} confirmed`
                : `${formatSigned(tradeHistory.reduce((sum, trade) => sum + trade.pnl, 0))} ETH`}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {isSepolia
                ? "On-chain position status"
                : `${tradeHistory.length} closed trade(s)`}
            </p>
          </div>
        </section>

        {/* MAIN TRADING AREA */}
        <div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(320px,3fr)]">
          {/* PRICE CHART */}
          <section className="min-w-0 rounded-3xl border border-white/[0.08] bg-zinc-950/90 p-5 shadow-2xl md:p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-extrabold uppercase tracking-widest text-zinc-200">
                  Floor Price Analytics
                </h2>
                <p className="mt-1 text-xs text-zinc-500">
                  Historical marketplace floor prices
                </p>
              </div>

              <div className="flex gap-1 rounded-2xl border border-zinc-800 bg-black/60 p-1">
                {(["1D", "1W", "1M", "ALL"] as Timeframe[]).map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => setTimeframe(tf)}
                    className={`rounded-xl px-3 py-2 text-xs font-black transition ${
                      timeframe === tf
                        ? "bg-lime-400 text-black"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-[350px] w-full min-w-0 md:h-[460px] xl:h-[520px]">
              {!loading && visibleChartData.length > 1 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={visibleChartData}>
                    <defs>
                      <linearGradient id="neonGlow" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="0%"
                          stopColor="#a3e635"
                          stopOpacity={0.35}
                        />
                        <stop
                          offset="100%"
                          stopColor="#a3e635"
                          stopOpacity={0}
                        />
                      </linearGradient>
                    </defs>

                    <CartesianGrid
                      stroke="#27272a"
                      strokeDasharray="3 3"
                      vertical={false}
                    />

                    <XAxis
                      dataKey="timestamp"
                      type="number"
                      scale="time"
                      domain={["dataMin", "dataMax"]}
                      tickFormatter={(value: number) =>
                        timeframe === "1D"
                          ? new Date(value).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : new Date(value).toLocaleDateString()
                      }
                      stroke="#52525b"
                      fontSize={10}
                      tickLine={false}
                      axisLine={false}
                      minTickGap={30}
                    />

                    <YAxis
                      domain={["auto", "auto"]}
                      stroke="#52525b"
                      fontSize={10}
                      tickLine={false}
                      axisLine={false}
                      orientation="right"
                      tickFormatter={(value: number) => formatPrice(value, 4)}
                    />

                    <Tooltip
                      labelFormatter={(value) =>
                        new Date(Number(value)).toLocaleString()
                      }
                      labelStyle={{ color: "#a1a1aa" }}
                      formatter={(value) => [
                        `${Number(value).toFixed(5)} ETH`,
                        "Floor price",
                      ]}
                      contentStyle={{
                        backgroundColor: "#09090b",
                        borderColor: "#27272a",
                        borderRadius: "12px",
                        color: "#fff",
                      }}
                    />

                    <Area
                      type="stepAfter"
                      dataKey="price"
                      stroke="#a3e635"
                      strokeWidth={2}
                      fill="url(#neonGlow)"
                      isAnimationActive={false}
                      dot={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
                  <Activity size={32} className="text-zinc-600" />
                  <p className="font-semibold text-zinc-300">
                    {loading
                      ? "Loading market data..."
                      : "Historical price data unavailable"}
                  </p>
                  <p className="max-w-xs text-xs text-zinc-500">
                    The chart requires at least two valid historical floor price
                    observations for the selected timeframe.
                  </p>
                </div>
              )}
            </div>

            <p className="mt-3 text-xs leading-5 text-zinc-500">
              Historical NFT floor prices provided by OpenSea. Floor prices
              represent marketplace listings, not executed trade prices. Data
              gaps may occur when historical observations are unavailable.
            </p>
          </section>

          {/* ORDER PANEL */}
          <section className="min-w-0 space-y-5 rounded-3xl border border-white/[0.08] bg-zinc-950/90 p-5 shadow-2xl md:p-6">
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-widest">
                {isSepolia ? "Sepolia On-Chain Trade" : "Paper Trade"}
              </h2>
              <p className="mt-1 text-xs text-zinc-500">
                {isSepolia
                  ? "On-chain transactions use deposited Sepolia ETH."
                  : "No real funds or NFTs are used."}
              </p>
            </div>

            {/* LIVE CONTRACT BALANCE: informational until order execution is wired on-chain */}
            <div className="rounded-xl border border-lime-400/20 bg-lime-400/[0.05] p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-lime-300">
                  Sepolia deposited margin
                </span>
                <span className="font-mono font-bold text-white">
                  {!contractAccount.isReady
                    ? "Connect wallet on Sepolia"
                    : contractAccount.error
                      ? "Unable to read contract"
                      : contractAccount.availableETH === undefined
                        ? "Loading..."
                        : `${Number(contractAccount.availableETH).toFixed(5)} ETH`}
                </span>
              </div>
              <p className="mt-2 leading-5 text-zinc-400">
                {isSepolia
                  ? "Sepolia orders require wallet confirmation and fresh signed prices."
                  : "Paper mode uses a separate 5 ETH virtual account."}
              </p>
            </div>

            {/* SIDE SWITCHER */}
            <div className="grid grid-cols-2 gap-2 rounded-2xl border border-zinc-800 bg-black/80 p-1.5">
              <button
                type="button"
                disabled={hasActivePosition || tradeBusy}
                onClick={() => setPositionType("long")}
                className={`flex items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-black transition disabled:cursor-not-allowed ${
                  positionType === "long"
                    ? "bg-emerald-500 text-black"
                    : "text-zinc-500 hover:text-white"
                }`}
              >
                <TrendingUp size={16} />
                LONG
              </button>

              <button
                type="button"
                disabled={hasActivePosition || tradeBusy}
                onClick={() => setPositionType("short")}
                className={`flex items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-black transition disabled:cursor-not-allowed ${
                  positionType === "short"
                    ? "bg-rose-500 text-white"
                    : "text-zinc-500 hover:text-white"
                }`}
              >
                <TrendingDown size={16} />
                SHORT
              </button>
            </div>

            {/* LEVERAGE */}
            <div className="space-y-3 rounded-2xl border border-zinc-800/70 bg-black/40 p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
                  <Zap size={14} className="text-lime-400" />
                  Leverage
                </span>

                <span className="rounded-lg border border-lime-400/20 bg-lime-400/10 px-2.5 py-1 font-mono text-sm font-black text-lime-400">
                  {leverage}x
                </span>
              </div>

              <input
                type="range"
                min={1}
                max={25}
                step={1}
                value={leverage}
                disabled={hasActivePosition || tradeBusy}
                onChange={(event) => setLeverage(Number(event.target.value))}
                className="h-2 w-full cursor-pointer accent-lime-400 disabled:cursor-not-allowed"
              />

              <div className="flex justify-between px-1 font-mono text-[10px] font-bold text-zinc-500">
                <span>1x</span>
                <span>5x</span>
                <span>10x</span>
                <span>15x</span>
                <span>25x</span>
              </div>
            </div>

            {/* MARGIN INPUT */}
            <div className="space-y-2">
              <div className="flex justify-between gap-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
                <label htmlFor="trade-margin">Margin Amount</label>
                <span className="text-zinc-500">
                  Available: {activeBalance.toFixed(4)} ETH
                </span>
              </div>

              <div className="relative">
                <input
                  id="trade-margin"
                  type="number"
                  min="0"
                  step="0.0001"
                  placeholder="0.0000"
                  value={amount}
                  disabled={hasActivePosition || tradeBusy}
                  onChange={(event) => {
                    setAmount(event.target.value);
                    setTradeMessage("");
                  }}
                  className="h-14 w-full rounded-2xl border border-zinc-800 bg-black/80 px-4 pr-16 text-right font-mono text-lg font-bold outline-none transition focus:border-lime-400 disabled:opacity-50"
                />

                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-zinc-500">
                  ETH
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {[0.25, 0.5, 0.75, 1].map((percent) => (
                  <button
                    key={percent}
                    type="button"
                    disabled={
                      hasActivePosition || activeBalance <= 0 || tradeBusy
                    }
                    onClick={() => handleQuickPercent(percent)}
                    className="rounded-xl border border-zinc-800 bg-zinc-900 py-2 text-[11px] font-bold text-zinc-400 transition hover:border-zinc-700 hover:text-white disabled:opacity-40"
                  >
                    {percent * 100}%
                  </button>
                ))}
              </div>
            </div>

            {/* ORDER SUMMARY */}
            <div className="space-y-3 rounded-2xl border border-zinc-800/80 bg-black/60 p-4 text-xs">
              <div className="flex justify-between text-zinc-400">
                <span>Position Size</span>
                <span className="font-mono font-bold text-white">
                  {(Math.max(0, Number(amount) || 0) * leverage).toFixed(4)} ETH
                </span>
              </div>

              <div className="flex justify-between text-zinc-400">
                <span>Market Price</span>
                <span className="font-mono font-bold text-white">
                  {floorPrice > 0
                    ? `${formatPrice(floorPrice)} ETH`
                    : "Unavailable"}
                </span>
              </div>

              <div className="flex justify-between text-zinc-400">
                <span>Estimated Liquidation</span>
                <span className="font-mono font-bold text-rose-400">
                  {floorPrice > 0 && leverage > 1 / MAINTENANCE_MARGIN_RATE
                    ? "N/A"
                    : floorPrice > 0
                      ? positionType === "long"
                        ? `${formatPrice(
                            floorPrice *
                              (1 - 1 / leverage + MAINTENANCE_MARGIN_RATE),
                          )} ETH`
                        : `${formatPrice(
                            floorPrice *
                              (1 + 1 / leverage - MAINTENANCE_MARGIN_RATE),
                          )} ETH`
                      : "N/A"}
                </span>
              </div>

              <div className="border-t border-zinc-800 pt-3">
                <div className="flex items-center justify-between text-zinc-400">
                  <span>Estimated P&L at +1% price move</span>
                  <span className="font-mono font-bold text-emerald-400">
                    {(
                      Math.max(0, Number(amount) || 0) *
                      leverage *
                      0.01
                    ).toFixed(4)}{" "}
                    ETH
                  </span>
                </div>
                <p className="mt-1 text-[10px] leading-4 text-zinc-600">
                  A 1% move against your position has the opposite effect. Fees
                  and slippage are excluded.
                </p>
              </div>
            </div>

            {/* ORDER FEEDBACK */}
            {activeMessage && (
              <div className="rounded-xl border border-zinc-800 bg-black/70 p-3 text-xs leading-5 text-zinc-300">
                {activeMessage}
              </div>
            )}

            {/* Show the exact reason the trade button is disabled. */}
            {tradeBlockReason && !hasActivePosition && (
              <p
                role="status"
                className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-5 text-amber-200"
              >
                {tradeBlockReason}
              </p>
            )}

            {/* OPEN POSITION */}
            {isSepolia && onchainPosition ? (
              <div className="space-y-4 rounded-2xl border border-lime-400/20 bg-black/70 p-4">
                <p className="text-sm font-black text-lime-400">
                  On-Chain Open Position #{onchainPosition.id.toString()}
                </p>
                <div className="grid grid-cols-2 gap-3 text-xs text-zinc-300">
                  <span>Side: {onchainPosition.isLong ? "LONG" : "SHORT"}</span>
                  <span>Leverage: {onchainPosition.leverage.toString()}x</span>
                  <span>
                    Margin:{" "}
                    {Number(formatEther(onchainPosition.margin)).toFixed(5)} ETH
                  </span>
                  <span>
                    Entry:{" "}
                    {Number(formatEther(onchainPosition.entryPrice)).toFixed(5)}{" "}
                    ETH
                  </span>
                </div>
                <p className="text-xs text-zinc-500">
                  Position data comes from your deployed Sepolia contract.
                  Displayed market price is informational.
                </p>
                <button
                  type="button"
                  disabled={onchain.isBusy || Boolean(priceError)}
                  onClick={() => void handleCloseOrder()}
                  className="h-12 w-full rounded-xl bg-white font-black text-black disabled:opacity-40"
                >
                  {onchain.isBusy ? "Confirming..." : "Close On-Chain Position"}
                </button>
              </div>
            ) : !isSepolia && position ? (
              <div className="space-y-4 rounded-2xl border border-zinc-800 bg-black/70 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                    Open Position
                  </span>

                  <span
                    className={`rounded-full px-2 py-1 text-[10px] font-black ${
                      position.side === "long"
                        ? "bg-emerald-400/10 text-emerald-400"
                        : "bg-rose-400/10 text-rose-400"
                    }`}
                  >
                    {position.side.toUpperCase()} {position.leverage}x
                  </span>
                </div>

                <div>
                  <p className="text-xs text-zinc-500">Unrealized P&L</p>
                  <p
                    className={`mt-1 break-words font-mono text-2xl font-black ${
                      unrealizedPnl >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {formatSigned(unrealizedPnl)} ETH
                  </p>

                  <p
                    className={`mt-1 text-xs font-bold ${
                      returnOnMargin >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {formatSigned(returnOnMargin, 2)}% on margin
                  </p>
                </div>

                <div className="space-y-2 border-t border-zinc-800 pt-3">
                  <div className="flex justify-between text-xs text-zinc-400">
                    <span>Entry Price</span>
                    <span className="font-mono text-white">
                      {formatPrice(position.entryPrice)} ETH
                    </span>
                  </div>

                  <div className="flex justify-between text-xs text-zinc-400">
                    <span>Current Price</span>
                    <span className="font-mono text-white">
                      {formatPrice(floorPrice)} ETH
                    </span>
                  </div>

                  <div className="flex justify-between text-xs text-zinc-400">
                    <span>Position Size</span>
                    <span className="font-mono text-white">
                      {positionNotional.toFixed(4)} ETH
                    </span>
                  </div>

                  <div className="flex justify-between text-xs text-zinc-400">
                    <span>Est. Liquidation Price</span>
                    <span className="font-mono text-rose-400">
                      {estimatedLiquidationPrice > 0
                        ? `${formatPrice(estimatedLiquidationPrice)} ETH`
                        : "N/A"}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={floorPrice <= 0 || isTrading}
                  onClick={() => closeTrade("manual")}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-white font-black text-black transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <X size={17} />
                  {isTrading ? "Closing..." : "Close Position"}
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={Boolean(tradeBlockReason)}
                onClick={() => void handleOpenOrder()}
                className={`flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-base font-black uppercase tracking-wider transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 ${
                  positionType === "long"
                    ? "bg-lime-400 text-black hover:bg-lime-300"
                    : "bg-rose-500 text-white hover:bg-rose-600"
                }`}
              >
                {tradeBusy
                  ? "Confirming..."
                  : positionType === "long"
                    ? "Open Long"
                    : "Open Short"}
                <ArrowUpRight size={20} />
              </button>
            )}

            <p className="text-[10px] leading-4 text-zinc-600">
              {isSepolia
                ? "Sepolia trades use signed NFT prices and confirmed on-chain transactions. Testnet only."
                : "Simulation only. Prices may be delayed, and NFT floor prices do not guarantee execution."}
            </p>
          </section>
        </div>

        {/* TRADE HISTORY SECTION */}
        <section className="rounded-3xl border border-white/[0.08] bg-zinc-950/90 p-5 shadow-2xl md:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-widest text-zinc-200">
                Trade History
              </h2>
              <p className="mt-1 text-xs text-zinc-500">
                {isSepolia
                  ? "Confirmed on-chain positions for this collection"
                  : "Completed paper trades for this session"}
              </p>
            </div>

            {!isSepolia && (
              <button
                type="button"
                onClick={resetAccount}
                className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-bold text-zinc-400 transition hover:border-zinc-700 hover:text-white"
              >
                Reset Demo Account
              </button>
            )}
          </div>

          {/* Table container with horizontal scrolling safety for smaller screens */}
          <div className="w-full overflow-x-auto">
            {isSepolia ? (
              <div className="space-y-2">
                {onchain.isLoadingPositions && (
                  <p className="text-xs text-zinc-400">
                    Loading on-chain positions...
                  </p>
                )}
                {onchain.error && (
                  <p className="text-xs text-rose-400">{onchain.error}</p>
                )}
                {onchain.error && (
                  <button
                    type="button"
                    onClick={onchain.refreshPositions}
                    className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-lime-400"
                  >
                    Retry positions
                  </button>
                )}
                {onchain.positions.map((p) => (
                  <div
                    key={p.id.toString()}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-black p-3 text-xs"
                  >
                    <span>
                      #{p.id.toString()} · {p.isLong ? "LONG" : "SHORT"} ·{" "}
                      {p.leverage.toString()}x
                    </span>
                    <span>
                      {Number(formatEther(p.margin)).toFixed(5)} ETH margin
                    </span>
                    <span
                      className={p.isOpen ? "text-lime-400" : "text-zinc-500"}
                    >
                      {p.isOpen ? "OPEN" : "CLOSED"}
                    </span>
                    {p.isOpen && (
                      <button
                        type="button"
                        disabled={onchain.isBusy || Boolean(priceError)}
                        onClick={async () => {
                          await onchain.closeTrade(p.id);
                          void contractAccount.refetch();
                        }}
                        className="rounded-lg bg-zinc-200 px-3 py-2 font-bold text-black disabled:opacity-40"
                      >
                        Close
                      </button>
                    )}
                  </div>
                ))}
                {!onchain.isLoadingPositions &&
                  !onchain.error &&
                  onchain.positions.length === 0 && (
                    <p className="py-6 text-center text-xs text-zinc-500">
                      No on-chain positions found for this collection.
                    </p>
                  )}
              </div>
            ) : tradeHistory.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                <Activity size={32} className="text-zinc-600" />
                <p className="font-semibold text-zinc-300">
                  No completed trades yet
                </p>
                <p className="max-w-xs text-xs text-zinc-500">
                  Open and close a position to see your results here.
                </p>
              </div>
            ) : (
              <table className="w-full text-left font-mono text-xs">
                <thead>
                  <tr className="border-b border-zinc-800 text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                    <th className="pb-3 pr-4">Collection</th>
                    <th className="pb-3 pr-4">Side</th>
                    <th className="pb-3 pr-4">Leverage</th>
                    <th className="pb-3 pr-4">Entry</th>
                    <th className="pb-3 pr-4">Exit</th>
                    <th className="pb-3 pr-4">Margin</th>
                    <th className="pb-3 pr-4">Realized P&L</th>
                    <th className="pb-3">Closed At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-900">
                  {tradeHistory.map((trade) => (
                    <tr key={trade.id} className="hover:bg-zinc-900/40">
                      <td className="py-3 pr-4 font-sans font-bold text-white">
                        {getCollectionName(trade.slug)}
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`font-bold ${
                            trade.side === "long"
                              ? "text-emerald-400"
                              : "text-rose-400"
                          }`}
                        >
                          {trade.side.toUpperCase()}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-zinc-300">
                        {trade.leverage}x
                      </td>
                      <td className="py-3 pr-4 text-zinc-300">
                        {formatPrice(trade.entryPrice)} ETH
                      </td>
                      <td className="py-3 pr-4 text-zinc-300">
                        {formatPrice(trade.exitPrice)} ETH
                      </td>
                      <td className="py-3 pr-4 text-zinc-300">
                        {trade.margin.toFixed(4)} ETH
                      </td>
                      <td
                        className={`py-3 pr-4 font-bold ${trade.pnl >= 0 ? "text-emerald-400" : "text-rose-400"}`}
                      >
                        {formatSigned(trade.pnl)} ETH
                      </td>
                      <td className="py-3 text-zinc-500">
                        {new Date(trade.closedAt).toLocaleTimeString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* SIMULATOR DISCLAIMER */}
        <footer className="rounded-2xl border border-zinc-800/80 bg-zinc-950 p-4 text-xs leading-5 text-zinc-500">
          <p className="font-bold text-zinc-300">
            {isSepolia ? "Sepolia testnet mode" : "Paper trading mode"}
          </p>
          <p className="mt-1">
            {isSepolia
              ? "On-chain testnet trading uses contract-held ETH. This prototype is unaudited. Profitable closes require free contract liquidity; automated liquidation is not configured."
              : "This simulator uses virtual ETH. No real orders are submitted."}
          </p>
        </footer>
      </div>
    </div>
  );
}
