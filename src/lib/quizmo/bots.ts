export interface DemoBotProfile {
  nickname: string;
  accuracy: number;
  speedFactor: number;
}

export const DEMO_BOT_PROFILES: DemoBotProfile[] = [
  { nickname: "Maya", accuracy: 0.82, speedFactor: 0.22 },
  { nickname: "Tariq", accuracy: 0.74, speedFactor: 0.34 },
  { nickname: "Nadia", accuracy: 0.68, speedFactor: 0.48 },
  { nickname: "Devon", accuracy: 0.58, speedFactor: 0.62 },
];

const DEFAULT_BOT_PROFILE: DemoBotProfile = {
  nickname: "Bot",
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
 * the remaining 3 distractors uniformly.
 */
export function pickBotChoice(correctIndex: number, accuracy: number): number {
  const clampedCorrect = Math.min(3, Math.max(0, Math.round(correctIndex)));
  if (Math.random() < accuracy) {
    return clampedCorrect;
  }

  const distractors = [0, 1, 2, 3].filter((index) => index !== clampedCorrect);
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
