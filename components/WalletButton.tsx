"use client";

import { Wallet } from "lucide-react";

export default function WalletButton() {
  return (
    <button
      className="
      flex
      items-center
      gap-3
      rounded-2xl
      bg-linear-to-r
      from-lime-400
      to-emerald-400
      px-5
      py-3
      font-bold
      text-black
      shadow-lg
      shadow-lime-500/20
      hover:scale-105
      transition-all
      "
    >
      <Wallet size={18} />
      Connect Wallet
    </button>
  );
}
