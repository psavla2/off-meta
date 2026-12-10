"use client";

import { useEffect, useRef, useMemo } from "react";

/**
 * Animated cloud of champion names that float and drift.
 * Popular answers are large + dim (Iron-colored).
 * Rare answers are small + glowing (Challenger-colored).
 */

interface CloudWord {
  text: string;
  tier: "iron" | "gold" | "platinum" | "diamond" | "master" | "challenger";
}

const WORDS: CloudWord[] = [
  // Iron — everyone says these
  { text: "Ahri", tier: "iron" },
  { text: "Lux", tier: "iron" },
  { text: "Yasuo", tier: "iron" },
  { text: "Jinx", tier: "iron" },
  { text: "Teemo", tier: "iron" },
  { text: "Garen", tier: "iron" },
  { text: "Darius", tier: "iron" },
  // Gold
  { text: "Thresh", tier: "gold" },
  { text: "Lee Sin", tier: "gold" },
  { text: "Zed", tier: "gold" },
  { text: "Jhin", tier: "gold" },
  // Platinum
  { text: "Orianna", tier: "platinum" },
  { text: "Renata Glasc", tier: "platinum" },
  { text: "Swain", tier: "platinum" },
  // Diamond
  { text: "Illaoi", tier: "diamond" },
  { text: "Aurelion Sol", tier: "diamond" },
  { text: "Rek'Sai", tier: "diamond" },
  // Master
  { text: "Ivern", tier: "master" },
  { text: "Skarner", tier: "master" },
  // Challenger — nobody says these
  { text: "Naafiri", tier: "challenger" },
  { text: "Milio", tier: "challenger" },
];

const TIER_CONFIG: Record<string, { color: string; size: string; opacity: number; glow: boolean }> = {
  iron:       { color: "var(--tier-iron)",       size: "text-2xl sm:text-3xl", opacity: 0.25, glow: false },
  gold:       { color: "var(--tier-gold)",        size: "text-xl sm:text-2xl",  opacity: 0.35, glow: false },
  platinum:   { color: "var(--tier-platinum)",    size: "text-base sm:text-lg", opacity: 0.5,  glow: false },
  diamond:    { color: "var(--tier-diamond)",     size: "text-sm sm:text-base", opacity: 0.65, glow: true },
  master:     { color: "var(--tier-master)",      size: "text-xs sm:text-sm",   opacity: 0.8,  glow: true },
  challenger: { color: "var(--tier-challenger)",  size: "text-[11px] sm:text-xs", opacity: 1,  glow: true },
};

// Deterministic pseudo-random positions so they don't shift on re-render
function seededRandom(seed: number) {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

export function AnswerCloud() {
  const containerRef = useRef<HTMLDivElement>(null);

  // Assign positions once
  const positioned = useMemo(() => {
    return WORDS.map((w, i) => {
      const r1 = seededRandom(i * 137 + 42);
      const r2 = seededRandom(i * 251 + 17);
      const r3 = seededRandom(i * 73 + 99);
      return {
        ...w,
        x: 5 + r1 * 85, // 5-90% horizontal
        y: 5 + r2 * 85, // 5-90% vertical
        delay: r3 * 8,   // 0-8s animation delay
        duration: 12 + r3 * 10, // 12-22s drift cycle
      };
    });
  }, []);

  // Subtle parallax on mouse move (desktop only)
  useEffect(() => {
    const mq = matchMedia("(pointer: fine)");
    if (!mq.matches) return;
    const el = containerRef.current;
    if (!el) return;

    const handler = (e: MouseEvent) => {
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight / 2;
      const dx = (e.clientX - cx) / cx; // -1 to 1
      const dy = (e.clientY - cy) / cy;
      el.style.setProperty("--px", `${dx * 6}px`);
      el.style.setProperty("--py", `${dy * 4}px`);
    };

    window.addEventListener("mousemove", handler);
    return () => window.removeEventListener("mousemove", handler);
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden"
      style={{
        transform: "translate(var(--px, 0), var(--py, 0))",
        transition: "transform 0.5s ease-out",
      }}
    >
      {positioned.map((w, i) => {
        const cfg = TIER_CONFIG[w.tier];
        return (
          <span
            key={i}
            className={`absolute font-title font-bold whitespace-nowrap select-none ${cfg.size}`}
            style={{
              left: `${w.x}%`,
              top: `${w.y}%`,
              color: cfg.color,
              opacity: cfg.opacity,
              textShadow: cfg.glow
                ? `0 0 12px ${cfg.color}, 0 0 4px ${cfg.color}`
                : "none",
              animation: `cloudDrift ${w.duration}s ease-in-out ${w.delay}s infinite alternate`,
            }}
          >
            {w.text}
          </span>
        );
      })}
    </div>
  );
}
