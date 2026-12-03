"use client";

import { useEffect, useState } from "react";
import { useAccount, usePublicClient } from "wagmi";

import {
  isAddress,
  isHex,
  keccak256,
  parseEther,
  stringToBytes,
  type Abi,
  type Address,
  type Hex,
} from "viem";

import {
  NFT_PERPS_ADDRESS,
  NFT_PERPS_ABI,
  SEPOLIA_CHAIN_ID,
} from "@/lib/contracts/nftPerps";

// --------------------------------------------------
// TYPES
// --------------------------------------------------

export type Position = {
  id: bigint;
  trader: Address;
  collectionId: Hex;
  isLong: boolean;
  isOpen: boolean;
  margin: bigint;
  leverage: bigint;
  notional: bigint;
  entryPrice: bigint;
  openedAt: bigint;
};

export type PortfolioPosition = Position & {
  slug?: string;
  price?: bigint;
  pnl?: bigint;
  priceAt?: number;
};

// --------------------------------------------------
// CONFIGURATION
// --------------------------------------------------

const MAX_MVP_POSITIONS = 1000n;
const REFRESH_INTERVAL = 15000;

const slugs = [
  ...new Set(
    (
      process.env.NEXT_PUBLIC_PORTFOLIO_SLUGS ||
      "cityofstonks,stonkbrokers-434284142,ccffoo,coattail-brokers,azuki"
    )
      .split(",")
      .map((slug) => slug.trim())
      .filter(Boolean),
  ),
];

const registry = new Map(
  slugs.map((slug) => [keccak256(stringToBytes(slug)).toLowerCase(), slug]),
);

// --------------------------------------------------
// CONTRACT POSITION DECODER
// --------------------------------------------------

function unpackPosition(raw: unknown): Position {
  if (!raw || typeof raw !== "object") {
    throw new Error("Contract returned an invalid position.");
  }

  const value = raw as Record<string, unknown> | readonly unknown[];

  const field = (name: string, index: number): unknown =>
    Array.isArray(value)
      ? value[index]
      : (value as Record<string, unknown>)[name];

  const trader = field("trader", 1);
  const collectionId = field("collectionId", 2);

  if (typeof trader !== "string" || !isAddress(trader)) {
    throw new Error("Position has an invalid trader address.");
  }

  if (typeof collectionId !== "string" || !isHex(collectionId)) {
    throw new Error("Position has an invalid collection ID.");
  }

  return {
    id: BigInt(field("id", 0) as bigint),
    trader,
    collectionId,
    isLong: Boolean(field("isLong", 3)),
    isOpen: Boolean(field("isOpen", 4)),
    margin: BigInt(field("margin", 5) as bigint),
    leverage: BigInt(field("leverage", 6) as bigint),
    notional: BigInt(field("notional", 7) as bigint),
    entryPrice: BigInt(field("entryPrice", 8) as bigint),
    openedAt: BigInt(field("openedAt", 9) as bigint),
  };
}

// --------------------------------------------------
// PORTFOLIO HOOK
// --------------------------------------------------

export function useNFTPerpsPortfolio() {
  const { address, chainId } = useAccount();

  const client = usePublicClient({
    chainId: SEPOLIA_CHAIN_ID,
  });

  const ready = Boolean(
    address && client && NFT_PERPS_ADDRESS && chainId === SEPOLIA_CHAIN_ID,
  );

  const scope = ready ? address!.toLowerCase() : "";

  const [snapshot, setSnapshot] = useState<{
    scope: string;
    positions: PortfolioPosition[];
    at: number;
  } | null>(null);

  const [failure, setFailure] = useState<{
    scope: string;
    message: string;
  } | null>(null);

  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!ready || !address || !client || !NFT_PERPS_ADDRESS) {
      return;
    }

    const rpc = client;
    const wallet = address;
    const contract = NFT_PERPS_ADDRESS;

    let cancelled = false;
    let busy = false;

    const controller = new AbortController();

    async function refresh() {
      if (busy || cancelled) return;

      busy = true;

      try {
        // Read all positions from a consistent block.
        const blockNumber = await rpc.getBlockNumber();

        const next = (await rpc.readContract({
          address: contract,
          abi: NFT_PERPS_ABI as Abi,
          functionName: "nextPositionId",
          blockNumber,
        })) as bigint;

        if (next < 1n || next - 1n > MAX_MVP_POSITIONS) {
          throw new Error("Position index exceeds the MVP scan limit.");
        }

        const positions: PortfolioPosition[] = [];

        // Retrieve positions directly from contract state.
        // No historical eth_getLogs requests.

        for (let id = 1n; id < next; id++) {
          if (cancelled) return;

          const raw = await rpc.readContract({
            address: contract,
            abi: NFT_PERPS_ABI as Abi,
            functionName: "getPosition",
            args: [id],
            blockNumber,
          });

          const position = unpackPosition(raw);

          if (position.trader.toLowerCase() === wallet.toLowerCase()) {
            positions.push({
              ...position,
              slug: registry.get(position.collectionId.toLowerCase()),
            });
          }
        }

        // Fetch prices only for active collections.

        const activeSlugs = [
          ...new Set(
            positions
              .filter((position) => position.isOpen && position.slug)
              .map((position) => position.slug!),
          ),
        ];

        const prices = new Map<
          string,
          {
            price: bigint;
            at: number;
          }
        >();

        await Promise.all(
          activeSlugs.map(async (slug) => {
            try {
              const response = await fetch(
                `/api/opensea/${encodeURIComponent(slug)}`,
                {
                  cache: "no-store",
                  signal: controller.signal,
                },
              );

              if (!response.ok) return;

              const data = await response.json();

              const value = Number(data?.total?.floor_price);

              if (!Number.isFinite(value) || value <= 0) {
                return;
              }

              const price = parseEther(value.toFixed(18));

              if (price > 0n) {
                prices.set(slug, {
                  price,
                  at: Date.now(),
                });
              }
            } catch {
              // Missing prices must not be displayed
              // as zero profit or loss.
            }
          }),
        );

        // Calculate unrealized P&L.

        for (const position of positions) {
          const quote = position.slug ? prices.get(position.slug) : undefined;

          if (!position.isOpen || !quote || position.entryPrice <= 0n) {
            continue;
          }

          position.price = quote.price;
          position.priceAt = quote.at;

          const difference = position.isLong
            ? quote.price - position.entryPrice
            : position.entryPrice - quote.price;

          position.pnl = (difference * position.notional) / position.entryPrice;
        }

        if (!cancelled) {
          setSnapshot({
            scope,
            positions: positions.reverse(),
            at: Date.now(),
          });

          setFailure(null);
        }
      } catch (error) {
        if (!cancelled) {
          setFailure({
            scope,
            message:
              error instanceof Error && error.message.includes("MVP scan limit")
                ? error.message
                : "Unable to refresh contract positions. Check Sepolia RPC and ABI.",
          });
        }
      } finally {
        busy = false;
      }
    }

    void refresh();

    const timer = window.setInterval(refresh, REFRESH_INTERVAL);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [ready, address, client, scope, revision]);

  const current = ready && snapshot?.scope === scope ? snapshot : null;

  const error = ready && failure?.scope === scope ? failure.message : "";

  const positions = current?.positions ?? [];

  return {
    ready,
    positions,

    openPositions: positions.filter((position) => position.isOpen),

    closedPositions: positions.filter((position) => !position.isOpen),

    loading: ready && !current && !error,

    error,

    updatedAt: current?.at,

    refresh: () => setRevision((value) => value + 1),
  };
}
