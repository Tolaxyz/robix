"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Bell, Search, ArrowRight } from "lucide-react";
import { ConnectButton } from "@rainbow-me/rainbowkit";

export default function Navbar() {
  const router = useRouter();
  const [query, setQuery] = useState("");

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const searchQuery = query.trim();

    if (!searchQuery) return;

    router.push(`/discover?q=${encodeURIComponent(searchQuery)}`);
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-lime-500/20 bg-black/80 backdrop-blur-2xl">
      {/* MAIN NAVIGATION */}
      <div className="flex h-20 items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-10">
        {/* LEFT - ROBIX LOGO */}
        <div className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-3">
          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-lime-500/30 bg-zinc-800 sm:h-12 sm:w-12">
            <img
              src="/ROBIX.jpeg"
              className="h-full w-full object-cover"
              alt="ROBIX logo"
            />
          </div>

          <div className="min-w-0">
            <h1 className="text-base font-bold tracking-wide text-white sm:text-xl">
              ROBIX
            </h1>

            <p className="hidden whitespace-nowrap text-xs font-medium text-zinc-400 sm:block">
              Trade NFT Floors
            </p>
          </div>
        </div>

        {/* DESKTOP SEARCH */}
        <form
          onSubmit={handleSearch}
          className="hidden min-w-0 max-w-[500px] flex-1 lg:flex"
        >
          <div className="flex h-11 w-full items-center rounded-full border border-white/10 bg-white/5 px-4 transition focus-within:border-lime-500/60">
            <button
              type="submit"
              aria-label="Search collections"
              className="shrink-0 text-zinc-400 transition hover:text-lime-400"
            >
              <Search size={18} />
            </button>

            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Search NFT collections"
              className="ml-3 min-w-0 w-full bg-transparent text-sm text-white outline-none placeholder:text-zinc-500"
              placeholder="Search collections..."
              autoComplete="off"
            />
          </div>
        </form>

        {/* RIGHT - NOTIFICATIONS AND WALLET */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          {/* NOTIFICATION BUTTON */}
          <button
            type="button"
            aria-label="Notifications"
            className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-300 transition-all hover:border-lime-500/40 hover:bg-white/10 hover:text-white sm:h-11 sm:w-11"
          >
            <Bell size={18} />

            <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-lime-400 text-[10px] font-extrabold text-black">
              1
            </span>
          </button>

          {/* CONNECT WALLET */}
          <ConnectButton.Custom>
            {({ account, openAccountModal, openConnectModal, mounted }) => {
              if (!mounted || !account) {
                return (
                  <button
                    type="button"
                    disabled={!mounted}
                    onClick={openConnectModal}
                    className="flex h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-lime-400 px-3 text-xs font-bold text-black shadow-lg shadow-lime-500/20 transition-all hover:bg-lime-300 active:scale-95 disabled:opacity-60 sm:px-5 sm:text-sm"
                  >
                    Connect Wallet
                  </button>
                );
              }

              return (
                <button
                  type="button"
                  onClick={openAccountModal}
                  className="h-10 min-w-0 max-w-[130px] truncate whitespace-nowrap rounded-xl border border-lime-500/30 bg-lime-500/10 px-3 text-xs font-bold text-lime-400 transition-all hover:bg-lime-500/20 active:scale-95 sm:h-11 sm:max-w-[200px] sm:px-5 sm:text-sm"
                >
                  {account.displayName}
                </button>
              );
            }}
          </ConnectButton.Custom>
        </div>
      </div>

      {/* MOBILE AND TABLET SEARCH */}
      <div className="px-3 pb-3 sm:px-6 lg:hidden">
        <form onSubmit={handleSearch} className="w-full">
          <div className="flex h-11 w-full items-center gap-3 rounded-full border border-white/10 bg-white/5 px-4 transition-all focus-within:border-lime-500/60 focus-within:bg-white/[0.07]">
            <Search size={18} className="shrink-0 text-zinc-400" />

            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search collections..."
              aria-label="Search NFT collections"
              autoComplete="off"
              enterKeyHint="search"
              className="min-w-0 w-full bg-transparent text-base text-white outline-none placeholder:text-zinc-500"
            />

            <button
              type="submit"
              aria-label="Submit collection search"
              disabled={!query.trim()}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-lime-400/10 text-lime-400 transition hover:bg-lime-400/20 disabled:opacity-40"
            >
              <ArrowRight size={17} />
            </button>
          </div>
        </form>
      </div>
    </header>
  );
}
