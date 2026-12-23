import type { PlayerRecap, PodiumHighlights } from "@/lib/quizmo/stats";
import type { TeamStanding } from "@/lib/quizmo/teams";
import type { ChoiceTuple } from "@/lib/supabase/types";

export type ReactionKind = "hype" | "fast" | "gg" | "nice";

export interface ReactionPayload {
  id: string;
  playerId: string;
  nickname: string;
  kind: ReactionKind;
}

export interface TimerPausePayload {
  questionId: string;
  paused: boolean;
  remainingMs: number;
  questionStartedAt?: string;
}

export interface RoomSettingsPayload {
  isLocked: boolean;
  teamMode: boolean;
  playerTeams?: Record<string, string | null>;
}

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
  pointsMultiplier: number;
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
  counts: number[];
  totalAnswers: number;
  pointsMultiplier: number;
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
  avatar: string;
  team: string | null;
}

export interface LeaderboardPayload {
  entries: LeaderboardEntry[];
  questionIndex: number;
  totalQuestions: number;
  teamStandings?: TeamStanding[];
}

export interface PodiumPayload {
  topThree: LeaderboardEntry[];
  allEntries: LeaderboardEntry[];
  highlights?: PodiumHighlights;
  playerRecaps?: Record<string, PlayerRecap>;
  teamStandings?: TeamStanding[];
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
  reaction: ReactionPayload;
  timer_pause: TimerPausePayload;
  room_settings: RoomSettingsPayload;
}

export type RoomBroadcastEvent = keyof RoomBroadcastEventMap;
