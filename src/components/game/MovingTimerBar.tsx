"use client";

import { useEffect, useRef, useState } from "react";
import { loadSettings, shouldReduceMotion } from "@/lib/settings";

const PROMPT_DURATION_MS = 25_000;
const SIZE = 56;
const CENTER = SIZE / 2;
const RADIUS = 23;
const INNER_RADIUS = 17;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

interface MovingTimerBarProps {
  active: boolean;
  resetKey: string | number;
  onExpire: () => void;
}

/**
 * Hextech gold circular countdown dial with draining outer arc, inner ring,
 * subtle sweep hand, and centered seconds readout.
 * Updates SVG strokeDashoffset & hand rotation directly via refs (zero layout reflows),
 * and throttles paint cadence to ~10fps in Low Power / No Animation mode.
 */
export function MovingTimerBar({ active, resetKey, onExpire }: MovingTimerBarProps) {
  const [seconds, setSeconds] = useState(25);
  const arcRef = useRef<SVGCircleElement>(null);
  const handRef = useRef<SVGLineElement>(null);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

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
      if (arcRef.current) {
        arcRef.current.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - fraction));
      }
      if (handRef.current) {
        const angle = (1 - fraction) * 360;
        handRef.current.setAttribute("transform", `rotate(${angle.toFixed(1)} ${CENTER} ${CENTER})`);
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
  const strokeColor = critical
    ? "var(--error)"
    : urgent
      ? "var(--tier-gold)"
      : "var(--accent)";

  const textColor = critical
    ? "text-error animate-timer-pulse"
    : urgent
      ? "text-tier-gold"
      : "text-accent";

  return (
    <div
      className="relative shrink-0 w-[52px] h-[52px] sm:w-[56px] sm:h-[56px] select-none"
      role="timer"
      aria-label={`${seconds} seconds remaining`}
    >
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="w-full h-full block"
        aria-hidden="true"
      >
        {/* Dark Hextech dial face + subtle outer rim */}
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RADIUS + 3}
          fill="#091322"
          stroke="rgba(200, 170, 110, 0.18)"
          strokeWidth="1.25"
        />

        {/* Faint background track for outer progress ring */}
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          fill="none"
          stroke="rgba(200, 170, 110, 0.16)"
          strokeWidth="3"
        />

        {/* Inner decorative hairline ring */}
        <circle
          cx={CENTER}
          cy={CENTER}
          r={INNER_RADIUS}
          fill="none"
          stroke={strokeColor}
          strokeOpacity="0.28"
          strokeWidth="1"
        />

        {/* Subtle sweeping clock hand behind the number */}
        <line
          ref={handRef}
          x1={CENTER}
          y1={CENTER}
          x2={CENTER}
          y2={CENTER - INNER_RADIUS + 1}
          stroke={strokeColor}
          strokeOpacity="0.32"
          strokeWidth="1.75"
          strokeLinecap="round"
        />

        {/* Active draining arc (starts at 12 o'clock) */}
        <circle
          ref={arcRef}
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          fill="none"
          stroke={strokeColor}
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={0}
          transform={`rotate(-90 ${CENTER} ${CENTER})`}
        />
      </svg>

      {/* Centered seconds readout */}
      <span
        className={`pointer-events-none absolute inset-0 flex items-center justify-center font-title text-base sm:text-lg font-bold tabular-nums leading-none ${textColor}`}
      >
        {seconds}
      </span>
    </div>
  );
}
