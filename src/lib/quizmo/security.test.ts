import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it } from "node:test";
import { computePodiumStats } from "./stats.ts";
import { calculateSpeedPoints } from "../realtime/room-channel.ts";
import type { Answer, Player, RoomQuestion } from "../supabase/types.ts";

describe("Stage 2 security — unrevealed questions handling", () => {
  it("ignores questions whose correct_index is null in computePodiumStats", () => {
    const questions: RoomQuestion[] = [
      {
        id: "q-revealed",
        quiz_id: "quiz1",
        order_index: 0,
        prompt: "Revealed?",
        choices: ["A", "B"],
        correct_index: 0,
        timer_sec: 15,
        points_multiplier: 1,
      },
      {
        id: "q-hidden",
        quiz_id: "quiz1",
        order_index: 1,
        prompt: "Hidden?",
        choices: ["A", "B"],
        correct_index: null,
        timer_sec: 15,
        points_multiplier: 2,
      },
    ];

    const players: Player[] = [
      {
        id: "p1",
        room_id: "r1",
        nickname: "Alice",
        score: 1000,
        streak: 1,
        is_bot: false,
        avatar: "butter",
        team: null,
        joined_at: "2026-01-01T00:00:00Z",
      },
    ];

    const answers: Answer[] = [
      {
        id: "a1",
        room_id: "r1",
        question_id: "q-revealed",
        player_id: "p1",
        choice_index: 0,
        elapsed_ms: 1500,
        points_awarded: 950,
        created_at: "",
      },
      {
        id: "a2",
        room_id: "r1",
        question_id: "q-hidden",
        player_id: "p1",
        choice_index: 1,
        elapsed_ms: 500,
        points_awarded: 0,
        created_at: "",
      },
    ];

    const { highlights, playerRecaps } = computePodiumStats(
      questions,
      players,
      answers
    );

    assert.equal(highlights.fastestFinger?.questionIndex, 0);
    assert.equal(highlights.toughestQuestion?.prompt, "Revealed?");
    assert.equal(playerRecaps.p1.correctCount, 1);
    assert.equal(playerRecaps.p1.bestStreak, 1);
  });
});

describe("Stage 2 security — scoring edge cases", () => {
  it("clamps elapsedMs safely and caps streak bonus at 5", () => {
    assert.equal(calculateSpeedPoints(-500, 20, true, 0, 1), 1000);
    assert.equal(calculateSpeedPoints(999999, 20, true, 0, 1), 500);
    assert.equal(calculateSpeedPoints(0, 20, true, 5, 1), 1200);
    assert.equal(calculateSpeedPoints(0, 20, true, 99, 2), 2400);
    assert.equal(calculateSpeedPoints(500, 20, false, 5, 2), 0);
  });
});

describe("Stage 2 security — SQL migration invariants", () => {
  const expandSql = readFileSync(
    resolve("supabase/migrations/20261224_01_security_expand.sql"),
    "utf8"
  );
  const contractSql = readFileSync(
    resolve("supabase/migrations/20261224_02_security_contract.sql"),
    "utf8"
  );
  const schemaSql = readFileSync(resolve("supabase/schema.sql"), "utf8");

  it("defines all ownership columns and server-side RPCs in expand migration", () => {
    assert.match(expandSql, /owner_id\s+uuid/i);
    assert.match(expandSql, /host_id\s+uuid/i);
    assert.match(expandSql, /user_id\s+uuid/i);
    assert.match(expandSql, /function\s+public\.list_quizzes_with_counts/i);
    assert.match(expandSql, /function\s+public\.get_room_bundle_by_pin/i);
    assert.match(expandSql, /function\s+public\.submit_answer/i);
    assert.match(expandSql, /function\s+public\.submit_bot_answer/i);
    assert.match(expandSql, /function\s+public\.reveal_question_and_score/i);
    assert.match(expandSql, /'null'::jsonb/i);
    assert.match(expandSql, /for\s+update/i);
  });

  it("revokes client score/streak updates, direct answers writes, and ai_generation_logs access", () => {
    for (const sql of [contractSql, schemaSql]) {
      assert.match(
        sql,
        /revoke\s+update\s+on\s+public\.players\s+from\s+anon,\s*authenticated/i
      );
      assert.match(
        sql,
        /grant\s+update\s*\(\s*nickname,\s*avatar,\s*team\s*\)\s+on\s+public\.players\s+to\s+authenticated/i
      );
      assert.match(
        sql,
        /revoke\s+insert,\s*update,\s*delete\s+on\s+public\.answers\s+from\s+anon,\s*authenticated/i
      );
      assert.match(
        sql,
        /revoke\s+all\s+on\s+public\.ai_generation_logs\s+from\s+anon,\s*authenticated/i
      );
      assert.doesNotMatch(sql, /create\s+policy\s+"ai_generation_logs_select_public"/i);
      assert.doesNotMatch(sql, /create\s+policy\s+"ai_generation_logs_insert_public"/i);
      assert.doesNotMatch(sql, /create\s+policy\s+"quizzes_update_public"/i);
      assert.doesNotMatch(sql, /create\s+policy\s+"rooms_update_public"/i);
      assert.doesNotMatch(sql, /create\s+policy\s+"players_update_public"/i);
    }
  });
});
