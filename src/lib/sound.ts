"use client";

import type { AnswerTier } from "@/lib/packs/types";

const MUTE_STORAGE_KEY = "offmeta_muted";

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSoundMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(MUTE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(MUTE_STORAGE_KEY, muted ? "1" : "0");
  } catch {
    // ignore storage errors
  }
}

export function toggleSoundMuted(): boolean {
  const next = !isSoundMuted();
  setSoundMuted(next);
  return next;
}

/** Play a single envelope-shaped tone */
function playNote(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  volume: number,
  type: OscillatorType = "sine",
  endFreq?: number
) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/** Crisp low muted thud for a wrong guess */
export function playWrongSound(): void {
  if (isSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(420, now);
  filter.connect(ctx.destination);

  const playThud = (start: number, fStart: number, fEnd: number, dur: number, vol: number) => {
    const t = now + start;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(fStart, t);
    osc.frequency.exponentialRampToValueAtTime(fEnd, t + dur);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(gain);
    gain.connect(filter);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  };

  // Two quick descending muted thuds
  playThud(0, 185, 130, 0.11, 0.22);
  playThud(0.085, 145, 95, 0.14, 0.24);
}

/** Celebratory Hextech chime scaled by answer tier */
export function playCorrectSound(tier: AnswerTier): void {
  if (isSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  switch (tier) {
    case "iron":
    case "silver": {
      // Clean ascending 2-note confirmation chime
      playNote(ctx, 523.25, 0, 0.16, 0.13, "sine");      // C5
      playNote(ctx, 783.99, 0.075, 0.26, 0.14, "sine");  // G5
      playNote(ctx, 783.99, 0.075, 0.2, 0.04, "triangle");
      break;
    }
    case "gold": {
      // Bright 3-note major triad
      playNote(ctx, 587.33, 0, 0.16, 0.13, "sine");      // D5
      playNote(ctx, 739.99, 0.07, 0.18, 0.13, "sine");   // F#5
      playNote(ctx, 880.0, 0.14, 0.34, 0.15, "sine");    // A5
      playNote(ctx, 880.0, 0.14, 0.26, 0.05, "triangle");
      break;
    }
    case "diamond": {
      // Crystalline 4-note Hextech arpeggio
      playNote(ctx, 659.25, 0, 0.16, 0.12, "sine");      // E5
      playNote(ctx, 830.61, 0.06, 0.18, 0.12, "sine");   // G#5
      playNote(ctx, 987.77, 0.12, 0.22, 0.13, "sine");   // B5
      playNote(ctx, 1318.5, 0.18, 0.42, 0.14, "sine");   // E6
      playNote(ctx, 659.25, 0.18, 0.38, 0.05, "triangle");
      break;
    }
    case "master": {
      // Rich epic 4-note chord swell
      playNote(ctx, 349.23, 0, 0.45, 0.09, "triangle");  // F4 bass
      playNote(ctx, 698.46, 0, 0.2, 0.12, "sine");       // F5
      playNote(ctx, 880.0, 0.065, 0.24, 0.12, "sine");   // A5
      playNote(ctx, 1046.5, 0.13, 0.28, 0.13, "sine");   // C6
      playNote(ctx, 1396.9, 0.195, 0.48, 0.14, "sine");  // F6
      break;
    }
    case "challenger": {
      // Triumphant radiant fanfare chord + high sparkle
      playNote(ctx, 196.0, 0, 0.65, 0.11, "triangle");   // G3 warm root
      playNote(ctx, 392.0, 0.02, 0.6, 0.08, "triangle"); // G4
      playNote(ctx, 783.99, 0, 0.22, 0.13, "sine");      // G5
      playNote(ctx, 987.77, 0.065, 0.26, 0.13, "sine");  // B5
      playNote(ctx, 1174.66, 0.13, 0.32, 0.13, "sine");  // D6
      playNote(ctx, 1567.98, 0.195, 0.58, 0.15, "sine"); // G6
      playNote(ctx, 2349.32, 0.26, 0.45, 0.06, "sine");  // D7 sparkle
      break;
    }
  }
}

/** Subtle descending power-down on timeout */
export function playTimeoutSound(): void {
  if (isSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  playNote(ctx, 260, 0, 0.32, 0.14, "triangle", 115);
  playNote(ctx, 195, 0.06, 0.3, 0.1, "sine", 92);
}
