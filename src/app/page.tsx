"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { HextechParticles } from "@/components/home/HextechParticles";
import { HowToPlayModal } from "@/components/home/HowToPlayModal";
import HomeScene, { IslandStage, mapFill } from "@/components/home/HomeScene";
import { isSoundMuted, toggleSoundMuted } from "@/lib/sound";
import {
  getTodayDayNumber,
  getMsUntilNextDailyUtc,
  getTodayUtcDate,
} from "@/lib/scoring/share";
import { shouldReduceMotion } from "@/lib/settings";
import { loadSavedDailyResult } from "@/lib/daily-cache";
import Link from "next/link";
import dynamic from "next/dynamic";
const RiftMap = dynamic(() => import("@/components/map/RiftMap"), { ssr: false });
import { useRouter } from "next/navigation";

function TodayDate() {
  const [date, setDate] = useState("");
  useEffect(() => {
    setDate(
      new Date().toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        timeZone: "UTC",
      })
    );
  }, []);
  return <span>{date}</span>;
}

/** Single digit slot that animates old→new on change */
function DigitSlot({ ch }: { ch: string }) {
  const [display, setDisplay] = useState(ch);
  const [prev, setPrev] = useState<string | null>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) { first.current = false; setDisplay(ch); return; }
    if (ch === display) return;
    setPrev(display);
    setDisplay(ch);
    const t = setTimeout(() => setPrev(null), 200);
    return () => clearTimeout(t);
  }, [ch]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <span className="digit-slot">
      {prev !== null && <span className="digit-out" key={`o-${prev}`}>{prev}</span>}
      <span className={prev !== null ? "digit-in" : ""} key={`i-${display}`}>{display}</span>
    </span>
  );
}

function DailyCountdown() {
  const [time, setTime] = useState("00:00:00");
  const [simple, setSimple] = useState(true);
  useEffect(() => {
    setSimple(shouldReduceMotion());
    const tick = () => {
      const diff = getMsUntilNextDailyUtc();
      const h = String(Math.floor(diff / 3600000)).padStart(2, "0");
      const m = String(Math.floor((diff % 3600000) / 60000)).padStart(2, "0");
      const s = String(Math.floor((diff % 60000) / 1000)).padStart(2, "0");
      setTime(`${h}:${m}:${s}`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  if (simple) {
    return (
      <span className="font-semibold tabular-nums text-foreground">{time}</span>
    );
  }

  const chars = time.split("");
  return (
    <span className="font-semibold tabular-nums text-foreground">
      {chars.map((ch, i) =>
        ch === ":" ? <span key={i}>:</span> : <DigitSlot key={i} ch={ch} />
      )}
    </span>
  );
}

/** Shooting star that fires once then removes itself */
function ShootingStar({ onDone }: { onDone: () => void }) {
  const angle = -20 - Math.random() * 30; // -20 to -50 deg
  const top = Math.random() * 50; // top 50% of screen
  const left = 20 + Math.random() * 60; // 20–80%
  useEffect(() => {
    const t = setTimeout(onDone, 600);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <div
      className="shooting-star"
      style={{
        top: `${top}%`,
        left: `${left}%`,
        "--angle": `${angle}deg`,
      } as React.CSSProperties}
    />
  );
}

function ShootingStars() {
  const [stars, setStars] = useState<number[]>([]);
  const counter = useRef(0);
  useEffect(() => {
    if (shouldReduceMotion()) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const delay = 15000 + Math.random() * 10000; // 15–25s
      timer = setTimeout(() => {
        setStars((s) => [...s, ++counter.current]);
        schedule();
      }, delay);
    };
    schedule();
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="fixed inset-0 z-[1] pointer-events-none" aria-hidden="true">
      {stars.map((id) => (
        <ShootingStar key={id} onDone={() => setStars((s) => s.filter((x) => x !== id))} />
      ))}
    </div>
  );
}

export default function HomePage() {
  const router = useRouter();
  const [dailyAvailable] = useState(true);
  const [showHowTo, setShowHowTo] = useState(false);
  const [muted, setMuted] = useState(false);
  const logoRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMuted(isSoundMuted());
  }, []);

  const handleToggleSound = () => {
    setMuted(toggleSoundMuted());
  };

  const handlePlay = (mode: "daily" | "unlimited") => {
    router.push(`/play?mode=${mode}&pack=league`);
  };

  // Mouse tilt on logo — ±4° on desktop
  const handleMouseMove = useCallback((e: MouseEvent) => {
    // Logo tilt
    const el = logoRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = (e.clientX - cx) / (rect.width / 2);
      const dy = (e.clientY - cy) / (rect.height / 2);
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 3) {
        el.style.setProperty("--rx", "0deg");
        el.style.setProperty("--ry", "0deg");
      } else {
        el.style.setProperty("--ry", `${dx * 4}deg`);
        el.style.setProperty("--rx", `${-dy * 4}deg`);
      }
    }
  }, []);

  const handleMouseLeave = useCallback(() => {
    const el = logoRef.current;
    if (el) {
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
    }
  }, []);

  useEffect(() => {
    const mq = matchMedia("(pointer: fine)");
    if (!mq.matches || shouldReduceMotion()) return;
    window.addEventListener("mousemove", handleMouseMove);
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, [handleMouseMove]);

  // Daily puzzle number (Day 1 = launch date, UTC) + saved daily status
  const [dailyNumber, setDailyNumber] = useState(1);
  const [todaySaved, setTodaySaved] = useState<{ totalLp: number; finalRank: string } | null>(null);
  useEffect(() => {
    setDailyNumber(getTodayDayNumber());
    const saved = loadSavedDailyResult("league", getTodayUtcDate());
    if (saved) {
      setTodaySaved({ totalLp: saved.totalLp, finalRank: saved.finalRank });
    }
  }, []);

  return (
    <HomeScene
      particles={<HextechParticles />}
      backdrop={<IslandStage wards={false}><RiftMap className={mapFill} /></IslandStage>}
    >
      <ShootingStars />

      {/* Top-right icon buttons */}
      <div className="fixed top-4 right-6 z-30 flex items-center gap-1.5">
        <IconButton
          label={muted ? "Unmute sound" : "Mute sound"}
          onClick={handleToggleSound}
        >
          {/* Speaker / volume */}
          <path d="M11 5L6 9H2v6h4l5 4V5z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" fill="none"/>
          {muted ? (
            <path d="M23 9l-6 6M17 9l6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
          ) : (
            <path d="M15.54 8.46a5 5 0 010 7.07M19.07 4.93a10 10 0 010 14.14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
          )}
        </IconButton>
        <IconButton
          label="Settings"
          onClick={() => router.push("/settings")}
        >
          {/* Gear */}
          <path d="M12.22 2h-.44a2 2 0 00-2 2v.18a2 2 0 01-1 1.73l-.43.25a2 2 0 01-2 0l-.15-.08a2 2 0 00-2.73.73l-.22.38a2 2 0 00.73 2.73l.15.1a2 2 0 011 1.72v.51a2 2 0 01-1 1.74l-.15.09a2 2 0 00-.73 2.73l.22.38a2 2 0 002.73.73l.15-.08a2 2 0 012 0l.43.25a2 2 0 011 1.73V20a2 2 0 002 2h.44a2 2 0 002-2v-.18a2 2 0 011-1.73l.43-.25a2 2 0 012 0l.15.08a2 2 0 002.73-.73l.22-.39a2 2 0 00-.73-2.73l-.15-.08a2 2 0 01-1-1.74v-.5a2 2 0 011-1.74l.15-.09a2 2 0 00.73-2.73l-.22-.38a2 2 0 00-2.73-.73l-.15.08a2 2 0 01-2 0l-.43-.25a2 2 0 01-1-1.73V4a2 2 0 00-2-2z" stroke="currentColor" strokeWidth="1.5" fill="none"/>
          <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.5" fill="none"/>
        </IconButton>
        <IconButton
          label="How to play"
          onClick={() => setShowHowTo(true)}
        >
          {/* Question mark */}
          <path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z" stroke="currentColor" strokeWidth="1.5" fill="none"/>
          <path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3M12 17h.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
        </IconButton>
        <IconButton label="Stats (coming soon)" disabled>
          {/* Bar chart */}
          <path d="M18 20V10M12 20V4M6 20v-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
        </IconButton>
      </div>

      <main className="relative z-10 flex flex-1 flex-col min-h-dvh">
        {/* Hero — left-pinned on desktop, centered on mobile */}
        <div className="flex flex-1 items-center px-6 py-12 sm:py-16 lg:py-0 lg:pl-[clamp(32px,6vw,120px)] lg:pr-0">

          {/* Left column: logo, tagline, buttons */}
          <div className="flex flex-col items-center lg:items-start gap-0 w-full max-w-[540px]">

            {/* Logo */}
            <div
              ref={logoRef}
              className="logo-wrap logo-reveal logo-tilt self-start max-w-[760px]"
              onMouseLeave={handleMouseLeave}
            >
              <div className="logo-embers" aria-hidden="true">
                {[
                  { x: "15%", s: "2px", dur: "3.5s", delay: "0s",   drift: "-8px" },
                  { x: "30%", s: "3px", dur: "4.2s", delay: "1.2s", drift: "12px" },
                  { x: "50%", s: "2px", dur: "3.8s", delay: "0.5s", drift: "-6px" },
                  { x: "65%", s: "4px", dur: "4.5s", delay: "2.1s", drift: "10px" },
                  { x: "80%", s: "2px", dur: "3.2s", delay: "0.8s", drift: "-14px" },
                  { x: "42%", s: "3px", dur: "5s",   delay: "1.8s", drift: "8px" },
                  { x: "72%", s: "2px", dur: "4s",   delay: "3s",   drift: "-10px" },
                  { x: "22%", s: "3px", dur: "4.8s", delay: "2.5s", drift: "6px" },
                ].map((e, i) => (
                  <div
                    key={i}
                    className="ember"
                    style={{
                      "--x": e.x,
                      "--s": e.s,
                      "--dur": e.dur,
                      "--delay": e.delay,
                      "--drift": e.drift,
                    } as React.CSSProperties}
                  />
                ))}
              </div>
              <img
                src="/sprites/off-meta-logo.png"
                alt="Off-Meta"
                className="title-logo logo-glow"
              />
            </div>

            {/* Tagline — sentence case, tight to logo */}
            <p
              className="home-stagger mt-7 text-base sm:text-lg text-muted max-w-md leading-relaxed text-center lg:text-left"
              style={{ "--stagger": 0, textWrap: "balance" } as React.CSSProperties}
            >
              Seven League prompts a day. Popular answers score Iron. Pick what nobody else would.
            </p>

            {/* Buttons */}
            <div
              className="mt-8 flex flex-col gap-3 w-full max-w-sm"
            >
              {/* Daily — solid gold */}
              <button
                onClick={() => handlePlay("daily")}
                disabled={!dailyAvailable}
                className="home-stagger lol-btn lol-btn-gold btn-sheen group disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100"
                style={{ "--stagger": 1 } as React.CSSProperties}
              >
                <div className="flex items-center gap-4">
                  <svg width="20" height="22" viewBox="0 0 20 22" fill="none" className="play-icon shrink-0">
                    <path d="M2 1.5L18 11L2 20.5V1.5Z" fill="currentColor" />
                  </svg>
                  <div className="text-left">
                    <div className="flex items-center gap-3">
                      <span className="text-lg font-bold uppercase tracking-wide">
                        Daily #{dailyNumber}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-black/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[.15em]">
                        {todaySaved ? (
                          "Done"
                        ) : (
                          <>
                            <span className="live-dot h-1.5 w-1.5 rounded-full bg-current" />
                            Live
                          </>
                        )}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs opacity-70">
                      {todaySaved
                        ? `View result · ${todaySaved.totalLp}/700 LP (${todaySaved.finalRank})`
                        : "Same 7 prompts for everyone today"}
                    </p>
                  </div>
                </div>
              </button>

              {/* Unlimited — dark with gold outline */}
              <button
                onClick={() => handlePlay("unlimited")}
                className="home-stagger lol-btn lol-btn-dark group"
                style={{ "--stagger": 2 } as React.CSSProperties}
              >
                <div className="flex items-center gap-4">
                  <svg width="20" height="22" viewBox="0 0 20 22" fill="none" className="play-icon shrink-0">
                    <path d="M2 1.5L18 11L2 20.5V1.5Z" fill="currentColor" />
                  </svg>
                  <div className="text-left">
                    <span className="text-lg font-bold uppercase tracking-wide">
                      Unlimited
                    </span>
                    <p className="mt-0.5 text-xs opacity-70">
                      Random prompts, play anytime
                    </p>
                  </div>
                </div>
              </button>
            </div>

            {/* How to play link */}
            <button
              onClick={() => setShowHowTo(true)}
              className="home-stagger mt-4 text-sm hover:text-muted transition-colors flex items-center gap-1.5"
              style={{ "--stagger": 3, color: "#a9b1c7" } as React.CSSProperties}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="shrink-0">
                <path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z" stroke="currentColor" strokeWidth="1.5" fill="none"/>
                <path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3M12 17h.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
              </svg>
              New here? How to play (30 sec)
            </button>

            {/* Date + countdown — left-aligned under buttons */}
            <div
              className="home-stagger flex items-center gap-3 text-sm mt-6"
              style={{ "--stagger": 4, color: "#8d97b3" } as React.CSSProperties}
            >
              <TodayDate />
              <span className="text-card-border">&middot;</span>
              <span>
                Next daily in <DailyCountdown />
              </span>
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="relative z-10 px-6 pb-6 pt-4">
          <footer className="flex flex-col sm:flex-row items-center justify-center gap-2 text-[11px] text-dim">
            <span>Unofficial fan game, not endorsed by Riot Games.</span>
            <span className="hidden sm:inline text-card-border">·</span>
            <div className="flex items-center gap-3">
              <Link href="/faq" className="hover:text-muted transition-colors">FAQ</Link>
              <Link href="/privacy" className="hover:text-muted transition-colors">Privacy</Link>
              <Link href="/settings" className="hover:text-muted transition-colors">Settings</Link>
              <a
                href="https://ko-fi.com/psavla2"
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent/80 hover:text-accent transition-colors"
              >
                Support ☕
              </a>
            </div>
          </footer>
        </div>
      </main>

      <HowToPlayModal open={showHowTo} onClose={() => setShowHowTo(false)} />
    </HomeScene>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="icon-btn w-9 h-9 flex items-center justify-center rounded-lg disabled:opacity-30 disabled:cursor-not-allowed"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
        {children}
      </svg>
    </button>
  );
}
