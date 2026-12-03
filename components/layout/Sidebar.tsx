"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Home, Search, CandlestickChart, Wallet, Trophy } from "lucide-react";

const links = [
  {
    label: "Home",
    href: "/",
    icon: Home,
  },
  {
    label: "Discover",
    href: "/discover",
    icon: Search,
  },
  {
    label: "Trade",
    href: "/trade",
    icon: CandlestickChart,
  },
  {
    label: "Portfolio",
    href: "/portfolio",
    icon: Wallet,
  },
  {
    label: "Leaderboard",
    href: "/leaderboard",
    icon: Trophy,
  },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside
      className="
      hidden
      lg:flex
      fixed
      left-0
      top-16
      h-[calc(100vh-64px)]
      w-[260px]
      border-r
      border-white/10
      bg-black/20
      backdrop-blur-xl
      flex-col
      p-4
      "
    >
      <nav className="space-y-2">
        {links.map((item) => {
          const active = pathname === item.href;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`
              flex
              items-center
              gap-4
              rounded-2xl
              p-4
              transition-all

              ${
                active
                  ? "bg-lime-400 text-black font-semibold shadow-lg shadow-lime-500/20"
                  : "text-zinc-400 hover:bg-white/5 hover:text-lime-400"
              }
              `}
            >
              <item.icon size={20} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
