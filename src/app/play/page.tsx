"use client";

import { useEffect, useCallback, useMemo, useState, useRef, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { GameCard } from "@/components/game/GameCard";
import { EndScreen } from "@/components/results/EndScreen";
import { HextechParticles } from "@/components/home/HextechParticles";
import {
  FeedbackOverlay,
  type ScreenFeedbackEvent,
} from "@/components/effects/FeedbackOverlay";
import HomeScene, { IslandStage, mapFill } from "@/components/home/HomeScene";
import { useGameState } from "@/hooks/useGameState";
import { isSoundMuted, toggleSoundMuted } from "@/lib/sound";
import type { AnswerTier } from "@/lib/packs/types";
import type { LaneResult, Rank } from "@/components/map/LanePush";
import dynamic from "next/dynamic";

const RiftMap = dynamic(() => import("@/components/map/RiftMap"), { ssr: false });
const LanePush = dynamic(() => import("@/components/map/LanePush"), { ssr: false });

/** Map lowercase AnswerTier to capitalized Rank (or null for timeout) */
function tierToRank(tier: AnswerTier | null): Rank | null {
  if (!tier) return null;
  const map: Record<string, Rank> = {
    iron: "Iron", silver: "Silver", gold: "Gold",
    diamond: "Diamond", master: "Master", challenger: "Challenger",
  };
  return map[tier] ?? null;
}

function PlayContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const mode =
    (searchParams.get("mode") as "daily" | "unlimited") || "unlimited";
  const packId = searchParams.get("pack") || "league";

  const game = useGameState();
  const [screenFeedback, setScreenFeedback] = useState<ScreenFeedbackEvent | null>(null);
  const [muted, setMuted] = useState(false);
  const feedbackClearRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setMuted(isSoundMuted());
    return () => {
      if (feedbackClearRef.current) clearTimeout(feedbackClearRef.current);
    };
  }, []);

  const handleToggleSound = useCallback(() => {
    setMuted(toggleSoundMuted());
  }, []);

  const handleScreenFeedback = useCallback((event: ScreenFeedbackEvent) => {
    setScreenFeedback(event);
    if (feedbackClearRef.current) clearTimeout(feedbackClearRef.current);
    feedbackClearRef.current = setTimeout(() => {
      setScreenFeedback(null);
    }, 900);
  }, []);

  const startedRef = useRef(false);

  // Start the run once on mount (guarded against React Strict Mode double-invoke)
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    game.startRun(packId, mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Finish run when all prompts done
  useEffect(() => {
    if (game.phase === "run_complete" && !game.runResult) {
      game.finishRun();
    }
  }, [game.phase, game.runResult, game.finishRun]);

  const handlePlayAgain = useCallback(() => {
    if (mode === "daily") {
      router.push("/play?mode=unlimited&pack=" + packId);
    } else {
      window.location.reload();
    }
  }, [mode, packId, router]);

  // Convert game promptResults to LaneResult format
  const laneResults: LaneResult[] = useMemo(
    () =>
      game.promptResults.map((pr) => ({
        rank: tierToRank(pr.tier),
        lp: pr.lp,
      })),
    [game.promptResults]
  );

  // NEXT button advances directly — no onAnimationEnd auto-advance
  const handleAdvance = useCallback(() => {
    setScreenFeedback(null);
    const nextIndex = game.currentPromptIndex + 1;
    if (nextIndex >= 7) {
      game.advanceToNextPrompt(); // triggers run_complete
      return;
    }
    game.advanceToNextPrompt();
    setTimeout(() => game.arriveAtNextPrompt(), 0);
  }, [game.currentPromptIndex, game.advanceToNextPrompt, game.arriveAtNextPrompt]);

  // Handle immediate arrive if already traveling
  useEffect(() => {
    if (game.phase === "traveling") {
      game.arriveAtNextPrompt();
    }
  }, [game.phase, game.arriveAtNextPrompt]);

  // Desktop backdrop: full-screen map behind the question
  const desktopBackdrop = (
    <IslandStage wards={false} pings={false}>
      <RiftMap className={mapFill} results={laneResults} overlays={false} />
    </IslandStage>
  );

  // Loading / starting state
  if (game.phase === "idle" || game.phase === "starting") {
    return (
      <HomeScene particles={<HextechParticles />} backdrop={desktopBackdrop}>
        <main className="flex flex-1 flex-col items-center justify-center min-h-dvh px-5">
          {game.error ? (
            <div className="glass-card rounded-xl p-6 text-center max-w-sm w-full">
              <p className="text-foreground font-medium leading-relaxed">{game.error}</p>
              <div className="mt-5 flex flex-col gap-2.5">
                <button
                  onClick={() => router.push(`/play?mode=unlimited&pack=${packId}`)}
                  className="lol-btn lol-btn-gold justify-center"
                >
                  <span className="font-semibold uppercase tracking-wide text-sm">
                    Play Unlimited
                  </span>
                </button>
                <button
                  onClick={() => router.push("/")}
                  className="mt-1 text-sm text-muted hover:text-foreground transition-colors"
                >
                  Back to home
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent-secondary border-t-transparent" />
              <p className="text-sm text-muted">Loading prompts...</p>
            </div>
          )}
        </main>
      </HomeScene>
    );
  }

  // End screen
  if (game.phase === "run_complete" && game.runResult) {
    return (
      <HomeScene particles={<HextechParticles />} backdrop={desktopBackdrop} dim>
        <main className="relative z-10 min-h-dvh px-5 lg:px-0">
          <EndScreen
            result={game.runResult}
            mode={mode}
            onPlayAgain={handlePlayAgain}
          />
        </main>
      </HomeScene>
    );
  }

  // Active game
  if (
    game.currentPrompt &&
    (game.phase === "prompt_active" ||
      game.phase === "answered" ||
      game.phase === "timed_out")
  ) {
    return (
      <HomeScene particles={<HextechParticles />} backdrop={desktopBackdrop}>
        <FeedbackOverlay event={screenFeedback} />

        {/* Sound mute/unmute + Settings buttons */}
        <div className="fixed top-4 right-6 z-30 flex items-center gap-1.5">
          <button
            onClick={handleToggleSound}
            aria-label={muted ? "Unmute sound" : "Mute sound"}
            title={muted ? "Unmute sound" : "Mute sound"}
            className="icon-btn w-9 h-9 flex items-center justify-center rounded-lg"
          >
            {muted ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path d="M11 5L6 9H2v6h4l5 4V5z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" fill="none"/>
                <path d="M23 9l-6 6M17 9l6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path d="M11 5L6 9H2v6h4l5 4V5z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" fill="none"/>
                <path d="M15.54 8.46a5 5 0 010 7.07M19.07 4.93a10 10 0 010 14.14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
              </svg>
            )}
          </button>
          <Link
            href="/settings"
            aria-label="Settings"
            title="Settings"
            className="icon-btn w-9 h-9 flex items-center justify-center rounded-lg"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path d="M12.22 2h-.44a2 2 0 00-2 2v.18a2 2 0 01-1 1.73l-.43.25a2 2 0 01-2 0l-.15-.08a2 2 0 00-2.73.73l-.22.38a2 2 0 00.73 2.73l.15.1a2 2 0 011 1.72v.51a2 2 0 01-1 1.74l-.15.09a2 2 0 00-.73 2.73l.22.38a2 2 0 002.73.73l.15-.08a2 2 0 012 0l.43.25a2 2 0 011 1.73V20a2 2 0 002 2h.44a2 2 0 002-2v-.18a2 2 0 011-1.73l.43-.25a2 2 0 012 0l.15.08a2 2 0 002.73-.73l.22-.39a2 2 0 00-.73-2.73l-.15-.08a2 2 0 01-1-1.74v-.5a2 2 0 011-1.74l.15-.09a2 2 0 00.73-2.73l-.22-.38a2 2 0 00-2.73-.73l-.15.08a2 2 0 01-2 0l-.43-.25a2 2 0 01-1-1.73V4a2 2 0 00-2-2z" stroke="currentColor" strokeWidth="1.5" fill="none"/>
              <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.5" fill="none"/>
            </svg>
          </Link>
        </div>

        {/* Desktop: left-pinned question column over dark side */}
        <main className="relative z-10 flex flex-col min-h-dvh">
          {/* Score — top-left */}
          <div className="hidden lg:flex items-center gap-2 text-sm pt-6 pl-[clamp(32px,6vw,120px)]">
            <span className="font-bold tabular-nums text-foreground">{game.totalLpSoFar} LP</span>
          </div>

          {/* Question column — left-pinned on desktop */}
          <div className="flex flex-1 items-center px-5 py-8 lg:py-0 lg:pl-[clamp(32px,6vw,120px)] lg:pr-0">
            <div className="w-full max-w-[600px]">
              <GameCard
                prompt={game.currentPrompt}
                promptIndex={game.currentPromptIndex}
                packId={packId}
                onSubmitGuess={game.submitGuess}
                onTimeout={game.handleTimeout}
                onAdvance={handleAdvance}
                onScreenFeedback={handleScreenFeedback}
                phase={game.phase as "prompt_active" | "answered" | "timed_out"}
                lastResult={game.lastGuessResult}
                totalLp={game.totalLpSoFar}
              />
            </div>
          </div>

          {/* Mobile only (<768px, where the 3D RiftMap backdrop is hidden): LanePush strip below the question */}
          <div className="md:hidden w-full px-5 pb-4">
            <LanePush results={laneResults} />
          </div>

          {/* Footer with bottom fade */}
          <div className="relative z-10 px-6 pb-6 pt-4">
            <footer className="flex items-center justify-center text-[11px] text-dim">
              <span>Unofficial fan game, not endorsed by Riot Games.</span>
            </footer>
          </div>
        </main>
      </HomeScene>
    );
  }

  // Finishing run / loading results
  return (
    <HomeScene particles={<HextechParticles />} backdrop={desktopBackdrop}>
      <main className="flex flex-1 flex-col items-center justify-center min-h-dvh px-5">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent-secondary border-t-transparent" />
          <p className="text-sm text-muted">Calculating results...</p>
        </div>
      </main>
    </HomeScene>
  );
}

export default function PlayPage() {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 flex-col items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent-secondary border-t-transparent" />
        </main>
      }
    >
      <PlayContent />
    </Suspense>
  );
}
