"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";
import {
  BaseError,
  ContractFunctionRevertedError,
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

type Position = {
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

type SignedPrice = {
  collectionId: Hex;
  priceWei: string;
  timestamp: number;
  signature: Hex;
};

const abi: Abi = NFT_PERPS_ABI as Abi;
const contractAddress = NFT_PERPS_ADDRESS as Address;
// Direct state reads avoid historical log restrictions.
const MAX_MVP_POSITIONS = 1000n;

function safeError(cause: unknown): string {
  if (cause instanceof BaseError) {
    const revert = cause.walk(
      (e) => e instanceof ContractFunctionRevertedError,
    );
    if (revert instanceof ContractFunctionRevertedError) {
      return `Contract rejected transaction: ${revert.reason || "execution reverted"}`;
    }
    return cause.shortMessage.replace(/https?:\/\/\S+/g, "[RPC URL hidden]");
  }
  return cause instanceof Error
    ? cause.message.replace(/https?:\/\/\S+/g, "[URL hidden]")
    : "Request failed.";
}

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

export function useNFTPerpsTrading(slug: string) {
  const { address, chainId } = useAccount();
  const client = usePublicClient({ chainId: SEPOLIA_CHAIN_ID });
  const { writeContractAsync } = useWriteContract();

  const [positions, setPositions] = useState<Position[]>([]);
  const [isLoadingPositions, setIsLoadingPositions] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [refreshIndex, setRefreshIndex] = useState(0);

  const collectionId = useMemo(() => keccak256(stringToBytes(slug)), [slug]);
  const ready = Boolean(
    address &&
    client &&
    isAddress(contractAddress) &&
    chainId === SEPOLIA_CHAIN_ID,
  );
  // This checks configuration only; it does not prove the oracle is healthy.
  const oracleReady = ready;
  const refreshPositions = useCallback(
    () => setRefreshIndex((index) => index + 1),
    [],
  );

  useEffect(() => {
    let cancelled = false;
    setPositions([]);
    setError("");

    if (!ready || !address || !client) {
      setIsLoadingPositions(false);
      return;
    }
    const publicClient = client;
    const walletAddress = address;

    async function loadPositions() {
      setIsLoadingPositions(true);
      try {
        const blockNumber = await publicClient.getBlockNumber();
        const nextId = (await publicClient.readContract({
          address: contractAddress,
          abi,
          functionName: "nextPositionId",
          blockNumber,
        })) as bigint;
        if (nextId < 1n || nextId - 1n > MAX_MVP_POSITIONS) {
          throw new Error(
            "Position index exceeds MVP scan limit. An indexer is required.",
          );
        }
        const loaded: Position[] = [];
        for (let id = 1n; id < nextId; id++) {
          if (cancelled) return;
          const raw = await publicClient.readContract({
            address: contractAddress,
            abi,
            functionName: "getPosition",
            args: [id],
            blockNumber,
          });
          const position = unpackPosition(raw);
          if (
            position.trader.toLowerCase() === walletAddress.toLowerCase() &&
            position.collectionId.toLowerCase() === collectionId.toLowerCase()
          ) {
            loaded.push(position);
          }
        }
        loaded.sort((a, b) => (a.id === b.id ? 0 : a.id > b.id ? -1 : 1));
        if (!cancelled) {
          setPositions(loaded);
          setError("");
        }
      } catch (cause) {
        if (!cancelled) {
          setError(safeError(cause));
        }
      } finally {
        if (!cancelled) setIsLoadingPositions(false);
      }
    }

    void loadPositions();
    return () => {
      cancelled = true;
    };
  }, [ready, address, client, collectionId, refreshIndex]);

  async function getSignedPrice(): Promise<SignedPrice> {
    const response = await fetch("/api/oracle/sign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ slug }),
    });
    const data: unknown = await response.json().catch(() => ({}));
    const payload = data as Partial<SignedPrice> & { error?: string };
    if (!response.ok) {
      throw new Error(payload.error || `Oracle failed (${response.status}).`);
    }
    if (
      typeof payload.collectionId !== "string" ||
      !isHex(payload.collectionId) ||
      payload.collectionId.toLowerCase() !== collectionId.toLowerCase() ||
      typeof payload.signature !== "string" ||
      !isHex(payload.signature) ||
      typeof payload.priceWei !== "string" ||
      !/^\d+$/.test(payload.priceWei) ||
      BigInt(payload.priceWei) <= 0n ||
      typeof payload.timestamp !== "number" ||
      !Number.isSafeInteger(payload.timestamp)
    ) {
      throw new Error("Invalid signed oracle response.");
    }
    const now = Math.floor(Date.now() / 1000);
    if (payload.timestamp > now + 30 || now - payload.timestamp > 240) {
      throw new Error("Oracle timestamp is outside the allowed range.");
    }
    return payload as SignedPrice;
  }

  async function submit(
    action: "open" | "close",
    options: {
      isLong?: boolean;
      marginEth?: string;
      leverage?: number;
      positionId?: bigint;
    },
  ): Promise<void> {
    if (!ready || !client || !address) {
      setMessage("Connect your wallet to Sepolia first.");
      return;
    }
    if (isBusy || (action === "open" && (isLoadingPositions || error))) {
      setMessage(error || "Wait for positions to load.");
      return;
    }

    setIsBusy(true);
    setMessage("Preparing transaction...");
    try {
      let margin = 0n;
      if (action === "open") {
        margin = parseEther(options.marginEth ?? "0");
        if (margin <= 0n) throw new Error("Margin must be positive.");
        if (
          options.leverage === undefined ||
          !Number.isInteger(options.leverage) ||
          options.leverage < 1 ||
          options.leverage > 25
        )
          throw new Error("Leverage must be between 1x and 25x.");
      } else if (options.positionId === undefined) {
        throw new Error("Missing position ID.");
      }

      if (action === "open" && positions.some((p) => p.isOpen)) {
        throw new Error("Close your existing position first.");
      }
      setMessage("Fetching a signed NFT floor price...");
      const signed = await getSignedPrice();
      const price = BigInt(signed.priceWei);
      const timestamp = BigInt(signed.timestamp);

      setMessage("Simulating Sepolia transaction...");
      let hash: Hex;
      if (action === "open") {
        const { request } = await client.simulateContract({
          address: contractAddress,
          abi,
          functionName: "openPosition",
          args: [
            collectionId,
            options.isLong === true,
            margin,
            BigInt(options.leverage!),
            price,
            timestamp,
            signed.signature,
          ],
          account: address,
        });
        setMessage("Confirm the Sepolia transaction in your wallet...");
        hash = await writeContractAsync({
          ...request,
          chainId: SEPOLIA_CHAIN_ID,
        });
      } else {
        const { request } = await client.simulateContract({
          address: contractAddress,
          abi,
          functionName: "closePosition",
          args: [options.positionId!, price, timestamp, signed.signature],
          account: address,
        });
        setMessage("Confirm the Sepolia transaction in your wallet...");
        hash = await writeContractAsync({
          ...request,
          chainId: SEPOLIA_CHAIN_ID,
        });
      }

      setMessage(`Transaction submitted: ${hash.slice(0, 12)}...`);
      const receipt = await client.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") {
        throw new Error("The Sepolia transaction reverted.");
      }
      setMessage(
        `${action === "open" ? "Position opened" : "Position closed"} on Sepolia. Tx: ${hash}`,
      );
      refreshPositions();
    } catch (cause) {
      setMessage(safeError(cause));
    } finally {
      setIsBusy(false);
    }
  }

  return {
    positions,
    openPositions: positions.filter((p) => p.isOpen),
    closedPositions: positions.filter((p) => !p.isOpen),
    isLoadingPositions,
    isBusy,
    message,
    error,
    oracleReady,
    refreshPositions,
    openTrade: (params: {
      isLong: boolean;
      marginEth: string;
      leverage: number;
      priceError: boolean;
    }) => {
      if (params.priceError) {
        setMessage("Market price feed unavailable. Trade blocked.");
        return Promise.resolve();
      }
      return submit("open", params);
    },
    closeTrade: (positionId: bigint) => submit("close", { positionId }),
  };
}
