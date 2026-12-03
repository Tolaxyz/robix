"use client";

import "@rainbow-me/rainbowkit/styles.css";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { getDefaultConfig, RainbowKitProvider } from "@rainbow-me/rainbowkit";

import { WagmiProvider, http } from "wagmi";

import { mainnet, polygon, arbitrum, base, sepolia } from "wagmi/chains";

// --------------------------------------------------
// RPC CONFIGURATION
// --------------------------------------------------

const SEPOLIA_RPC_URL =
  process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL ||
  "https://ethereum-sepolia-rpc.publicnode.com";

// --------------------------------------------------
// WAGMI AND RAINBOWKIT CONFIGURATION
// --------------------------------------------------

const config = getDefaultConfig({
  appName: "ROBIX",

  projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID!,

  chains: [sepolia, mainnet, polygon, arbitrum, base],

  transports: {
    [sepolia.id]: http(SEPOLIA_RPC_URL, {
      timeout: 30_000,
      retryCount: 3,
      retryDelay: 1000,
    }),

    [mainnet.id]: http(),
    [polygon.id]: http(),
    [arbitrum.id]: http(),
    [base.id]: http(),
  },

  ssr: true,
});

// --------------------------------------------------
// REACT QUERY CONFIGURATION
// --------------------------------------------------

const queryClient = new QueryClient();

// --------------------------------------------------
// APPLICATION PROVIDERS
// --------------------------------------------------

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider>{children}</RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
