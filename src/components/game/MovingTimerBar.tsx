"use client";

import { useEffect, useRef, useState } from "react";

const PROMPT_DURATION_MS = 25_000;

interface MovingTimerBarProps {
  active: boolean;
  resetKey: string | number;
  onExpire: () => void;
}

/**
 * Self-contained 60fps moving timer bar + gliding seconds label.
 * Updates DOM transforms/widths directly via refs inside requestAnimationFrame
 * and only triggers a React re-render once per second when the displayed integer changes,
 * keeping GameCard and GuessInput completely free of 60fps re-renders.
 */
export function MovingTimerBar({ active, resetKey, onExpire }: MovingTimerBarProps) {
  const [seconds, setSeconds] = useState(25);
  const barRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  useEffect(() => {
    if (!active) return;

    const startTime = performance.now();
    let expired = false;
    let lastSec = 25;
    let raf = 0;

    setSeconds(25);
    if (barRef.current) barRef.current.style.transform = "scaleX(1)";
    if (dotRef.current) {
      dotRef.current.style.left = "100%";
      dotRef.current.style.opacity = "1";
    }
    if (trackRef.current) trackRef.current.style.width = "100%";

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const remaining = Math.max(0, PROMPT_DURATION_MS - elapsed);
      const fraction = remaining / PROMPT_DURATION_MS;
      const pct = fraction * 100;

      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${fraction})`;
      }
      if (dotRef.current) {
        dotRef.current.style.left = `${pct}%`;
        dotRef.current.style.opacity = pct > 0.5 ? "1" : "0";
      }
      if (trackRef.current) {
        trackRef.current.style.width = `${pct}%`;
      }

      const sec = Math.ceil(remaining / 1000);
      if (sec !== lastSec) {
        lastSec = sec;
        setSeconds(sec);
      }

      if (remaining <= 0 && !expired) {
        expired = true;
        onExpireRef.current();
        return;
      }

      if (remaining > 0) {
        raf = requestAnimationFrame(tick);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, resetKey]);

  const urgent = seconds <= 5;
  const critical = seconds <= 3;
  const timerColor = critical
    ? "var(--error)"
    : urgent
      ? "var(--tier-gold)"
      : "var(--accent)";

  return (
    <div className="mt-4 w-full">
      <div
        ref={trackRef}
        className="flex justify-end mb-1.5"
        style={{
          width: "100%",
          minWidth: "2.25rem",
        }}
      >
        <span
          key={seconds}
          className={`inline-block text-sm font-semibold tabular-nums ${
            critical
              ? "text-error animate-timer-pulse"
              : urgent
                ? "text-tier-gold animate-timer-tick"
                : "text-muted animate-timer-tick"
          }`}
        >
          {seconds}s
        </span>
      </div>

      {/* Draining timer bar with GPU-accelerated scaleX and glowing leading edge */}
      <div className="relative h-[4px] w-full rounded-full bg-card-border/40">
        <div
          ref={barRef}
          className="h-full w-full origin-left rounded-full transition-colors duration-300"
          style={{
            transform: "scaleX(1)",
            backgroundColor: timerColor,
            willChange: "transform",
          }}
        />
        <div
          ref={dotRef}
          className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-2 w-2 rounded-full transition-colors duration-300"
          style={{
            left: "100%",
            backgroundColor: timerColor,
            boxShadow: `0 0 6px ${timerColor}`,
          }}
        />
      </div>
    </div>
  );
}
