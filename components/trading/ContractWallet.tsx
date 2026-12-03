"use client";

import { useEffect, useState } from "react";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import {
  useAccount,
  useBalance,
  useChainId,
  useReadContract,
  useSwitchChain,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { formatEther, parseEther, type Abi } from "viem";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import {
  NFT_PERPS_ADDRESS,
  NFT_PERPS_ABI,
  SEPOLIA_CHAIN_ID,
} from "@/lib/contracts/nftPerps";

const abi = NFT_PERPS_ABI as Abi;

function shortAddress(address?: string) {
  return address
    ? `${address.slice(0, 6)}...${address.slice(-4)}`
    : "Connect wallet";
}

function eth(value: bigint | undefined, decimals = 5) {
  return Number(formatEther(value ?? 0n)).toFixed(decimals);
}

function WalletControls() {
  return (
    <ConnectButton.Custom>
      {({
        account,
        chain,
        openAccountModal,
        openChainModal,
        openConnectModal,
        mounted,
      }) => {
        const connected = mounted && account && chain;

        return (
          <div
            className="flex w-full flex-wrap items-center gap-2 sm:w-auto"
            aria-hidden={!mounted}
            style={!mounted ? { opacity: 0, pointerEvents: "none" } : undefined}
          >
            {!connected ? (
              <button
                type="button"
                onClick={openConnectModal}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-lime-400 px-4 py-2 text-xs font-extrabold text-black transition hover:bg-lime-300"
              >
                <Wallet size={15} />
                Connect Wallet
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={openChainModal}
                  className={`inline-flex min-h-10 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    chain.unsupported
                      ? "border-rose-500/50 bg-rose-500/10 text-rose-300"
                      : "border-lime-400/30 bg-lime-400/10 text-lime-300 hover:bg-lime-400/20"
                  }`}
                >
                  <span className="h-2 w-2 rounded-full bg-lime-400" />
                  {chain.unsupported ? "Wrong network" : chain.name}
                  <ChevronDown size={14} />
                </button>

                <button
                  type="button"
                  onClick={openAccountModal}
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-bold text-white transition hover:border-lime-400/60"
                >
                  <Wallet size={14} className="text-lime-400" />
                  {account.displayName || shortAddress(account.address)}
                  <ChevronDown size={14} className="text-zinc-500" />
                </button>
              </>
            )}
          </div>
        );
      }}
    </ConnectButton.Custom>
  );
}

export default function ContractWallet() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();

  const onSepolia = chainId === SEPOLIA_CHAIN_ID;
  const contractReady = Boolean(NFT_PERPS_ADDRESS) && onSepolia;

  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");

  const { switchChain, isPending: isSwitching } = useSwitchChain();

  // ---------------------------------------------
  // WALLET BALANCE
  // ---------------------------------------------

  const { data: walletBalance, refetch: refetchWallet } = useBalance({
    address,
    chainId: SEPOLIA_CHAIN_ID,
    query: {
      enabled: Boolean(address) && onSepolia,
    },
  });

  // ---------------------------------------------
  // CONTRACT ACCOUNT BALANCES
  // ---------------------------------------------

  const {
    data: accountData,
    refetch: refetchAccount,
    error: accountError,
    isLoading: isLoadingAccount,
  } = useReadContract({
    address: NFT_PERPS_ADDRESS,
    abi,
    functionName: "getAccount",
    args: address ? [address] : undefined,
    chainId: SEPOLIA_CHAIN_ID,
    query: {
      enabled: Boolean(address) && contractReady,
    },
  });

  // ---------------------------------------------
  // CONTRACT TRANSACTIONS
  // ---------------------------------------------

  const {
    writeContract,
    data: txHash,
    error: writeError,
    isPending: isWriting,
    reset: resetWrite,
  } = useWriteContract();

  const {
    isLoading: isConfirming,
    isSuccess: isConfirmed,
    error: receiptError,
  } = useWaitForTransactionReceipt({
    hash: txHash,
    chainId: SEPOLIA_CHAIN_ID,
  });

  useEffect(() => {
    if (!isConfirmed) return;

    setMessage("Transaction confirmed on Sepolia.");
    setAmount("");

    void refetchWallet();
    void refetchAccount();
  }, [isConfirmed, refetchWallet, refetchAccount]);

  // getAccount returns available, reserved, total.
  const balances = Array.isArray(accountData)
    ? (accountData as readonly bigint[])
    : undefined;

  const available = balances?.[0] ?? 0n;
  const reserved = balances?.[1] ?? 0n;
  const total = balances?.[2] ?? 0n;

  const busy = isWriting || isConfirming;

  // ---------------------------------------------
  // AMOUNT VALIDATION
  // ---------------------------------------------

  function readAmount(): bigint | null {
    try {
      const value = parseEther(amount.trim());

      if (value <= 0n) {
        setMessage("Enter an amount greater than zero.");
        return null;
      }

      return value;
    } catch {
      setMessage("Enter a valid ETH amount (up to 18 decimal places).");
      return null;
    }
  }

  // ---------------------------------------------
  // DEPOSIT SEPOLIA ETH
  // ---------------------------------------------

  function deposit() {
    if (!NFT_PERPS_ADDRESS || !address || !onSepolia || busy) {
      return;
    }

    const value = readAmount();
    if (value === null) return;

    if (value >= (walletBalance?.value ?? 0n)) {
      setMessage("Not enough Sepolia ETH. Leave some ETH for transaction gas.");
      return;
    }

    resetWrite();

    setMessage("Confirm your Sepolia deposit in your wallet.");

    writeContract({
      address: NFT_PERPS_ADDRESS,
      abi,
      functionName: "deposit",
      args: [],
      value,
      chainId: SEPOLIA_CHAIN_ID,
      account: address,
    });
  }

  // ---------------------------------------------
  // WITHDRAW SEPOLIA ETH
  // ---------------------------------------------

  function withdraw() {
    if (!NFT_PERPS_ADDRESS || !address || !onSepolia || busy) {
      return;
    }

    const value = readAmount();
    if (value === null) return;

    if (value > available) {
      setMessage("Amount exceeds your available contract balance.");
      return;
    }

    resetWrite();

    setMessage("Confirm your Sepolia withdrawal in your wallet.");

    writeContract({
      address: NFT_PERPS_ADDRESS,
      abi,
      functionName: "withdraw",
      args: [value],
      chainId: SEPOLIA_CHAIN_ID,
      account: address,
    });
  }

  // ---------------------------------------------
  // ACCOUNT OVERVIEW
  // ---------------------------------------------

  const metrics = [
    {
      label: "Wallet balance",
      value: walletBalance?.value,
      detail: "Sepolia ETH in your wallet",
    },
    {
      label: "Available margin",
      value: available,
      detail: "Deposited funds available to trade",
    },
    {
      label: "Reserved margin",
      value: reserved,
      detail: "Margin locked in open positions",
    },
    {
      label: "Account total",
      value: total,
      detail: "Available + reserved (not live P&L)",
    },
  ];

  // ---------------------------------------------
  // RENDER
  // ---------------------------------------------

  return (
    <section className="relative isolate w-full overflow-hidden rounded-3xl border border-lime-400/20 bg-zinc-950 p-4 text-white shadow-[0_12px_36px_rgba(0,0,0,0.35)] sm:p-6">
      <div className="pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full bg-lime-400/[0.06] blur-3xl" />

      <div className="relative space-y-5">
        {/* WALLET HEADER */}

        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-lime-400/20 bg-lime-400/10">
              <Wallet className="text-lime-400" size={20} />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-black tracking-wide sm:text-lg">
                  Sepolia Trading Wallet
                </h2>

                <span className="rounded-full border border-lime-400/20 bg-lime-400/10 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-lime-400">
                  Testnet
                </span>
              </div>

              <p className="mt-1 text-xs text-zinc-400">
                On-chain deposits and withdrawals · Sepolia ETH only
              </p>
            </div>
          </div>

          <WalletControls />
        </div>

        {/* CONFIGURATION WARNING */}

        {!NFT_PERPS_ADDRESS && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            Missing or invalid NEXT_PUBLIC_NFT_PERPS_ADDRESS in .env.local.
          </div>
        )}

        {/* NETWORK WARNING */}

        {isConnected && !onSepolia && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-xs text-amber-200">
            <span>Switch to Sepolia to access your contract balance.</span>

            <button
              type="button"
              disabled={isSwitching}
              onClick={() =>
                switchChain({
                  chainId: SEPOLIA_CHAIN_ID,
                })
              }
              className="rounded-lg bg-lime-400 px-3 py-2 font-extrabold text-black disabled:opacity-50"
            >
              Switch to Sepolia
            </button>
          </div>
        )}

        {/* BALANCE CARDS */}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {metrics.map((metric) => (
            <div
              key={metric.label}
              className="min-w-0 rounded-2xl border border-zinc-800 bg-black/60 p-4"
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                {metric.label}
              </p>

              <p className="mt-2 break-all font-mono text-xl font-black text-white sm:text-2xl">
                {isConnected && onSepolia
                  ? isLoadingAccount && metric.label !== "Wallet balance"
                    ? "..."
                    : eth(metric.value)
                  : "—"}

                {isConnected && onSepolia && (
                  <span className="ml-1 text-xs text-lime-400">ETH</span>
                )}
              </p>

              <p className="mt-1 text-[11px] leading-4 text-zinc-500">
                {metric.detail}
              </p>
            </div>
          ))}
        </div>

        {/* DEPOSIT AND WITHDRAW */}

        <div className="grid grid-cols-1 items-end gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-w-0">
            <label
              htmlFor="sepolia-amount"
              className="mb-2 block text-[11px] font-extrabold uppercase tracking-wider text-zinc-400"
            >
              Amount (ETH)
            </label>

            <input
              id="sepolia-amount"
              type="number"
              min="0"
              step="0.0001"
              inputMode="decimal"
              placeholder="0.001"
              value={amount}
              onChange={(event) => {
                setAmount(event.target.value);
                setMessage("");
              }}
              className="h-12 w-full rounded-xl border border-zinc-800 bg-black px-4 font-mono text-sm font-semibold text-white outline-none transition placeholder:text-zinc-600 focus:border-lime-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 lg:w-[290px]">
            <button
              type="button"
              onClick={deposit}
              disabled={!isConnected || !contractReady || busy || !amount}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-lime-400 px-4 text-sm font-black text-black transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <ArrowDownToLine size={16} />
              )}
              Deposit
            </button>

            <button
              type="button"
              onClick={withdraw}
              disabled={!isConnected || !contractReady || busy || !amount}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 text-sm font-black text-white transition hover:border-lime-400/50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <ArrowUpFromLine size={16} />
              )}
              Withdraw
            </button>
          </div>
        </div>

        {/* FOOTER */}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 pt-3 text-[11px] text-zinc-500">
          <span className="inline-flex items-center gap-2">
            <ShieldCheck size={14} className="text-lime-400" />
            Testnet funds only. Trading remains in paper mode.
          </span>

          {NFT_PERPS_ADDRESS && (
            <a
              className="inline-flex items-center gap-1 text-lime-400 hover:underline"
              href={`https://sepolia.etherscan.io/address/${NFT_PERPS_ADDRESS}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              View contract
              <ExternalLink size={12} />
            </a>
          )}
        </div>

        {/* TRANSACTION STATUS */}

        {message && (
          <p
            role="status"
            className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-black/70 p-3 text-xs text-zinc-300"
          >
            {isConfirmed ? (
              <CheckCircle2 size={15} className="text-lime-400" />
            ) : null}

            {message}
          </p>
        )}

        {/* ERROR FEEDBACK */}

        {(writeError || receiptError || accountError) && (
          <p
            role="alert"
            className="break-words rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300"
          >
            {(writeError || receiptError || accountError)?.message}
          </p>
        )}

        {/* ETHERSCAN TRANSACTION LINK */}

        {txHash && (
          <a
            className="inline-flex items-center gap-1 break-all text-xs text-lime-400 hover:underline"
            href={`https://sepolia.etherscan.io/tx/${txHash}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            View transaction {shortAddress(txHash)}
            <ExternalLink size={12} />
          </a>
        )}
      </div>
    </section>
  );
}
