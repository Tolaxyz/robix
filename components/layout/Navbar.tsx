"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Search } from "lucide-react";
import { ConnectButton } from "@rainbow-me/rainbowkit";

export default function Navbar() {
  const router = useRouter();
  const [query, setQuery] = useState("");

  const handleSearch = () => {
    if (!query.trim()) return;
    router.push(`/discover?q=${encodeURIComponent(query)}`);
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-50 h-20 border-b border-lime-500/20 bg-black/80 backdrop-blur-2xl">
      <div className="h-full px-6 lg:px-10 flex items-center justify-between">
        {/* LEFT */}
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-xl bg-zinc-800 overflow-hidden border border-lime-500/30">
            <img
              src="/ROBIX.jpeg"
              className="h-full w-full object-cover"
              alt="NFA.fun logo"
            />
          </div>

          <div>
            <h1 className="font-bold text-xl tracking-wide text-white">
              ROBIX
            </h1>
            <p className="text-xs text-zinc-400 font-medium">
              Trade NFT Floors
            </p>
          </div>
        </div>

        {/* SEARCH */}
        <div className="hidden lg:flex w-[500px]">
          <div className="w-full h-11 rounded-full border border-white/10 bg-white/5 flex items-center px-4 focus-within:border-lime-500/60 transition">
            <Search
              size={18}
              className="text-zinc-400 cursor-pointer hover:text-lime-400 transition"
              onClick={handleSearch}
            />

            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSearch();
              }}
              className="ml-3 w-full bg-transparent outline-none text-sm text-white placeholder-zinc-500"
              placeholder="Search collections..."
            />
          </div>
        </div>

        {/* RIGHT */}
        <div className="flex items-center gap-3">
          {/* Notification Button */}
          <button className="relative h-11 w-11 rounded-xl border border-white/10 bg-white/5 hover:border-lime-500/40 hover:bg-white/10 transition-all flex items-center justify-center text-zinc-300 hover:text-white">
            <Bell size={18} />
            <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-lime-400 text-black flex items-center justify-center text-[10px] font-extrabold">
              1
            </span>
          </button>

          {/* Connect Wallet */}
          <ConnectButton.Custom>
            {({ account, openAccountModal, openConnectModal, mounted }) => {
              if (!mounted || !account) {
                return (
                  <button
                    onClick={openConnectModal}
                    className="h-10 px-5 rounded-xl bg-lime-400 text-black font-bold text-sm tracking-wide shadow-lg shadow-lime-500/20 hover:bg-lime-300 active:scale-95 transition-all flex items-center justify-center"
                  >
                    Connect Wallet
                  </button>
                );
              }

              return (
                <button
                  onClick={openAccountModal}
                  className="h-11 px-5 rounded-xl border border-lime-500/30 bg-lime-500/10 hover:bg-lime-500/20 text-lime-400 font-bold text-sm tracking-wide active:scale-95 transition-all"
                >
                  {account.displayName}
                </button>
              );
            }}
          </ConnectButton.Custom>
        </div>
      </div>
    </header>
  );
}
