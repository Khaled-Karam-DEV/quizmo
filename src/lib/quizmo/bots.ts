import type { AvatarId } from "./avatars";

export interface DemoBotProfile {
  nickname: string;
  avatar: AvatarId;
  accuracy: number;
  speedFactor: number;
}

export const DEMO_BOT_PROFILES: DemoBotProfile[] = [
  { nickname: "Maya", avatar: "cream", accuracy: 0.82, speedFactor: 0.22 },
  { nickname: "Tariq", avatar: "sand", accuracy: 0.74, speedFactor: 0.34 },
  { nickname: "Nadia", avatar: "peach", accuracy: 0.68, speedFactor: 0.48 },
  { nickname: "Devon", avatar: "ink-cream", accuracy: 0.58, speedFactor: 0.62 },
];

const DEFAULT_BOT_PROFILE: DemoBotProfile = {
  nickname: "Bot",
  avatar: "paper",
  accuracy: 0.65,
  speedFactor: 0.45,
};

/**
 * Looks up tuning profile for a simulated bot by nickname.
 */
export function getBotProfileByNickname(nickname: string): DemoBotProfile {
  const normalized = nickname.trim().toLowerCase();
  return (
    DEMO_BOT_PROFILES.find(
      (profile) => profile.nickname.toLowerCase() === normalized
    ) ?? DEFAULT_BOT_PROFILE
  );
}

/**
 * Picks the correct choice with probability `accuracy`, otherwise picks one of
 * the remaining distractors uniformly (works for both 2-choice T/F and 4-choice).
 */
export function pickBotChoice(
  correctIndex: number,
  accuracy: number,
  choiceCount: number = 4
): number {
  const safeCount = choiceCount === 2 ? 2 : 4;
  const clampedCorrect = Math.min(
    safeCount - 1,
    Math.max(0, Math.round(correctIndex))
  );
  if (Math.random() < accuracy) {
    return clampedCorrect;
  }

  const distractors = Array.from({ length: safeCount }, (_, idx) => idx).filter(
    (index) => index !== clampedCorrect
  );
  return distractors[Math.floor(Math.random() * distractors.length)] ?? 0;
}

/**
 * Computes a realistic staggered response delay in milliseconds for a demo bot.
 * Bounded so solo demo rounds feel brisk and lively.
 */
export function computeBotDelayMs(
  timerSec: number,
  speedFactor: number
): number {
  const minDelayMs = 1200;
  const maxWindowMs = Math.max(2200, Math.min(timerSec * 0.72 * 1000, 9500));
  const targetMs = minDelayMs + (maxWindowMs - minDelayMs) * speedFactor;
  const jitterMs = (Math.random() * 2 - 1) * 600;
  return Math.round(Math.min(maxWindowMs, Math.max(minDelayMs, targetMs + jitterMs)));
}
