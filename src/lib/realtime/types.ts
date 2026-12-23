import type { ChoiceTuple } from "@/lib/supabase/types";

export interface PresencePlayer {
  playerId: string;
  nickname: string;
  isBot: boolean;
  joinedAt: string;
}

/**
 * Broadcast when the host starts a question.
 * Intentionally omits `correctIndex` so players cannot inspect the answer early.
 */
export interface QuestionStartPayload {
  questionId: string;
  index: number;
  total: number;
  prompt: string;
  choices: ChoiceTuple;
  timerSec: number;
  questionStartedAt: string;
}

export interface AnswerSubmittedPayload {
  questionId: string;
  playerId: string;
}

export interface AnswerLockPayload {
  questionId: string;
  lockedAt: string;
}

export interface PlayerRevealOutcome {
  choiceIndex: number | null;
  isCorrect: boolean;
  pointsAwarded: number;
  totalScore: number;
  streak: number;
}

export interface RevealResultsPayload {
  questionId: string;
  correctIndex: number;
  counts: [number, number, number, number];
  totalAnswers: number;
  playerOutcomes: Record<string, PlayerRevealOutcome>;
}

export interface LeaderboardEntry {
  playerId: string;
  nickname: string;
  score: number;
  delta: number;
  streak: number;
  rank: number;
  isBot: boolean;
}

export interface LeaderboardPayload {
  entries: LeaderboardEntry[];
  questionIndex: number;
  totalQuestions: number;
}

export interface PodiumPayload {
  topThree: LeaderboardEntry[];
  allEntries: LeaderboardEntry[];
}

export interface PlayerRemovedPayload {
  playerId: string;
  reason: "left" | "kicked";
}

export interface RoomBroadcastEventMap {
  question_start: QuestionStartPayload;
  answer_submitted: AnswerSubmittedPayload;
  answer_lock: AnswerLockPayload;
  reveal_results: RevealResultsPayload;
  leaderboard: LeaderboardPayload;
  podium: PodiumPayload;
  player_removed: PlayerRemovedPayload;
}

export type RoomBroadcastEvent = keyof RoomBroadcastEventMap;
