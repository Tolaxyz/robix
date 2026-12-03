"use client";

import { useEffect, useState, useId } from "react";
import Link from "next/link";

import {
  BadgeCheck,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  Minus,
  Activity,
} from "lucide-react";

interface Collection {
  name: string;
  slug: string;
  subtitle?: string;
  imageUrl?: string;
  defaultFloor?: number;
  defaultVolume?: number;
  defaultChange?: number;
}

interface CollectionRowProps {
  collection: Collection;
}

interface CollectionStats {
  floor_price: number;
  volume: number | null;
  change_24h: number | null;
  currency: string;
  volume_currency?: string | null;
  image_url?: string | null;
  source?: string;
}

interface PricePoint {
  timestamp: number;
  price: number;
}

interface ApiResponse {
  success: boolean;
  total?: CollectionStats;
  history?: PricePoint[];
  history_timeframe?: string;
  history_fallback?: boolean;
  history_label?: string;
  history_change?: number | null;
  fallback_reason?: string | null;
  warning?: string;
  error?: string;
}

function formatNumber(value: number | null | undefined, decimals = 4) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "N/A";
  }

  return value.toLocaleString("en-US", {
    maximumFractionDigits: decimals,
  });
}

function Sparkline({
  history,
  change,
  label,
}: {
  history: PricePoint[];
  change: number | null;
  label: string;
}) {
  const gradientId = useId();

  const points = history
    .filter(
      (point) =>
        Number.isFinite(point.price) &&
        point.price > 0 &&
        Number.isFinite(point.timestamp),
    )
    .sort((a, b) => a.timestamp - b.timestamp);

  if (points.length < 2) {
    return (
      <div className="flex h-16 items-center justify-center gap-2 text-xs text-zinc-600">
        <Activity size={14} />
        Historical price data unavailable
      </div>
    );
  }

  const width = 600;
  const height = 65;
  const padding = 5;

  const prices = points.map((point) => point.price);

  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min;

  const firstTime = points[0].timestamp;
  const lastTime = points[points.length - 1].timestamp;

  const timeRange = lastTime - firstTime || 1;

  const coordinates = points.map((point) => {
    const x =
      padding +
      ((point.timestamp - firstTime) / timeRange) * (width - padding * 2);

    const y =
      range === 0
        ? height / 2
        : height -
          padding -
          ((point.price - min) / range) * (height - padding * 2);

    return { x, y };
  });

  const path = coordinates
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
    .join(" ");

  const first = coordinates[0];
  const last = coordinates[coordinates.length - 1];

  const areaPath =
    `${path} L ${last.x} ${height} ` + `L ${first.x} ${height} Z`;

  const color =
    change === null || change === 0
      ? "#71717a"
      : change > 0
        ? "#a3e635"
        : "#fb7185";

  return (
    <div className="w-full overflow-hidden">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="h-16 w-full"
        role="img"
        aria-label="Historical NFT floor price chart"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.2" />

            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>

        <path d={areaPath} fill={`url(#${gradientId})`} />

        <path
          d={path}
          fill="none"
          stroke={color}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />

        <circle
          cx={last.x}
          cy={last.y}
          r="3"
          fill={color}
          className="motion-safe:animate-pulse"
        />
      </svg>

      <div className="mt-1 flex justify-between text-[9px] text-zinc-600">
        <span>{label}</span>
        <span>LATEST</span>
      </div>
    </div>
  );
}

export default function CollectionRow({ collection }: CollectionRowProps) {
  const { name, slug, subtitle = "", imageUrl = "" } = collection;

  const [stats, setStats] = useState<CollectionStats | null>(null);

  const [history, setHistory] = useState<PricePoint[]>([]);

  const [chartLabel, setChartLabel] = useState("24H PRICE HISTORY");
  const [chartChange, setChartChange] = useState<number | null>(null);
  const [chartFallback, setChartFallback] = useState(false);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    let inProgress = false;

    setStats(null);
    setHistory([]);
    setChartLabel("24H PRICE HISTORY");
    setChartChange(null);
    setChartFallback(false);
    setLoading(true);
    setError("");

    async function loadStats() {
      if (inProgress || controller.signal.aborted) {
        return;
      }

      inProgress = true;

      try {
        const response = await fetch(
          `/api/opensea/${encodeURIComponent(slug)}?timeframe=1D`,
          {
            cache: "no-store",
            signal: controller.signal,
          },
        );

        const data: ApiResponse = await response.json();

        if (
          !response.ok ||
          !data.success ||
          !data.total ||
          data.total.source !== "opensea"
        ) {
          throw new Error(data.error || "Market data unavailable");
        }

        if (controller.signal.aborted) return;

        setStats(data.total);

        const points = (Array.isArray(data.history) ? data.history : [])
          .filter(
            (point) =>
              Number.isFinite(point.timestamp) &&
              Number.isFinite(point.price) &&
              point.price > 0,
          )
          .sort((a, b) => a.timestamp - b.timestamp);

        setHistory(points);

        const fallback =
          data.history_fallback === true || data.history_timeframe === "1W";

        setChartFallback(fallback);
        setChartLabel(fallback ? "7-DAY PRICE HISTORY" : "24H PRICE HISTORY");

        const observedChange =
          points.length >= 2
            ? ((points[points.length - 1].price - points[0].price) /
                points[0].price) *
              100
            : null;

        setChartChange(
          typeof data.history_change === "number" &&
            Number.isFinite(data.history_change)
            ? data.history_change
            : observedChange !== null && Number.isFinite(observedChange)
              ? observedChange
              : null,
        );

        setError("");
      } catch (cause) {
        if (controller.signal.aborted) return;

        setError(
          cause instanceof Error ? cause.message : "Market data unavailable",
        );

        // Do not replace unavailable prices with fake zeros.
        setStats(null);
        setHistory([]);
        setChartChange(null);
        setChartFallback(false);
        setChartLabel("24H PRICE HISTORY");
      } finally {
        inProgress = false;

        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadStats();

    const interval = window.setInterval(loadStats, 60_000);

    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, [slug]);

  const floorPrice = stats?.floor_price ?? null;

  const volume = stats?.volume ?? null;

  const change24h =
    typeof stats?.change_24h === "number" && Number.isFinite(stats.change_24h)
      ? stats.change_24h
      : null;

  const currency = stats?.currency || "ETH";

  const volumeCurrency = stats?.volume_currency || "";

  const displayImage = imageUrl || stats?.image_url || "";

  useEffect(() => {
    setImgError(false);
  }, [displayImage]);

  const changeColor =
    change24h === null || change24h === 0
      ? "text-zinc-400"
      : change24h > 0
        ? "text-lime-400"
        : "text-rose-500";

  const initials = name
    .split(" ")
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="relative mb-4 w-full space-y-5 overflow-hidden rounded-3xl border border-white/[0.08] bg-zinc-900/70 p-5 shadow-2xl backdrop-blur-xl transition-all duration-300 hover:border-lime-500/30 sm:p-6">
      {/* COLLECTION HEADER */}

      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-zinc-700/80 bg-zinc-900">
            {!imgError && displayImage ? (
              <img
                src={displayImage}
                alt={`${name} collection`}
                className="h-full w-full object-cover transition-transform duration-500 hover:scale-110"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-lime-400/10">
                <span className="text-lg font-black text-lime-400">
                  {initials}
                </span>
              </div>
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-lg font-black uppercase tracking-wider text-white md:text-2xl">
                {name}
              </h2>

              <BadgeCheck
                className="shrink-0 fill-lime-400/20 text-lime-400"
                size={20}
              />
            </div>

            {subtitle && (
              <p className="mt-0.5 text-xs font-medium text-zinc-400">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <Link
          href={`/trade/${encodeURIComponent(slug)}`}
          className="flex shrink-0 items-center gap-1 rounded-xl border border-lime-400/20 bg-lime-400/10 px-3 py-2.5 text-xs font-black text-lime-400 transition hover:bg-lime-400/20 hover:text-lime-300 sm:px-4"
        >
          Trade Now
          <ArrowRight size={14} />
        </Link>
      </div>

      {/* MARKET STATISTICS */}

      <div className="grid grid-cols-3 gap-3 border-t border-zinc-800/80 pt-4 sm:gap-4">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
            Floor Price
          </p>

          <p className="mt-1 break-words font-mono text-sm font-black text-white md:text-xl">
            {loading
              ? "..."
              : floorPrice === null
                ? "N/A"
                : `${formatNumber(floorPrice, 6)} ${currency}`}
          </p>
        </div>

        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
            24H Change
          </p>

          <div
            className={`mt-1 flex items-center gap-1 font-mono text-sm font-black md:text-xl ${changeColor}`}
          >
            {loading ? (
              "..."
            ) : change24h === null ? (
              "N/A"
            ) : (
              <>
                {change24h > 0 ? (
                  <TrendingUp size={16} />
                ) : change24h < 0 ? (
                  <TrendingDown size={16} />
                ) : (
                  <Minus size={16} />
                )}

                <span>
                  {change24h > 0 ? "+" : ""}
                  {change24h.toFixed(2)}%
                </span>
              </>
            )}
          </div>
        </div>

        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
            24H Volume
          </p>

          <p className="mt-1 break-words font-mono text-sm font-black text-white md:text-xl">
            {loading
              ? "..."
              : volume === null || !volumeCurrency
                ? "N/A"
                : `${formatNumber(volume, 6)} ${volumeCurrency}`}
          </p>
        </div>
      </div>

      {/* HISTORICAL FLOOR PRICE CHART */}

      {!loading && (
        <div className="space-y-2">
          {history.length >= 2 && (
            <div className="flex items-center justify-between gap-2 text-[10px]">
              <span className="text-zinc-500">{chartLabel}</span>
              <span
                className={
                  chartChange === null || chartChange === 0
                    ? "text-zinc-400"
                    : chartChange > 0
                      ? "text-lime-400"
                      : "text-rose-500"
                }
              >
                {chartChange === null
                  ? "N/A"
                  : `${chartChange > 0 ? "+" : ""}${chartChange.toFixed(2)}%`}
                {" · Observed change"}
              </span>
            </div>
          )}
          <Sparkline
            history={history}
            change={chartChange}
            label={chartLabel}
          />
          {chartFallback && history.length >= 2 && (
            <p className="text-[10px] text-zinc-500">
              Limited daily observations. Showing seven-day floor price history.
            </p>
          )}
        </div>
      )}

      {/* MARKET DATA STATUS */}

      {error ? (
        <p role="status" className="text-xs text-rose-400">
          {error}
        </p>
      ) : (
        !loading && (
          <div className="flex items-center gap-2 text-[10px] text-zinc-500">
            <span className="h-1.5 w-1.5 rounded-full bg-lime-400 motion-safe:animate-pulse" />
            OpenSea market feed · Updates every 60s
          </div>
        )
      )}
    </div>
  );
}
