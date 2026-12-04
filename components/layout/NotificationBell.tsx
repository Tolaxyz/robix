"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, Rocket, Trophy, ShieldCheck, CheckCheck, X } from "lucide-react";

const STORAGE_KEY = "robix-notifications-read-v1";

const NOTIFICATIONS = [
  {
    id: "welcome-001",
    title: "Welcome to ROBIX",
    message:
      "Our testnet is live! Explore NFT markets and experience leveraged NFT floor-price trading.",
    category: "Platform announcement",
    icon: Rocket,
  },
  {
    id: "leaderboard-001",
    title: "Leaderboard coming soon",
    message:
      "Trading rankings, performance statistics and community competitions are planned for future updates.",
    category: "Development update",
    icon: Trophy,
  },
  {
    id: "testnet-001",
    title: "You are trading on testnet",
    message:
      "ROBIX currently operates on Ethereum Sepolia. Use testnet ETH only. Do not deposit real funds.",
    category: "Important information",
    icon: ShieldCheck,
  },
];

export default function NotificationBell() {
  const [isOpen, setIsOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [isReady, setIsReady] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Load previously read notifications.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);

      if (saved) {
        const parsed: unknown = JSON.parse(saved);

        if (Array.isArray(parsed)) {
          setReadIds(
            parsed.filter((id): id is string => typeof id === "string"),
          );
        }
      }
    } catch (error) {
      console.error("Unable to load notifications:", error);
    } finally {
      setIsReady(true);
    }
  }, []);

  // Persist read status.
  useEffect(() => {
    if (!isReady) return;

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(readIds));
    } catch (error) {
      console.error("Unable to save notifications:", error);
    }
  }, [readIds, isReady]);

  // Close dropdown when clicking outside or pressing Escape.
  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", handleOutsideClick);

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);

      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen]);

  const unreadCount = NOTIFICATIONS.filter(
    (notification) => !readIds.includes(notification.id),
  ).length;

  const markAsRead = (id: string) => {
    setReadIds((previous) =>
      previous.includes(id) ? previous : [...previous, id],
    );
  };

  const markAllAsRead = () => {
    setReadIds((previous) => [
      ...new Set([
        ...previous,
        ...NOTIFICATIONS.map((notification) => notification.id),
      ]),
    ]);
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      {/* NOTIFICATION BUTTON */}
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Notifications${
          isReady && unreadCount > 0 ? `, ${unreadCount} unread` : ""
        }`}
        aria-expanded={isOpen}
        aria-controls={isOpen ? "robix-notification-panel" : undefined}
        onClick={() => setIsOpen((previous) => !previous)}
        className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-all sm:h-11 sm:w-11 ${
          isOpen
            ? "border-lime-400/50 bg-lime-400/10 text-lime-400"
            : "border-white/10 bg-white/5 text-zinc-300 hover:border-lime-500/40 hover:bg-white/10 hover:text-white"
        }`}
      >
        <Bell size={18} />

        {isReady && unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-lime-400 px-1 text-[10px] font-extrabold text-black">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {/* NOTIFICATION DROPDOWN */}
      {isOpen && (
        <section
          id="robix-notification-panel"
          aria-label="Notifications"
          className="fixed left-3 right-3 top-[76px] z-[100] flex max-h-[65dvh] flex-col overflow-hidden rounded-2xl border border-lime-500/20 bg-[#101113] shadow-2xl shadow-black/60 sm:absolute sm:left-auto sm:right-0 sm:top-[calc(100%+14px)] sm:w-[390px]"
        >
          {/* HEADER */}
          <div className="flex items-center justify-between gap-3 border-b border-white/10 p-4">
            <div>
              <h2 className="text-lg font-bold text-white">Notifications</h2>

              <p className="mt-1 text-xs text-zinc-500">
                {unreadCount > 0
                  ? `${unreadCount} unread notifications`
                  : "You're all caught up"}
              </p>
            </div>

            <button
              type="button"
              aria-label="Close notifications"
              onClick={() => {
                setIsOpen(false);
                buttonRef.current?.focus();
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white/10 hover:text-white"
            >
              <X size={18} />
            </button>
          </div>

          {/* MARK ALL AS READ */}
          <div className="flex justify-end border-b border-white/5 px-4 py-3">
            <button
              type="button"
              onClick={markAllAsRead}
              disabled={unreadCount === 0}
              className="flex items-center gap-2 text-xs font-semibold text-lime-400 transition hover:text-lime-300 disabled:cursor-default disabled:opacity-40"
            >
              <CheckCheck size={15} />
              Mark all as read
            </button>
          </div>

          {/* NOTIFICATION LIST */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {NOTIFICATIONS.map((notification) => {
              const Icon = notification.icon;

              const isUnread = !readIds.includes(notification.id);

              return (
                <button
                  key={notification.id}
                  type="button"
                  onClick={() => markAsRead(notification.id)}
                  aria-label={`${notification.title}${
                    isUnread ? ", unread" : ", read"
                  }`}
                  className={`flex w-full items-start gap-3 border-b border-white/5 p-4 text-left transition-colors ${
                    isUnread
                      ? "bg-lime-400/[0.035] hover:bg-lime-400/[0.07]"
                      : "hover:bg-white/[0.04]"
                  }`}
                >
                  {/* ICON */}
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-lime-400/10 bg-lime-400/10 text-lime-400">
                    <Icon size={19} />
                  </div>

                  {/* CONTENT */}
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-white">
                      {notification.title}
                    </h3>

                    <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                      {notification.message}
                    </p>

                    <p className="mt-2 text-[10px] font-medium text-zinc-500">
                      {notification.category}
                    </p>
                  </div>

                  {/* UNREAD INDICATOR */}
                  {isUnread && (
                    <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-lime-400 shadow-[0_0_8px_rgba(163,230,53,0.6)]" />
                  )}
                </button>
              );
            })}
          </div>

          {/* FOOTER */}
          <div className="border-t border-white/10 bg-black/20 px-4 py-3 text-center">
            <p className="text-[11px] font-medium text-zinc-500">
              ROBIX · Testnet Notifications
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
