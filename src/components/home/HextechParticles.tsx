"use client";

import { useEffect, useRef, useState } from "react";
import { shouldReduceMotion, subscribeSettings } from "@/lib/settings";

/**
 * Lightweight drifting hextech particles canvas.
 * Optimized for Safari & Retina displays: small particle count, no O(N^2) line strokes,
 * capped DPR, ~30fps cadence, pauses when tab is hidden or reduced motion / low power is active.
 */
export function HextechParticles() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Start disabled until mount confirms motion is enabled so no GPU canvas is allocated on mobile/low-power
  const [disabled, setDisabled] = useState(true);

  useEffect(() => {
    const sync = () => setDisabled(shouldReduceMotion());
    sync();
    return subscribeSettings(sync);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    if (disabled || shouldReduceMotion()) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    let raf = 0;
    let W = 0;
    let H = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);

    const PARTICLE_COUNT = 34;

    interface Particle {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      color: string;
      drift: number;
      phase: number;
    }

    const particles: Particle[] = [];

    function resize() {
      W = canvas!.clientWidth;
      H = canvas!.clientHeight;
      canvas!.width = Math.round(W * dpr);
      canvas!.height = Math.round(H * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function seed() {
      particles.length = 0;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const hueRoll = Math.random();
        const alpha = Math.random() * 0.45 + 0.15;
        const color =
          hueRoll < 0.5
            ? `rgba(10, 200, 185, ${alpha.toFixed(2)})`
            : hueRoll < 0.85
              ? `rgba(200, 170, 110, ${(alpha * 0.85).toFixed(2)})`
              : `rgba(240, 230, 210, ${(alpha * 0.55).toFixed(2)})`;
        particles.push({
          x: Math.random() * W,
          y: Math.random() * H,
          vx: (Math.random() - 0.5) * 0.2,
          vy: (Math.random() - 0.5) * 0.2,
          r: Math.random() * 1.8 + 0.6,
          color,
          drift: Math.random() * 0.3 + 0.1,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }

    let time = 0;
    let lastDraw = 0;

    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      if (document.hidden) return;
      // ~30fps is silky-smooth for slow drifting dust and halves GPU fill rate
      if (now - lastDraw < 32) return;
      lastDraw = now;
      time += 0.032;

      ctx!.clearRect(0, 0, W, H);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx + Math.sin(time * 0.5 + p.phase) * p.drift * 0.15;
        p.y += p.vy + Math.cos(time * 0.4 + p.phase) * p.drift * 0.12;

        if (p.x < -8) p.x = W + 8;
        else if (p.x > W + 8) p.x = -8;
        if (p.y < -8) p.y = H + 8;
        else if (p.y > H + 8) p.y = -8;

        ctx!.fillStyle = p.color;
        ctx!.beginPath();
        ctx!.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx!.fill();
      }
    }

    resize();
    seed();
    raf = requestAnimationFrame(frame);

    const onResize = () => {
      resize();
      seed();
    };

    window.addEventListener("resize", onResize, { passive: true });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, [disabled]);

  if (disabled) return null;

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-0"
      style={{ width: "100%", height: "100%" }}
      aria-hidden="true"
    />
  );
}
