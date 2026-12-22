"use client";

import { useEffect, useState } from "react";
import { getRemainingMs } from "./room-channel";

export interface CountdownState {
  remainingMs: number;
  remainingSec: number;
  progress: number;
  isExpired: boolean;
}

/**
 * Server-anchored countdown hook.
 * Avoids calling setState synchronously inside useEffect by ticking `nowMs` inside an interval.
 */
export function useCountdown(
  startedAt: string | null,
  timerSec: number,
  active: boolean
): CountdownState {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!active || !startedAt) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 100);

    return () => {
      window.clearInterval(id);
    };
  }, [active, startedAt]);

  const totalMs = Math.max(0, timerSec * 1000);
  const remainingMs = startedAt
    ? getRemainingMs(startedAt, timerSec, nowMs)
    : totalMs;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const progress =
    totalMs > 0 ? Math.max(0, Math.min(1, remainingMs / totalMs)) : 0;
  const isExpired = Boolean(startedAt) && remainingMs <= 0;

  return {
    remainingMs,
    remainingSec,
    progress,
    isExpired,
  };
}
