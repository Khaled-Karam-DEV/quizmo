import type { Answer, Player, RoomQuestion } from "@/lib/supabase/types";

export interface FastestFingerHighlight {
  nickname: string;
  avatar: string;
  elapsedMs: number;
  questionIndex: number;
}

export interface ToughestQuestionHighlight {
  prompt: string;
  questionIndex: number;
  correctPct: number;
  totalAnswers: number;
}

export interface PodiumHighlights {
  fastestFinger: FastestFingerHighlight | null;
  toughestQuestion: ToughestQuestionHighlight | null;
}

export interface PlayerRecap {
  correctCount: number;
  totalQuestions: number;
  avgElapsedMs: number | null;
  bestStreak: number;
}

export function computePodiumStats(
  questions: RoomQuestion[],
  players: Player[],
  answers: Answer[]
): { highlights: PodiumHighlights; playerRecaps: Record<string, PlayerRecap> } {
  const questionById = new Map<string, RoomQuestion>();
  const orderedQuestions = [...questions].sort(
    (a, b) => a.order_index - b.order_index
  );
  for (const q of orderedQuestions) {
    questionById.set(q.id, q);
  }

  const playerById = new Map<string, Player>();
  for (const p of players) {
    playerById.set(p.id, p);
  }

  let fastestFinger: FastestFingerHighlight | null = null;
  const questionStats = new Map<string, { correct: number; total: number }>();
  const answerByPlayerQuestion = new Map<string, Answer>();

  for (const answer of answers) {
    const question = questionById.get(answer.question_id);
    if (!question || question.correct_index === null) continue;

    answerByPlayerQuestion.set(`${answer.player_id}:${answer.question_id}`, answer);

    const isCorrect = answer.choice_index === question.correct_index;
    const stats = questionStats.get(question.id) ?? { correct: 0, total: 0 };
    stats.total += 1;
    if (isCorrect) {
      stats.correct += 1;
      const player = playerById.get(answer.player_id);
      if (
        player &&
        (!fastestFinger || answer.elapsed_ms < fastestFinger.elapsedMs)
      ) {
        fastestFinger = {
          nickname: player.nickname,
          avatar: player.avatar,
          elapsedMs: answer.elapsed_ms,
          questionIndex: question.order_index,
        };
      }
    }
    questionStats.set(question.id, stats);
  }

  let toughestQuestion: ToughestQuestionHighlight | null = null;
  for (const question of orderedQuestions) {
    const stats = questionStats.get(question.id);
    if (!stats || stats.total === 0) continue;
    const correctPct = Math.round((stats.correct / stats.total) * 100);
    if (
      !toughestQuestion ||
      correctPct < toughestQuestion.correctPct ||
      (correctPct === toughestQuestion.correctPct &&
        stats.total > toughestQuestion.totalAnswers)
    ) {
      toughestQuestion = {
        prompt: question.prompt,
        questionIndex: question.order_index,
        correctPct,
        totalAnswers: stats.total,
      };
    }
  }

  const playerRecaps: Record<string, PlayerRecap> = {};
  for (const player of players) {
    let correctCount = 0;
    let totalElapsed = 0;
    let answeredCount = 0;
    let currentStreak = 0;
    let bestStreak = 0;

    for (const question of orderedQuestions) {
      if (question.correct_index === null) {
        currentStreak = 0;
        continue;
      }
      const answer = answerByPlayerQuestion.get(`${player.id}:${question.id}`);
      if (!answer) {
        currentStreak = 0;
        continue;
      }

      answeredCount += 1;
      totalElapsed += Math.max(0, answer.elapsed_ms);

      if (answer.choice_index === question.correct_index) {
        correctCount += 1;
        currentStreak += 1;
        if (currentStreak > bestStreak) {
          bestStreak = currentStreak;
        }
      } else {
        currentStreak = 0;
      }
    }

    playerRecaps[player.id] = {
      correctCount,
      totalQuestions: orderedQuestions.length,
      avgElapsedMs:
        answeredCount > 0 ? Math.round(totalElapsed / answeredCount) : null,
      bestStreak,
    };
  }

  return {
    highlights: {
      fastestFinger,
      toughestQuestion,
    },
    playerRecaps,
  };
}
