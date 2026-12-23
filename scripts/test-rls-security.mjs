/**
 * Live Supabase RLS attack-simulation script for Quizmo Stage 2 security.
 *
 * Requires:
 *   NEXT_PUBLIC_SUPABASE_URL
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY
 * And Supabase Dashboard -> Authentication -> Providers -> Anonymous Sign-Ins enabled,
 * plus both 20261224_01_security_expand.sql and 20261224_02_security_contract.sql applied.
 *
 * Usage:
 *   node --env-file=.env.local scripts/test-rls-security.mjs
 */

import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

if (!url || !anonKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY.");
  process.exit(1);
}

function makeAnonClient() {
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

async function run() {
  const clientA = makeAnonClient();
  const clientB = makeAnonClient();

  const authA = await clientA.auth.signInAnonymously();
  assert.ifError(authA.error);
  const uidA = authA.data.user.id;

  const authB = await clientB.auth.signInAnonymously();
  assert.ifError(authB.error);
  const uidB = authB.data.user.id;

  console.log(`Signed in anonymous users A=${uidA.slice(0, 8)}... B=${uidB.slice(0, 8)}...`);

  let quizId = null;
  let roomId = null;

  try {
    // 1. User A creates a private custom quiz + 2 questions
    const quizRes = await clientA
      .from("quizzes")
      .insert({ title: "RLS Test Quiz", description: "Attack test", is_demo: false, owner_id: uidA })
      .select("*")
      .single();
    assert.ifError(quizRes.error);
    quizId = quizRes.data.id;

    const qRes = await clientA
      .from("questions")
      .insert([
        {
          quiz_id: quizId,
          order_index: 0,
          prompt: "2 + 2?",
          choices: ["3", "4", "5", "6"],
          correct_index: 1,
          timer_sec: 20,
          points_multiplier: 1,
        },
      ])
      .select("*");
    assert.ifError(qRes.error);
    const questionId = qRes.data[0].id;

    // 2. Attack: User B cannot see A's quiz in quizzes or list_quizzes_with_counts
    const bList = await clientB.rpc("list_quizzes_with_counts");
    assert.ifError(bList.error);
    assert.equal(bList.data.some((q) => q.id === quizId), false, "User B must not see A's quiz in RPC");

    const bDirectQuiz = await clientB.from("quizzes").select("*").eq("id", quizId);
    assert.equal(bDirectQuiz.data?.length ?? 0, 0, "User B must not read A's quiz directly");

    // 3. Attack: User B cannot update or delete A's quiz or questions
    const bUpdateQuiz = await clientB.from("quizzes").update({ title: "HACKED" }).eq("id", quizId).select("*");
    assert.equal(bUpdateQuiz.data?.length ?? 0, 0, "User B must not update A's quiz");

    const bDeleteQuiz = await clientB.from("quizzes").delete().eq("id", quizId).select("*");
    assert.equal(bDeleteQuiz.data?.length ?? 0, 0, "User B must not delete A's quiz");

    const bQuestions = await clientB.from("questions").select("*").eq("quiz_id", quizId);
    assert.equal(bQuestions.data?.length ?? 0, 0, "User B must not download questions/correct_index");

    const bDeleteQ = await clientB.from("questions").delete().eq("id", questionId).select("*");
    assert.equal(bDeleteQ.data?.length ?? 0, 0, "User B must not delete A's question");

    // 4. User A opens a room & starts question 0
    const pin = String(Math.floor(100000 + Math.random() * 900000));
    const roomRes = await clientA
      .from("rooms")
      .insert({ quiz_id: quizId, pin, status: "lobby", host_id: uidA })
      .select("*")
      .single();
    assert.ifError(roomRes.error);
    roomId = roomRes.data.id;

    // 5. User B joins legitimately as player
    const joinRes = await clientB
      .from("players")
      .insert({ room_id: roomId, nickname: "AttackerB", is_bot: false, user_id: uidB })
      .select("*")
      .single();
    assert.ifError(joinRes.error);
    const playerBId = joinRes.data.id;

    // 6. User A starts question 0
    const startRes = await clientA
      .from("rooms")
      .update({ status: "question", current_question_index: 0, question_started_at: new Date().toISOString() })
      .eq("id", roomId);
    assert.ifError(startRes.error);

    // 7. Attack: User B tries reading correct_index via RPC before reveal
    const bundleRes = await clientB.rpc("get_room_bundle_by_pin", { p_pin: pin });
    assert.ifError(bundleRes.error);
    assert.equal(bundleRes.data.questions[0].correct_index, null, "correct_index must be null before reveal");

    // 8. Attack: User B tries controlling A's room or inflating own score
    const bRoomUpdate = await clientB.from("rooms").update({ status: "podium" }).eq("id", roomId).select("*");
    assert.equal(bRoomUpdate.data?.length ?? 0, 0, "User B must not update A's room");

    const bScoreUpdate = await clientB.from("players").update({ score: 99999 }).eq("id", playerBId);
    assert.ok(bScoreUpdate.error, "User B must be blocked from updating player score");

    // 9. Attack: User B tries direct insert into answers (must fail)
    const bDirectAns = await clientB.from("answers").insert({
      room_id: roomId,
      question_id: questionId,
      player_id: playerBId,
      choice_index: 1,
      elapsed_ms: 0,
      points_awarded: 9999,
    });
    assert.ok(bDirectAns.error, "Direct insert into answers must be blocked");

    // 10. Legitimate submit_answer & host reveal_question_and_score
    const submitRes = await clientB.rpc("submit_answer", {
      p_room_id: roomId,
      p_question_id: questionId,
      p_player_id: playerBId,
      p_choice_index: 1,
    });
    assert.ifError(submitRes.error);
    assert.equal(submitRes.data.inserted, true);

    // Attack: User B cannot call reveal_question_and_score
    const bReveal = await clientB.rpc("reveal_question_and_score", {
      p_room_id: roomId,
      p_question_id: questionId,
    });
    assert.ok(bReveal.error, "Non-host must not be able to reveal/score");

    const aReveal = await clientA.rpc("reveal_question_and_score", {
      p_room_id: roomId,
      p_question_id: questionId,
    });
    assert.ifError(aReveal.error);
    assert.equal(aReveal.data.payload.correctIndex, 1);
    assert.ok(aReveal.data.payload.playerOutcomes[playerBId].pointsAwarded > 0);

    // 11. Attack: User B cannot read or insert ai_generation_logs
    const bLogsRead = await clientB.from("ai_generation_logs").select("*");
    assert.ok(bLogsRead.error, "User B must not read ai_generation_logs");

    const bLogsInsert = await clientB.from("ai_generation_logs").insert({
      client_hash: "fakehash",
      topic: "spam",
    });
    assert.ok(bLogsInsert.error, "User B must not insert ai_generation_logs");

    console.log("ALL RLS ATTACK SIMULATIONS PASSED.");
  } finally {
    if (roomId) await clientA.from("rooms").delete().eq("id", roomId);
    if (quizId) await clientA.from("quizzes").delete().eq("id", quizId);
  }
}

run().catch((err) => {
  console.error("RLS TEST FAILED:", err);
  process.exit(1);
});
