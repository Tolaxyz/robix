"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  Home,
  Search,
  CandlestickChart,
  Trophy,
  Wallet,
  ChevronUp,
} from "lucide-react";

const items = [
  { name: "Home", icon: Home, href: "/" },
  { name: "Discover", icon: Search, href: "/discover" },
  {
    name: "Markets",
    icon: CandlestickChart,
    href: "/trade/stonkbrokers-434284142",
  },
  { name: "Leaderboard", icon: Trophy, href: "/leaderboard" },
  { name: "Portfolio", icon: Wallet, href: "/portfolio" },
];

const HIDE_DELAY = 5000;
const HOVER_ZONE = 24;

export default function BottomNav() {
  const [visible, setVisible] = useState(true);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoveringRef = useRef(false);
  const focusedRef = useRef(false);

  function clearHideTimer() {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  function scheduleHide(delay = HIDE_DELAY) {
    clearHideTimer();

    timerRef.current = setTimeout(() => {
      if (!hoveringRef.current && !focusedRef.current) {
        setVisible(false);
      }
    }, delay);
  }

  function revealNavigation() {
    clearHideTimer();
    setVisible(true);
    scheduleHide();
  }

  useEffect(() => {
    scheduleHide();

    function handlePointerMove(event: PointerEvent) {
      if (event.pointerType !== "mouse") return;

      const nearBottom = event.clientY >= window.innerHeight - HOVER_ZONE;

      if (nearBottom) {
        revealNavigation();
      }
    }

    window.addEventListener("pointermove", handlePointerMove);

    return () => {
      clearHideTimer();
      window.removeEventListener("pointermove", handlePointerMove);
    };
  }, []);

  return (
    <>
      {/* Navigation reveal handle */}
      <button
        type="button"
        aria-label="Show bottom navigation"
        aria-expanded={visible}
        aria-controls="robix-bottom-nav"
        onClick={revealNavigation}
        onFocus={revealNavigation}
        className={`fixed bottom-0 left-1/2 z-40 flex h-6 w-24
          -translate-x-1/2 items-center justify-center
          rounded-t-xl border border-lime-400/20
          bg-black/80 text-lime-400 backdrop-blur-xl
          transition-opacity duration-300
          ${visible ? "pointer-events-none opacity-0" : "opacity-100"}`}
      >
        <ChevronUp size={16} />
      </button>

      {/* Floating navigation */}
      <nav
        id="robix-bottom-nav"
        aria-label="Main navigation"
        aria-hidden={!visible}
        inert={!visible}
        onMouseEnter={() => {
          hoveringRef.current = true;
          clearHideTimer();
          setVisible(true);
        }}
        onMouseLeave={() => {
          hoveringRef.current = false;
          scheduleHide(800);
        }}
        onFocusCapture={() => {
          focusedRef.current = true;
          clearHideTimer();
          setVisible(true);
        }}
        onBlurCapture={(event) => {
          if (
            !event.currentTarget.contains(event.relatedTarget as Node | null)
          ) {
            focusedRef.current = false;
            scheduleHide();
          }
        }}
        className={`fixed bottom-3 left-1/2 z-50
          w-[calc(100%-1.5rem)] max-w-[900px]
          -translate-x-1/2
          transition-[transform,opacity] duration-500 ease-in-out
          motion-reduce:transition-none sm:bottom-6
          ${
            visible
              ? "translate-y-0 opacity-100"
              : "pointer-events-none translate-y-[150%] opacity-0"
          }`}
      >
        <div
          className="flex h-16 items-center justify-around
            rounded-2xl border border-white/10 bg-black/90
            px-2 shadow-2xl backdrop-blur-2xl
            transition-colors duration-300
            hover:border-lime-500/30
            sm:h-20 sm:rounded-3xl sm:px-4"
        >
          {items.map((item) => {
            const Icon = item.icon;

            return (
              <Link
                key={item.name}
                href={item.href}
                aria-label={item.name}
                onClick={() => scheduleHide()}
                className="flex min-w-0 flex-1 flex-col
                  items-center justify-center gap-1
                  rounded-xl py-2 text-zinc-400
                  transition-colors hover:text-lime-400
                  focus-visible:outline-2
                  focus-visible:outline-lime-400
                  sm:flex-row sm:gap-3"
              >
                <Icon size={20} />

                <span className="text-[10px] sm:hidden">{item.name}</span>

                <span className="hidden text-sm lg:block">{item.name}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
