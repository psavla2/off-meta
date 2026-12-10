"use client";

import { useState, useEffect, useRef, useCallback } from "react";

const PROMPT_DURATION_MS = 25_000;

interface UseTimerReturn {
  /** Remaining time in milliseconds */
  remaining: number;
  /** Remaining time as a fraction (1.0 = full, 0.0 = expired) */
  fraction: number;
  /** Whether the timer has expired */
  expired: boolean;
  /** Start or restart the timer */
  start: () => void;
  /** Stop the timer */
  stop: () => void;
}

export function useTimer(onExpire?: () => void): UseTimerReturn {
  const [remaining, setRemaining] = useState(PROMPT_DURATION_MS);
  const [running, setRunning] = useState(false);
  const startTimeRef = useRef<number>(0);
  const rafRef = useRef<number>(0);
  const expiredRef = useRef(false);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  const tick = useCallback(() => {
    const elapsed = Date.now() - startTimeRef.current;
    const left = Math.max(0, PROMPT_DURATION_MS - elapsed);
    setRemaining(left);

    if (left <= 0 && !expiredRef.current) {
      expiredRef.current = true;
      setRunning(false);
      onExpireRef.current?.();
      return;
    }

    if (left > 0) {
      rafRef.current = requestAnimationFrame(tick);
    }
  }, []);

  const start = useCallback(() => {
    startTimeRef.current = Date.now();
    expiredRef.current = false;
    setRemaining(PROMPT_DURATION_MS);
    setRunning(true);
  }, []);

  const stop = useCallback(() => {
    setRunning(false);
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
    }
  }, []);

  useEffect(() => {
    if (running) {
      rafRef.current = requestAnimationFrame(tick);
    }
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [running, tick]);

  return {
    remaining,
    fraction: remaining / PROMPT_DURATION_MS,
    expired: remaining <= 0,
    start,
    stop,
  };
}
