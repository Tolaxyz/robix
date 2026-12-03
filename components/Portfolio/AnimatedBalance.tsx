"use client";

import { useEffect, useRef, useState } from "react";

type AnimatedBalanceProps = {
  value?: number;
  signed?: boolean;
  digits?: number;
};

export default function AnimatedBalance({
  value,
  signed = false,
  digits = 5,
}: AnimatedBalanceProps) {
  const [display, setDisplay] = useState(value);

  const previous = useRef(value);

  useEffect(() => {
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (
      value === undefined ||
      previous.current === undefined ||
      reducedMotion
    ) {
      previous.current = value;
      setDisplay(value);
      return;
    }

    const from = previous.current;
    const target = value;

    const start = performance.now();
    const duration = 650;

    let frame = 0;

    function tick(now: number) {
      const progress = Math.min(1, (now - start) / duration);

      // Ease-out cubic animation.
      const eased = 1 - Math.pow(1 - progress, 3);

      const next = from + (target - from) * eased;

      previous.current = next;
      setDisplay(next);

      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      }
    }

    frame = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(frame);
  }, [value]);

  return (
    <span className="font-mono tabular-nums">
      {value === undefined || display === undefined
        ? "—"
        : `${signed && display > 0 ? "+" : ""}${display.toFixed(digits)} ETH`}
    </span>
  );
}
