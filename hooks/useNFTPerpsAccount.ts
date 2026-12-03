"use client";

import { useAccount, useReadContract } from "wagmi";
import { formatEther, type Abi } from "viem";

import {
  NFT_PERPS_ADDRESS,
  NFT_PERPS_ABI,
  SEPOLIA_CHAIN_ID,
} from "@/lib/contracts/nftPerps";

const abi = NFT_PERPS_ABI as Abi;

export function useNFTPerpsAccount() {
  const { address, chainId, isConnected } = useAccount();

  const isReady =
    isConnected && chainId === SEPOLIA_CHAIN_ID && Boolean(NFT_PERPS_ADDRESS);

  const { data, isLoading, error, refetch } = useReadContract({
    address: NFT_PERPS_ADDRESS,
    abi,
    functionName: "getAccount",
    args: address ? [address] : undefined,
    chainId: SEPOLIA_CHAIN_ID,
    query: {
      enabled: isReady,
      refetchInterval: 10_000,
    },
  });

  const balances = Array.isArray(data)
    ? (data as readonly bigint[])
    : undefined;

  const availableWei = balances?.[0];
  const reservedWei = balances?.[1];
  const totalWei = balances?.[2];

  return {
    isReady,
    isLoading,
    error,
    availableWei,
    reservedWei,
    totalWei,
    availableETH:
      availableWei !== undefined ? formatEther(availableWei) : undefined,
    reservedETH:
      reservedWei !== undefined ? formatEther(reservedWei) : undefined,
    totalETH: totalWei !== undefined ? formatEther(totalWei) : undefined,
    refetch,
  };
}
