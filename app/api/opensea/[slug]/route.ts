import { NextResponse } from "next/server";

// =================================================
// SUPPORTED COLLECTIONS
// =================================================

const VALID_COLLECTIONS = new Set([
  "stonkbrokers-434284142",
  "coattailbrokers",
  "ccff00-161927574",
  "cityofstonks",
]);

const BASE_URL = "https://api.opensea.io/api/v2/collections";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

const TIMEFRAMES: Record<string, string> = {
  "1D": "one_day",
  "1W": "seven_days",
  "1M": "thirty_days",
  ALL: "all_time",
};

// =================================================
// TYPES
// =================================================

interface OpenSeaStats {
  total?: {
    floor_price?: number | string;
    floor_price_symbol?: string;
    volume?: number | string;
    volume_symbol?: string;
  };

  intervals?: {
    interval: string;
    volume?: number | string;
    volume_symbol?: string;
    sales?: number | string;
  }[];
}

interface FloorHistory {
  floor_prices?: {
    time: number | string;
    token_unit: number | string | null;
    usd_price?: number | string | null;
    symbol?: string | null;
    chain?: string | null;
  }[];
}

interface CollectionMetadata {
  name?: string;
  image_url?: string;
}

type PricePoint = {
  timestamp: number;
  price: number;
};

// =================================================
// NUMBER VALIDATION
// =================================================

function validNumber(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") {
    return null;
  }

  if (typeof value === "string" && value.trim() === "") {
    return null;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : null;
}

// =================================================
// HISTORICAL PRICE NORMALIZATION
// =================================================

function normalizeHistory(
  data: FloorHistory | null,
  currency: string,
): PricePoint[] {
  const points = new Map<number, PricePoint>();

  const observations = Array.isArray(data?.floor_prices)
    ? data.floor_prices
    : [];

  const now = Date.now();

  for (const item of observations) {
    const price = validNumber(item.token_unit);
    const time = validNumber(item.time);

    if (price === null || price <= 0 || time === null || time <= 0) {
      continue;
    }

    // Only accept supported Robinhood Chain data.

    if (item.chain && item.chain.toLowerCase() !== "robinhood") {
      continue;
    }

    // OpenSea sometimes returns symbol: null.
    // Accept missing symbols for supported ETH collections.

    const symbol =
      typeof item.symbol === "string" ? item.symbol.trim().toUpperCase() : "";

    if (symbol && symbol !== currency.toUpperCase()) {
      continue;
    }

    if (!symbol && currency.toUpperCase() !== "ETH") {
      continue;
    }

    // Convert Unix seconds into milliseconds.

    const timestamp = Math.round(time < 1e12 ? time * 1000 : time);

    // Reject invalid and future timestamps.

    if (timestamp <= 0 || timestamp > now) {
      continue;
    }

    // Remove duplicate timestamps.

    points.set(timestamp, {
      timestamp,
      price,
    });
  }

  return [...points.values()].sort((a, b) => a.timestamp - b.timestamp);
}

// =================================================
// MERGE HISTORICAL OBSERVATIONS
// =================================================

function mergeHistory(...histories: PricePoint[][]): PricePoint[] {
  const combined = new Map<number, PricePoint>();

  for (const history of histories) {
    for (const point of history) {
      combined.set(point.timestamp, point);
    }
  }

  return [...combined.values()].sort((a, b) => a.timestamp - b.timestamp);
}

// =================================================
// FILTER HISTORICAL TIME WINDOW
// =================================================

function filterHistory(
  history: PricePoint[],
  start: number,
  end: number,
): PricePoint[] {
  return history.filter(
    (point) => point.timestamp >= start && point.timestamp <= end,
  );
}

// =================================================
// CALCULATE 24-HOUR FLOOR PRICE CHANGE
// =================================================

function calculate24hChange(
  currentPrice: number,
  history: PricePoint[],
  now: number,
): number | null {
  if (
    !Number.isFinite(currentPrice) ||
    currentPrice <= 0 ||
    history.length === 0
  ) {
    return null;
  }

  const target = now - DAY_MS;

  const closest = history.reduce((best, point) =>
    Math.abs(point.timestamp - target) < Math.abs(best.timestamp - target)
      ? point
      : best,
  );

  // Preserve the original 30-minute tolerance.
  // Never substitute weekly change for daily change.

  const tolerance = 30 * 60 * 1000;

  if (Math.abs(closest.timestamp - target) > tolerance || closest.price <= 0) {
    return null;
  }

  const change = ((currentPrice - closest.price) / closest.price) * 100;

  return Number.isFinite(change) ? change : null;
}

// =================================================
// OPENSEA FETCH HELPER
// =================================================

async function fetchOpenSea<T>(
  url: string,
  apiKey: string,
  revalidate: number,
): Promise<T> {
  const response = await fetch(url, {
    method: "GET",

    headers: {
      Accept: "application/json",
      "X-API-KEY": apiKey,
    },

    next: {
      revalidate,
    },

    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    console.warn("[ROBIX] OpenSea request failed:", response.status, url);

    throw new Error(`OpenSea API returned ${response.status}`);
  }

  return (await response.json()) as T;
}

// =================================================
// HISTORICAL DATA FETCHER
// =================================================

async function fetchHistory(
  base: string,
  timeframe: string,
  apiKey: string,
): Promise<FloorHistory | null> {
  const historyUrl = `${base}/floor_prices?timeframe=${encodeURIComponent(timeframe)}`;

  try {
    const data = await fetchOpenSea<FloorHistory>(historyUrl, apiKey, 60);

    console.log(
      "[ROBIX] Historical data:",
      timeframe,
      "Points:",
      Array.isArray(data.floor_prices) ? data.floor_prices.length : 0,
    );

    return data;
  } catch (error) {
    console.warn(
      "[ROBIX] Historical data unavailable:",
      timeframe,
      error instanceof Error ? error.message : "Unknown error",
    );

    return null;
  }
}

// =================================================
// API ROUTE
// =================================================

export async function GET(
  request: Request,
  context: {
    params: Promise<{ slug: string }>;
  },
) {
  const { slug: rawSlug } = await context.params;

  const slug = rawSlug.toLowerCase().trim();

  // =================================================
  // VALIDATE COLLECTION
  // =================================================

  if (!VALID_COLLECTIONS.has(slug)) {
    return NextResponse.json(
      {
        success: false,
        error: "Collection not supported",
        slug,
      },
      { status: 404 },
    );
  }

  // =================================================
  // VALIDATE API KEY
  // =================================================

  const apiKey = process.env.OPENSEA_API_KEY;

  if (!apiKey) {
    return NextResponse.json(
      {
        success: false,
        error: "OpenSea API key is not configured",
      },
      { status: 500 },
    );
  }

  // =================================================
  // TIMEFRAME SELECTION
  // =================================================

  const url = new URL(request.url);

  const requestedTimeframe =
    url.searchParams.get("timeframe")?.toUpperCase() ?? "1D";

  const timeframe = Object.prototype.hasOwnProperty.call(
    TIMEFRAMES,
    requestedTimeframe,
  )
    ? requestedTimeframe
    : "1D";

  const base = `${BASE_URL}/${encodeURIComponent(slug)}`;

  try {
    // =================================================
    // FETCH MARKET DATA
    // =================================================

    const dailyHistoryPromise = fetchHistory(base, "one_day", apiKey);

    const chartHistoryPromise =
      timeframe === "1D"
        ? dailyHistoryPromise
        : fetchHistory(base, TIMEFRAMES[timeframe], apiKey);

    const [stats, dailyData, metadata, chartResponse] = await Promise.all([
      fetchOpenSea<OpenSeaStats>(`${base}/stats`, apiKey, 15),

      dailyHistoryPromise,

      fetchOpenSea<CollectionMetadata>(base, apiKey, 3600).catch(() => null),

      chartHistoryPromise,
    ]);

    // =================================================
    // CURRENT FLOOR PRICE
    // =================================================

    const floorPrice = validNumber(stats.total?.floor_price);

    const currency =
      stats.total?.floor_price_symbol?.trim().toUpperCase() || "";

    if (floorPrice === null || floorPrice <= 0 || !currency) {
      return NextResponse.json(
        {
          success: false,
          error: "No valid collection floor price",
          slug,
        },
        { status: 502 },
      );
    }

    // =================================================
    // ACTUAL 24-HOUR VOLUME
    // =================================================

    const oneDay = Array.isArray(stats.intervals)
      ? stats.intervals.find((item) => item.interval === "one_day")
      : undefined;

    const rawVolume = validNumber(oneDay?.volume);

    const volumeCurrency =
      oneDay?.volume_symbol?.toUpperCase() ||
      stats.total?.volume_symbol?.toUpperCase() ||
      null;

    const volume =
      rawVolume !== null && rawVolume >= 0 && volumeCurrency ? rawVolume : null;

    // =================================================
    // NORMALIZE HISTORICAL DATA
    // =================================================

    const now = Date.now();

    const normalizedDailyHistory = normalizeHistory(dailyData, currency);

    let dailyHistory = filterHistory(normalizedDailyHistory, now - DAY_MS, now);

    let history = normalizeHistory(chartResponse, currency);

    let historyTimeframe = timeframe;

    let historyFallback = false;

    let fallbackReason: string | null = null;

    let weeklyHistory: PricePoint[] = [];

    // Ensure requested charts stay within their windows.

    if (timeframe === "1D") {
      history = dailyHistory;
    }

    if (timeframe === "1W") {
      history = filterHistory(history, now - WEEK_MS, now);
    }

    if (timeframe === "1M") {
      history = filterHistory(history, now - 30 * DAY_MS, now);
    }

    // =================================================
    // CALCULATE INITIAL DAILY CHANGE
    // =================================================

    let change24h = calculate24hChange(floorPrice, normalizedDailyHistory, now);

    // =================================================
    // INTELLIGENT SEVEN-DAY FALLBACK
    // =================================================

    const needsDailyFallback = change24h === null || dailyHistory.length < 2;

    const needsChartFallback = timeframe === "1D" && history.length < 2;

    if (needsDailyFallback || needsChartFallback) {
      // Reuse the weekly request when possible.

      const weeklyData =
        timeframe === "1W" && chartResponse !== null
          ? chartResponse
          : await fetchHistory(base, "seven_days", apiKey);

      weeklyHistory = normalizeHistory(weeklyData, currency);

      // Merge actual OpenSea observations.

      const combinedHistory = mergeHistory(
        normalizedDailyHistory,
        weeklyHistory,
      );

      // Recalculate the actual 24-hour change.

      change24h = calculate24hChange(floorPrice, combinedHistory, now);

      // Keep daily statistics separate from weekly data.

      dailyHistory = filterHistory(combinedHistory, now - DAY_MS, now);

      // Build a valid seven-day chart.

      weeklyHistory = filterHistory(combinedHistory, now - WEEK_MS, now);

      // =================================================
      // AUTOMATIC CHART TIMEFRAME SWITCH
      // =================================================

      if (timeframe === "1D") {
        if (dailyHistory.length >= 2) {
          // Enough daily observations.
          // Keep the requested daily chart.

          history = dailyHistory;

          historyTimeframe = "1D";

          historyFallback = false;
        } else if (weeklyHistory.length >= 2) {
          // Insufficient daily observations.
          // Display actual seven-day historical prices.

          history = weeklyHistory;

          historyTimeframe = "1W";

          historyFallback = true;

          fallbackReason =
            "Insufficient 24-hour floor price observations. Showing seven-day history instead.";
        } else {
          // Neither timeframe contains enough data.
          // Do not fabricate historical prices.

          history = dailyHistory;
        }
      }
    }

    // =================================================
    // CHART PERIOD CHANGE
    // =================================================

    // This is the change between the first and last
    // actual observations in the displayed chart.
    // It is separate from the 24-hour market change.

    let historyChange: number | null = null;

    if (history.length >= 2) {
      const firstPrice = history[0].price;

      const lastPrice = history[history.length - 1].price;

      if (firstPrice > 0) {
        const change = ((lastPrice - firstPrice) / firstPrice) * 100;

        historyChange = Number.isFinite(change) ? change : null;
      }
    }

    // =================================================
    // 24-HOUR HIGH AND LOW
    // =================================================

    const dailyPrices = dailyHistory.map((point) => point.price);

    const high24h =
      dailyPrices.length > 0 ? Math.max(floorPrice, ...dailyPrices) : null;

    const low24h =
      dailyPrices.length > 0 ? Math.min(floorPrice, ...dailyPrices) : null;

    // =================================================
    // DAILY SALES
    // =================================================

    const rawSales = validNumber(oneDay?.sales);

    const dailySales = rawSales !== null && rawSales >= 0 ? rawSales : null;

    // =================================================
    // CHART METADATA
    // =================================================

    const historyLabels: Record<string, string> = {
      "1D": "24H PRICE HISTORY",
      "1W": "7-DAY PRICE HISTORY",
      "1M": "30-DAY PRICE HISTORY",
      ALL: "ALL-TIME PRICE HISTORY",
    };

    const historyLabel = historyLabels[historyTimeframe] || "PRICE HISTORY";

    const historyStart = history.length > 0 ? history[0].timestamp : null;

    const historyEnd =
      history.length > 0 ? history[history.length - 1].timestamp : null;

    // =================================================
    // DEVELOPMENT LOGGING
    // =================================================

    if (process.env.NODE_ENV === "development") {
      console.log("====================================");

      console.log("ROBIX MARKET DATA");

      console.log("Collection:", slug);

      console.log("Floor price:", floorPrice);

      console.log("Currency:", currency);

      console.log("Requested timeframe:", timeframe);

      console.log("Displayed timeframe:", historyTimeframe);

      console.log("Fallback active:", historyFallback);

      console.log("24H change:", change24h);

      console.log("Chart period change:", historyChange);

      console.log("24H volume:", volume);

      console.log("24H sales:", dailySales);

      console.log("Daily historical points:", dailyHistory.length);

      console.log("Weekly historical points:", weeklyHistory.length);

      console.log("Chart historical points:", history.length);

      console.log("====================================");
    }

    // =================================================
    // API WARNINGS
    // =================================================

    const warnings: string[] = [];

    if (change24h === null) {
      warnings.push("24-hour historical floor price unavailable");
    }

    if (historyFallback && fallbackReason) {
      warnings.push(fallbackReason);
    }

    if (history.length < 2) {
      warnings.push("Insufficient historical chart observations");
    }

    // =================================================
    // FINAL API RESPONSE
    // =================================================

    return NextResponse.json(
      {
        success: true,

        slug,

        // Original requested timeframe.

        timeframe,

        // Actual displayed chart timeframe.

        history_timeframe: historyTimeframe,

        history_fallback: historyFallback,

        history_label: historyLabel,

        history_change: historyChange,

        history_points: history.length,

        history_start: historyStart,

        history_end: historyEnd,

        fallback_reason: fallbackReason,

        updated_at: now,

        warning: warnings.length > 0 ? warnings.join("; ") : undefined,

        total: {
          name: metadata?.name || slug,

          image_url: metadata?.image_url || null,

          floor_price: floorPrice,

          // Actual daily trading volume.

          volume,

          volume_24h: volume,

          volume_currency: volumeCurrency,

          total_volume: validNumber(stats.total?.volume),

          total_volume_currency: stats.total?.volume_symbol || null,

          // Actual 24-hour change only.

          change_24h: change24h,

          sales_24h: dailySales,

          high_24h: high24h,

          low_24h: low24h,

          currency,

          source: "opensea",
        },

        // Real historical price observations.

        history,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    console.error(
      "[ROBIX] OpenSea market request failed:",
      slug,
      error instanceof Error ? error.message : "Unknown error",
    );

    return NextResponse.json(
      {
        success: false,

        slug,

        error: "Unable to retrieve collection market data",
      },
      { status: 502 },
    );
  }
}
