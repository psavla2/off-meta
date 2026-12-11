"use client";

import { useEffect, useRef, useState } from "react";
import { loadSettings, shouldReduceMotion } from "@/lib/settings";

const PROMPT_DURATION_MS = 25_000;

interface MovingTimerBarProps {
  active: boolean;
  resetKey: string | number;
  onExpire: () => void;
}

/**
 * Zero-reflow moving timer bar + gliding seconds label.
 * Uses only GPU compositor transforms (`scaleX` + `translate3d`) with a cached
 * container width so there are ZERO layout/reflow passes while typing on mobile.
 * In Low Power / No Animation mode, throttles visual bar paints to ~10fps (~6x less CPU).
 */
export function MovingTimerBar({ active, resetKey, onExpire }: MovingTimerBarProps) {
  const [seconds, setSeconds] = useState(25);
  const containerRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const widthRef = useRef<number>(0);
  const labelWidthRef = useRef<number>(28);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  // Measure container width once and on resize (never inside rAF)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      widthRef.current = el.clientWidth;
      if (labelRef.current) {
        labelWidthRef.current = Math.max(24, labelRef.current.offsetWidth);
      }
    };
    measure();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", measure, { passive: true });
    return () => window.removeEventListener("resize", measure);
  }, []);

  useEffect(() => {
    if (!active) return;

    const startTime = performance.now();
    const lowPower = loadSettings().lowPower || shouldReduceMotion();
    const frameInterval = lowPower ? 100 : 16; // ~10fps on mobile/low-power, ~60fps on desktop
    let expired = false;
    let lastSec = 25;
    let lastPaint = -Infinity;
    let raf = 0;

    const applyVisual = (fraction: number) => {
      const w = widthRef.current || containerRef.current?.clientWidth || 0;
      const x = w * fraction;
      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${fraction})`;
      }
      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${x}px, -50%, 0)`;
        dotRef.current.style.opacity = fraction > 0.005 ? "1" : "0";
      }
      if (labelRef.current) {
        const labelX = Math.max(0, x - labelWidthRef.current);
        labelRef.current.style.transform = `translate3d(${labelX}px, 0, 0)`;
      }
    };

    setSeconds(25);
    applyVisual(1);

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const remaining = Math.max(0, PROMPT_DURATION_MS - elapsed);
      const fraction = remaining / PROMPT_DURATION_MS;

      const sec = Math.ceil(remaining / 1000);
      if (sec !== lastSec) {
        lastSec = sec;
        setSeconds(sec);
      }

      if (remaining <= 0 && !expired) {
        applyVisual(0);
        expired = true;
        onExpireRef.current();
        return;
      }

      if (now - lastPaint >= frameInterval) {
        lastPaint = now;
        applyVisual(fraction);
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
    <div ref={containerRef} className="mt-4 w-full">
      {/* Gliding seconds label positioned via GPU translate3d */}
      <div className="relative h-5 w-full mb-1.5">
        <span
          ref={labelRef}
          className={`inline-block text-sm font-semibold tabular-nums leading-5 ${
            critical
              ? "text-error animate-timer-pulse"
              : urgent
                ? "text-tier-gold"
                : "text-muted"
          }`}
          style={{
            willChange: "transform",
          }}
        >
          {seconds}s
        </span>
      </div>

      {/* Draining timer bar with GPU-accelerated scaleX and leading dot */}
      <div className="relative h-[4px] w-full rounded-full bg-card-border/40">
        <div
          ref={barRef}
          className="h-full w-full origin-left rounded-full"
          style={{
            transform: "scaleX(1)",
            backgroundColor: timerColor,
            willChange: "transform",
          }}
        />
        <div
          ref={dotRef}
          className="pointer-events-none absolute left-0 top-1/2 -ml-1 h-2 w-2 rounded-full"
          style={{
            backgroundColor: timerColor,
            boxShadow: `0 0 6px ${timerColor}`,
            willChange: "transform",
          }}
        />
      </div>
    </div>
  );
}
