"use client";

import { useMemo } from "react";

interface LaneProgressProps {
  /** 0 = at base, 1-7 = after each prompt, 7 = enemy nexus */
  position: number;
  /** Is the camera currently traveling between landmarks? */
  traveling: boolean;
}

const LANDMARKS = [
  { y: 0,    label: "Nexus",        type: "nexus"  as const, side: "ally"    as const },
  { y: 140,  label: "Inhib Turret", type: "turret" as const, side: "ally"    as const },
  { y: 280,  label: "Inner Turret", type: "turret" as const, side: "ally"    as const },
  { y: 420,  label: "Outer Turret", type: "turret" as const, side: "ally"    as const },
  { y: 560,  label: "River",        type: "river"  as const, side: "neutral" as const },
  { y: 700,  label: "Outer Turret", type: "turret" as const, side: "enemy"   as const },
  { y: 840,  label: "Inner Turret", type: "turret" as const, side: "enemy"   as const },
  { y: 980,  label: "Nexus",        type: "nexus"  as const, side: "enemy"   as const },
];

export function LaneProgress({ position, traveling }: LaneProgressProps) {
  const clampedPos = Math.min(7, Math.max(0, position));
  const t = clampedPos / 7;

  const cameraStyle = useMemo(() => {
    const translateY = -(clampedPos * 140) + 200;
    return {
      transform: `translateY(${translateY}px)`,
      transition: traveling
        ? "transform 1.4s cubic-bezier(.16, 1, .3, 1)"
        : "transform 0.6s cubic-bezier(.22, 1, .36, 1)",
    };
  }, [clampedPos, traveling]);

  return (
    <div className="fixed inset-0 -z-10 overflow-hidden">
      {/* Background gradient — shifts from teal to red */}
      <div
        className="absolute inset-0 transition-all duration-1000"
        style={{
          background: `linear-gradient(
            180deg,
            hsl(${190 - t * 190}, ${20 + t * 20}%, ${6}%) 0%,
            hsl(${190 - t * 120}, ${15 + t * 15}%, ${8}%) 40%,
            hsl(${190 - t * 80}, ${12 + t * 10}%, ${5}%) 100%
          )`,
        }}
      />

      {/* Lane content — scrolls with camera */}
      <div
        className="absolute left-1/2 -translate-x-1/2 w-[300px]"
        style={{
          top: "30%",
          height: 1200,
          ...cameraStyle,
        }}
      >
        {/* Dashed lane path */}
        <div
          className="absolute left-1/2 -translate-x-1/2 w-[2px] h-full"
          style={{
            background: "repeating-linear-gradient(180deg, var(--text) 0, var(--text) 8px, transparent 8px, transparent 16px)",
            opacity: 0.15,
          }}
        />

        {/* Landmarks */}
        {LANDMARKS.map((lm, i) => {
          const passed = i < clampedPos;
          const current = i === clampedPos;
          const isTeal = lm.side === "ally";
          const isRed = lm.side === "enemy";
          const isRiver = lm.type === "river";

          return (
            <div
              key={i}
              className="absolute left-1/2 -translate-x-1/2 flex flex-col items-center"
              style={{
                top: lm.y + 50,
                transition: "opacity 0.6s ease",
                opacity: passed ? 0.35 : current ? 1 : 0.6,
              }}
            >
              {lm.type === "nexus" && (
                <img
                  src="/sprites/nexus-tower.png"
                  alt=""
                  style={{
                    width: 80,
                    height: 88,
                    objectFit: "contain",
                    imageRendering: "pixelated",
                    mixBlendMode: "lighten",
                    filter: isTeal
                      ? `hue-rotate(140deg) brightness(1.3)${current ? " drop-shadow(0 0 20px rgba(10,200,185,0.5))" : ""}`
                      : `brightness(1.2)${current ? " drop-shadow(0 0 20px rgba(232,64,87,0.5))" : ""}`,
                  }}
                />
              )}

              {lm.type === "turret" && (
                <img
                  src="/sprites/inhibitor.png"
                  alt=""
                  style={{
                    width: 60,
                    height: 60,
                    objectFit: "contain",
                    imageRendering: "pixelated",
                    mixBlendMode: "lighten",
                    filter: isTeal
                      ? `hue-rotate(140deg) brightness(1.2) saturate(0.8)${current ? " drop-shadow(0 0 16px rgba(10,200,185,0.4))" : ""}`
                      : `brightness(1.2) saturate(0.9)${current ? " drop-shadow(0 0 16px rgba(232,64,87,0.4))" : ""}`,
                  }}
                />
              )}

              {isRiver && (
                <svg
                  width="64"
                  height="32"
                  viewBox="0 0 48 24"
                  className="opacity-70"
                >
                  <path
                    d="M4 12 Q12 4 24 12 Q36 20 44 12"
                    stroke="rgba(80,160,220,0.6)"
                    strokeWidth="2"
                    fill="none"
                  />
                  <path
                    d="M4 16 Q12 8 24 16 Q36 24 44 16"
                    stroke="rgba(80,160,220,0.3)"
                    strokeWidth="1.5"
                    fill="none"
                  />
                </svg>
              )}

              {/* Label */}
              <span
                className="mt-2 text-[10px] font-semibold uppercase tracking-[.15em]"
                style={{
                  fontFamily: "var(--font-body)",
                  color: isRiver
                    ? "rgba(80,160,220,0.6)"
                    : isTeal
                      ? "rgba(10,200,185,0.5)"
                      : isRed
                        ? "rgba(232,64,87,0.5)"
                        : "rgba(255,255,255,0.3)",
                }}
              >
                {lm.label}
              </span>

              {/* Current position marker */}
              {current && (
                <div className="absolute -top-4 left-1/2 -translate-x-1/2">
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{
                      backgroundColor: "var(--accent)",
                      boxShadow: "0 0 16px rgba(200,170,110,0.7)",
                      animation: "pulse 2s ease-in-out infinite",
                    }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Softer vignette */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse at center, transparent 30%, rgba(10, 22, 40, 0.6) 100%)",
        }}
      />

      {/* Top/bottom fade */}
      <div
        className="absolute inset-x-0 top-0 h-24 pointer-events-none"
        style={{
          background: "linear-gradient(180deg, var(--bg) 0%, transparent 100%)",
        }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-24 pointer-events-none"
        style={{
          background: "linear-gradient(0deg, var(--bg) 0%, transparent 100%)",
        }}
      />
    </div>
  );
}
