"use client";

import { useEffect, useState, useRef } from "react";

/**
 * Animated Jinx riding her Super Mega Death Rocket across the screen.
 * Uses a cropped sprite of just the Rocket Rider pose.
 * Flies left-to-right slowly, semi-transparent background Easter egg.
 */
export function JinxRocket() {
  const [flying, setFlying] = useState(false);
  const topRef = useRef(35);

  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    if (reduce.matches) return;

    topRef.current = 15 + Math.random() * 35;

    // First flight after 4 seconds
    const initial = setTimeout(() => {
      setFlying(true);
      setTimeout(() => setFlying(false), 8000);
    }, 4000);

    // Repeat every 25-40 seconds
    const interval = setInterval(() => {
      topRef.current = 15 + Math.random() * 35;
      setFlying(true);
      setTimeout(() => setFlying(false), 8000);
    }, 25000 + Math.random() * 15000);

    return () => {
      clearTimeout(initial);
      clearInterval(interval);
    };
  }, []);

  return (
    <div
      className="fixed pointer-events-none z-[5]"
      style={{
        top: `${topRef.current}%`,
        left: 0,
        right: 0,
        height: 260,
        overflow: "hidden",
      }}
    >
      <div
        className={`absolute transition-none ${flying ? "jinx-fly" : ""}`}
        style={{
          width: 240,
          height: 240,
          transform: "translateX(-300px)",
          opacity: 0.3,
        }}
      >
        <img
          src="/sprites/jinx-rocket-rider.png"
          alt=""
          style={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
            imageRendering: "pixelated",
            filter: "drop-shadow(0 0 16px rgba(232, 150, 60, 0.3))",
          }}
        />
      </div>
    </div>
  );
}
