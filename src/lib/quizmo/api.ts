import { getSupabaseClient } from "@/lib/supabase/client";
import type {
  Answer,
  ChoiceTuple,
  Player,
  Question,
  Quiz,
  Room,
  RoomStatus,
} from "@/lib/supabase/types";
import { getAvatarByJoinIndex, normalizeAvatarId } from "./avatars";
import { normalizePin } from "./session";
import { TOPIC_RUN_PREFIX } from "./topics";

export interface QuizSummary {
  id: string;
  title: string;
  description: string | null;
  is_demo: boolean;
  created_at: string;
  questionCount: number;
}

export interface CreateQuestionInput {
  prompt: string;
  choices: ChoiceTuple;
  correctIndex: number;
  timerSec: number;
  pointsMultiplier?: number;
}

export interface CreateQuizInput {
  title: string;
  description?: string;
  questions: CreateQuestionInput[];
}

export interface RoomBundle {
  room: Room;
  quiz: Quiz;
  questions: Question[];
  players: Player[];
}

/**
 * Generates a random 6-digit room PIN (100000–999999).
 */
export function generateSixDigitPin(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

/**
 * Lists all quizzes ordered with demo quizzes first, paired with question counts.
 */
export async function listQuizzesWithCounts(): Promise<QuizSummary[]> {
  const supabase = getSupabaseClient();

  const [quizzesResult, questionsResult] = await Promise.all([
    supabase
      .from("quizzes")
      .select("id, title, description, is_demo, created_at")
      .order("is_demo", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("questions").select("quiz_id"),
  ]);

  if (quizzesResult.error) {
    throw new Error(quizzesResult.error.message);
  }
  if (questionsResult.error) {
    throw new Error(questionsResult.error.message);
  }

  const countByQuiz = new Map<string, number>();
  for (const row of questionsResult.data) {
    countByQuiz.set(row.quiz_id, (countByQuiz.get(row.quiz_id) ?? 0) + 1);
  }

  return quizzesResult.data
    .filter((quiz) => !quiz.description?.startsWith(TOPIC_RUN_PREFIX))
    .map((quiz) => ({
      ...quiz,
      questionCount: countByQuiz.get(quiz.id) ?? 0,
    }));
}

/**
 * Inserts a new quiz (`is_demo: false` per RLS policy) and its ordered questions.
 */
export async function createQuizWithQuestions(
  input: CreateQuizInput
): Promise<{ quiz: Quiz; questions: Question[] }> {
  const supabase = getSupabaseClient();

  const trimmedTitle = input.title.trim();
  const trimmedDescription = input.description?.trim() || null;

  const { data: quiz, error: quizError } = await supabase
    .from("quizzes")
    .insert({
      title: trimmedTitle,
      description: trimmedDescription,
      is_demo: false,
    })
    .select("*")
    .single();

  if (quizError || !quiz) {
    throw new Error(quizError?.message ?? "Failed to create quiz.");
  }

  const questionRows = input.questions.map((question, index) => ({
    quiz_id: quiz.id,
    order_index: index,
    prompt: question.prompt.trim(),
    choices: question.choices.map((choice) => choice.trim()),
    correct_index: question.correctIndex,
    timer_sec: question.timerSec,
    points_multiplier: question.pointsMultiplier === 2 ? 2 : 1,
  }));

  const { data: questions, error: questionsError } = await supabase
    .from("questions")
    .insert(questionRows)
    .select("*")
    .order("order_index", { ascending: true });

  if (questionsError || !questions) {
    throw new Error(questionsError?.message ?? "Failed to save quiz questions.");
  }

  return { quiz, questions };
}

/**
 * Loads a single quiz and its ordered questions for editing in the builder.
 */
export async function getQuizWithQuestions(
  quizId: string
): Promise<{ quiz: Quiz; questions: Question[] } | null> {
  const supabase = getSupabaseClient();
  const [quizResult, questionsResult] = await Promise.all([
    supabase.from("quizzes").select("*").eq("id", quizId).maybeSingle(),
    supabase
      .from("questions")
      .select("*")
      .eq("quiz_id", quizId)
      .order("order_index", { ascending: true }),
  ]);

  if (quizResult.error) {
    throw new Error(quizResult.error.message);
  }
  if (!quizResult.data) {
    return null;
  }
  if (questionsResult.error) {
    throw new Error(questionsResult.error.message);
  }

  return {
    quiz: quizResult.data,
    questions: questionsResult.data ?? [],
  };
}

/**
 * Updates a custom quiz (`is_demo = false`) and replaces its ordered questions.
 */
export async function updateQuizWithQuestions(
  quizId: string,
  input: CreateQuizInput
): Promise<{ quiz: Quiz; questions: Question[] }> {
  const supabase = getSupabaseClient();

  const { data: quiz, error: quizError } = await supabase
    .from("quizzes")
    .update({
      title: input.title.trim(),
      description: input.description?.trim() || null,
    })
    .eq("id", quizId)
    .eq("is_demo", false)
    .select("*")
    .single();

  if (quizError || !quiz) {
    throw new Error(quizError?.message ?? "Could not update quiz.");
  }

  const { error: deleteError } = await supabase
    .from("questions")
    .delete()
    .eq("quiz_id", quizId);

  if (deleteError) {
    throw new Error(deleteError.message ?? "Could not update quiz questions.");
  }

  const questionRows = input.questions.map((question, index) => ({
    quiz_id: quizId,
    order_index: index,
    prompt: question.prompt.trim(),
    choices: question.choices.map((choice) => choice.trim()),
    correct_index: question.correctIndex,
    timer_sec: question.timerSec,
    points_multiplier: question.pointsMultiplier === 2 ? 2 : 1,
  }));

  const { data: questions, error: insertError } = await supabase
    .from("questions")
    .insert(questionRows)
    .select("*")
    .order("order_index", { ascending: true });

  if (insertError || !questions) {
    throw new Error(insertError?.message ?? "Could not save updated questions.");
  }

  return { quiz, questions };
}

/**
 * Deletes a user-created quiz (`is_demo = false`). Sample quizzes are protected both here and by RLS.
 */
export async function deleteCustomQuiz(quizId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("quizzes")
    .delete()
    .eq("id", quizId)
    .eq("is_demo", false);

  if (error) {
    throw new Error(error.message ?? "Could not delete quiz.");
  }
}

/**
 * Creates a live room in `lobby` status with a unique 6-digit PIN.
 * Retries up to 5 times if Postgres returns a unique violation (23505).
 */
export async function createRoom(
  quizId: string,
  options?: { isDemo?: boolean; teamMode?: boolean }
): Promise<Room> {
  const supabase = getSupabaseClient();
  const isDemo = Boolean(options?.isDemo);
  const teamMode = Boolean(options?.teamMode);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const pin = generateSixDigitPin();
    const { data: room, error } = await supabase
      .from("rooms")
      .insert({
        quiz_id: quizId,
        pin,
        status: "lobby",
        current_question_index: 0,
        is_demo: isDemo,
        is_locked: false,
        team_mode: teamMode,
      })
      .select("*")
      .single();

    if (!error && room) {
      return room;
    }

    if (error?.code !== "23505") {
      throw new Error(error?.message ?? "Failed to launch live room.");
    }
  }

  throw new Error("Could not allocate a unique 6-digit room PIN. Please try again.");
}

const FLAGSHIP_DEMO_QUIZ_ID = "11111111-1111-4111-8111-111111111111";

/**
 * Finds the flagship demo quiz ("Why hire Khaled?") and launches a fresh demo room.
 */
export async function launchInstantDemoRoom(): Promise<Room> {
  const supabase = getSupabaseClient();

  const { data: flagshipQuiz, error: flagshipError } = await supabase
    .from("quizzes")
    .select("id")
    .eq("id", FLAGSHIP_DEMO_QUIZ_ID)
    .maybeSingle();

  if (flagshipError) {
    throw new Error(flagshipError.message);
  }
  if (flagshipQuiz) {
    return createRoom(flagshipQuiz.id, { isDemo: true });
  }

  const { data: fallbackQuiz, error } = await supabase
    .from("quizzes")
    .select("id")
    .eq("is_demo", true)
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }
  if (!fallbackQuiz) {
    throw new Error(
      "No demo quiz found. Run supabase/seed.sql in your Supabase SQL Editor first."
    );
  }

  return createRoom(fallbackQuiz.id, { isDemo: true });
}

/**
 * Loads a room, its quiz metadata, ordered questions, and joined players by 6-digit PIN.
 */
export async function getRoomBundleByPin(pin: string): Promise<RoomBundle | null> {
  const normalized = normalizePin(pin);
  if (normalized.length !== 6) return null;

  const supabase = getSupabaseClient();

  const { data: room, error: roomError } = await supabase
    .from("rooms")
    .select("*")
    .eq("pin", normalized)
    .maybeSingle();

  if (roomError) {
    throw new Error(roomError.message);
  }
  if (!room) {
    return null;
  }

  const [quizResult, questionsResult, playersResult] = await Promise.all([
    supabase.from("quizzes").select("*").eq("id", room.quiz_id).single(),
    supabase
      .from("questions")
      .select("*")
      .eq("quiz_id", room.quiz_id)
      .order("order_index", { ascending: true }),
    supabase
      .from("players")
      .select("*")
      .eq("room_id", room.id)
      .order("joined_at", { ascending: true }),
  ]);

  if (quizResult.error || !quizResult.data) {
    throw new Error(quizResult.error?.message ?? "Failed to load room quiz.");
  }
  if (questionsResult.error) {
    throw new Error(questionsResult.error.message);
  }
  if (playersResult.error) {
    throw new Error(playersResult.error.message);
  }

  return {
    room,
    quiz: quizResult.data,
    questions: questionsResult.data,
    players: playersResult.data,
  };
}

/**
 * Inserts a human player row for a live room.
 */
export async function joinRoomAsPlayer(
  roomId: string,
  nickname: string,
  options?: { avatar?: string; joinIndex?: number; team?: string | null }
): Promise<Player> {
  const trimmed = nickname.trim();
  if (!trimmed) {
    throw new Error("Enter a nickname to join.");
  }

  const supabase = getSupabaseClient();
  let avatarId: string;

  if (options?.avatar) {
    avatarId = normalizeAvatarId(options.avatar);
  } else if (typeof options?.joinIndex === "number") {
    avatarId = getAvatarByJoinIndex(options.joinIndex).id;
  } else {
    const { count } = await supabase
      .from("players")
      .select("id", { count: "exact", head: true })
      .eq("room_id", roomId);
    avatarId = getAvatarByJoinIndex(count ?? 0).id;
  }

  const { data: player, error } = await supabase
    .from("players")
    .insert({
      room_id: roomId,
      nickname: trimmed.slice(0, 28),
      is_bot: false,
      avatar: avatarId,
      team: options?.team ?? null,
    })
    .select("*")
    .single();

  if (error || !player) {
    throw new Error(error?.message ?? "Could not join room.");
  }

  return player;
}

export interface RoomStatePatch {
  status?: RoomStatus;
  current_question_index?: number;
  question_started_at?: string | null;
  is_locked?: boolean;
  team_mode?: boolean;
}

/**
 * Updates live room state columns (status, active question index, start timestamp).
 */
export async function updateRoomState(
  roomId: string,
  patch: RoomStatePatch
): Promise<Room> {
  const supabase = getSupabaseClient();
  const { data: room, error } = await supabase
    .from("rooms")
    .update(patch)
    .eq("id", roomId)
    .select("*")
    .single();

  if (error || !room) {
    throw new Error(error?.message ?? "Failed to update room state.");
  }

  return room;
}

export interface SubmitAnswerInput {
  roomId: string;
  questionId: string;
  playerId: string;
  choiceIndex: number;
  elapsedMs: number;
}

/**
 * Locks a player's answer for a question. Treats duplicate unique-constraint
 * submissions (Postgres code 23505) gracefully as already locked.
 */
export async function submitPlayerAnswer(
  input: SubmitAnswerInput
): Promise<{ inserted: boolean }> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from("answers").insert({
    room_id: input.roomId,
    question_id: input.questionId,
    player_id: input.playerId,
    choice_index: input.choiceIndex,
    elapsed_ms: Math.max(0, Math.round(input.elapsedMs)),
    points_awarded: 0,
  });

  if (!error) {
    return { inserted: true };
  }

  if (error.code === "23505") {
    return { inserted: false };
  }

  throw new Error(error.message ?? "Failed to submit answer.");
}

/**
 * Fetches all locked answers for a room's question (used by host reveal tally).
 */
export async function getQuestionAnswers(
  roomId: string,
  questionId: string
): Promise<Answer[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("answers")
    .select("*")
    .eq("room_id", roomId)
    .eq("question_id", questionId);

  if (error) {
    throw new Error(error.message ?? "Failed to load question answers.");
  }

  return data ?? [];
}

/**
 * Fetches a single player's locked answer for reload recovery mid-question.
 */
export async function getPlayerAnswerForQuestion(
  roomId: string,
  questionId: string,
  playerId: string
): Promise<Answer | null> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("answers")
    .select("*")
    .eq("room_id", roomId)
    .eq("question_id", questionId)
    .eq("player_id", playerId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message ?? "Failed to load existing answer.");
  }

  return data ?? null;
}

/**
 * Persists a player's authoritative score and streak after a question reveal.
 */
export async function updatePlayerScoreAndStreak(
  playerId: string,
  score: number,
  streak: number
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("players")
    .update({
      score: Math.max(0, Math.round(score)),
      streak: Math.max(0, Math.round(streak)),
    })
    .eq("id", playerId);

  if (error) {
    throw new Error(error.message ?? "Failed to update player score.");
  }
}

/**
 * Fetches all locked answers for an entire room (used for podium highlights and player recaps).
 */
export async function getRoomAnswers(roomId: string): Promise<Answer[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("answers")
    .select("*")
    .eq("room_id", roomId);

  if (error) {
    throw new Error(error.message ?? "Failed to load room answers.");
  }

  return data ?? [];
}

/**
 * Updates a player's assigned team.
 */
export async function updatePlayerTeam(
  playerId: string,
  team: string | null
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("players")
    .update({ team })
    .eq("id", playerId);

  if (error) {
    throw new Error(error.message ?? "Failed to update player team.");
  }
}

/**
 * Inserts simulated bot players (`is_bot: true`) into a live room.
 */
export async function insertDemoBots(
  roomId: string,
  profiles: Array<{ nickname: string; avatar?: string; team?: string | null }>,
  startIndex: number = 0
): Promise<Player[]> {
  if (profiles.length === 0) return [];
  const supabase = getSupabaseClient();
  const rows = profiles.map((profile, idx) => ({
    room_id: roomId,
    nickname: profile.nickname.trim().slice(0, 28),
    score: 0,
    streak: 0,
    is_bot: true,
    avatar: profile.avatar
      ? normalizeAvatarId(profile.avatar, startIndex + idx)
      : getAvatarByJoinIndex(startIndex + idx).id,
    team: profile.team ?? null,
  }));

  const { data, error } = await supabase
    .from("players")
    .insert(rows)
    .select("*");

  if (error) {
    throw new Error(error.message ?? "Failed to add demo bots.");
  }

  return data ?? [];
}

/**
 * Removes a player row from a live room (used when a player leaves, disconnects, or is kicked).
 */
export async function removePlayer(playerId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("players")
    .delete()
    .eq("id", playerId);

  if (error) {
    throw new Error(error.message ?? "Failed to remove player.");
  }
}
