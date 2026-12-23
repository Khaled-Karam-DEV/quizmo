import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computePodiumStats } from "./stats.ts";
import { calculateSpeedPoints, getRemainingMs } from "../realtime/room-channel.ts";
import type { Answer, Player, Question } from "../supabase/types.ts";

describe("calculateSpeedPoints", () => {
  it("returns 0 when answer is incorrect or timerSec <= 0", () => {
    assert.equal(calculateSpeedPoints(1000, 20, false, 3, 1), 0);
    assert.equal(calculateSpeedPoints(1000, 20, false, 3, 2), 0);
    assert.equal(calculateSpeedPoints(1000, 0, true, 0, 1), 0);
  });

  it("awards speed-weighted points with capped streak bonus", () => {
    assert.equal(calculateSpeedPoints(0, 20, true, 0, 1), 1000);
    assert.equal(calculateSpeedPoints(20000, 20, true, 0, 1), 500);
    assert.equal(calculateSpeedPoints(0, 20, true, 2, 1), 1080);
    // streak bonus capped at 5 * 40 = 200
    assert.equal(calculateSpeedPoints(0, 20, true, 9, 1), 1200);
  });

  it("doubles total points when multiplier is 2", () => {
    assert.equal(calculateSpeedPoints(0, 20, true, 0, 2), 2000);
    assert.equal(calculateSpeedPoints(10000, 20, true, 1, 2), 1580);
  });
});

describe("getRemainingMs", () => {
  it("calculates server-anchored remaining milliseconds accurately", () => {
    const startIso = "2026-01-01T12:00:00.000Z";
    const startMs = Date.parse(startIso);
    assert.equal(getRemainingMs(startIso, 20, startMs + 5000), 15000);
    assert.equal(getRemainingMs(startIso, 20, startMs + 25000), 0);
    assert.equal(getRemainingMs("invalid", 20, startMs), 0);
  });
});

describe("computePodiumStats", () => {
  it("computes fastestFinger, toughestQuestion, and playerRecaps", () => {
    const questions: Question[] = [
      {
        id: "q1",
        quiz_id: "quiz1",
        order_index: 0,
        prompt: "First?",
        choices: ["A", "B", "C", "D"],
        correct_index: 1,
        timer_sec: 20,
        points_multiplier: 1,
      },
      {
        id: "q2",
        quiz_id: "quiz1",
        order_index: 1,
        prompt: "Second?",
        choices: ["True", "False"],
        correct_index: 0,
        timer_sec: 15,
        points_multiplier: 2,
      },
    ];

    const players: Player[] = [
      {
        id: "p1",
        room_id: "r1",
        nickname: "Alice",
        score: 2000,
        streak: 2,
        is_bot: false,
        avatar: "ring",
        team: "Red",
        joined_at: "2026-01-01T00:00:00Z",
      },
      {
        id: "p2",
        room_id: "r1",
        nickname: "Bob",
        score: 900,
        streak: 0,
        is_bot: false,
        avatar: "diamond",
        team: "Blue",
        joined_at: "2026-01-01T00:00:01Z",
      },
    ];

    const answers: Answer[] = [
      {
        id: "a1",
        room_id: "r1",
        question_id: "q1",
        player_id: "p1",
        choice_index: 1,
        elapsed_ms: 2000,
        points_awarded: 0,
        created_at: "",
      },
      {
        id: "a2",
        room_id: "r1",
        question_id: "q1",
        player_id: "p2",
        choice_index: 1,
        elapsed_ms: 1400,
        points_awarded: 0,
        created_at: "",
      },
      {
        id: "a3",
        room_id: "r1",
        question_id: "q2",
        player_id: "p1",
        choice_index: 0,
        elapsed_ms: 4000,
        points_awarded: 0,
        created_at: "",
      },
      {
        id: "a4",
        room_id: "r1",
        question_id: "q2",
        player_id: "p2",
        choice_index: 1,
        elapsed_ms: 2600,
        points_awarded: 0,
        created_at: "",
      },
    ];

    const { highlights, playerRecaps } = computePodiumStats(
      questions,
      players,
      answers
    );

    assert.equal(highlights.fastestFinger?.nickname, "Bob");
    assert.equal(highlights.fastestFinger?.elapsedMs, 1400);
    assert.equal(highlights.toughestQuestion?.prompt, "Second?");
    assert.equal(highlights.toughestQuestion?.correctPct, 50);

    assert.deepEqual(playerRecaps.p1, {
      correctCount: 2,
      totalQuestions: 2,
      avgElapsedMs: 3000,
      bestStreak: 2,
    });
    assert.deepEqual(playerRecaps.p2, {
      correctCount: 1,
      totalQuestions: 2,
      avgElapsedMs: 2000,
      bestStreak: 1,
    });
  });
});
