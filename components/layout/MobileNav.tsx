"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Home, Search, CandlestickChart, Wallet } from "lucide-react";

const links = [
  {
    href: "/",
    icon: Home,
  },
  {
    href: "/discover",
    icon: Search,
  },
  {
    href: "/trade",
    icon: CandlestickChart,
  },
  {
    href: "/portfolio",
    icon: Wallet,
  },
];

export default function MobileNav() {
  const pathname = usePathname();

  return (
    <div
      className="
      lg:hidden
      fixed
      bottom-4
      left-1/2
      -translate-x-1/2
      z-50
      w-[95%]
      max-w-md
      rounded-3xl
      border
      border-white/10
      bg-black/60
      backdrop-blur-xl
      p-2
      "
    >
      <div className="flex justify-around">
        {links.map((item) => {
          const active = pathname === item.href;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`
              rounded-2xl
              p-4
              transition

              ${
                active
                  ? "bg-lime-400 text-black shadow-lg shadow-lime-500/20"
                  : "text-zinc-400 hover:text-lime-400"
              }
              `}
            >
              <item.icon size={22} />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
