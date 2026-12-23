"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  Flame,
  Home,
  Loader2,
  Lock,
  LogOut,
  Radio,
  Users,
  XCircle,
} from "lucide-react";
import { StageHeader } from "@/components/stage-header";
import { LeaderboardView } from "@/components/stage/leaderboard-view";
import { PodiumView } from "@/components/stage/podium-view";
import { ResponseBars } from "@/components/stage/response-bars";
import {
  getPlayerAnswerForQuestion,
  getQuestionAnswers,
  getRoomBundleByPin,
  submitPlayerAnswer,
  type RoomBundle,
} from "@/lib/quizmo/api";
import {
  clearPlayerSession,
  formatPin,
  loadPlayerSession,
  type PlayerSession,
} from "@/lib/quizmo/session";
import {
  calculateSpeedPoints,
  createRoomChannel,
  type RoomChannelHandle,
} from "@/lib/realtime/room-channel";
import type {
  LeaderboardEntry,
  PodiumPayload,
  QuestionStartPayload,
  RevealResultsPayload,
} from "@/lib/realtime/types";
import { useCountdown } from "@/lib/realtime/use-countdown";
import { getSupabaseClient } from "@/lib/supabase/client";
import type { Player } from "@/lib/supabase/types";

type PlayerPhase = "lobby" | "question" | "reveal" | "leaderboard" | "podium";

const CHOICE_LABELS = ["A", "B", "C", "D"] as const;

interface PlayerStageProps {
  pin: string;
}

function formatTimecode(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function buildLeaderboardFromPlayers(players: Player[]): LeaderboardEntry[] {
  const sorted = [...players].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.joined_at.localeCompare(b.joined_at);
  });

  return sorted.map((player, index) => ({
    playerId: player.id,
    nickname: player.nickname,
    score: player.score,
    delta: 0,
    streak: player.streak,
    rank: index + 1,
    isBot: player.is_bot,
  }));
}

export function PlayerStage({ pin }: PlayerStageProps) {
  const router = useRouter();
  const [session, setSession] = useState<PlayerSession | null>(null);
  const [bundle, setBundle] = useState<RoomBundle | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [phase, setPhase] = useState<PlayerPhase>("lobby");
  const [activeQuestion, setActiveQuestion] =
    useState<QuestionStartPayload | null>(null);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [submittingChoice, setSubmittingChoice] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [revealPayload, setRevealPayload] =
    useState<RevealResultsPayload | null>(null);
  const [leaderboardEntries, setLeaderboardEntries] = useState<
    LeaderboardEntry[]
  >([]);
  const [podiumPayload, setPodiumPayload] = useState<PodiumPayload | null>(null);
  const [channelStatus, setChannelStatus] = useState<string>("CONNECTING");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const channelRef = useRef<RoomChannelHandle | null>(null);
  const activeQuestionIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeQuestionIdRef.current = activeQuestion?.questionId ?? null;
  }, [activeQuestion]);

  const countdown = useCountdown(
    activeQuestion?.questionStartedAt ?? null,
    activeQuestion?.timerSec ?? 20,
    phase === "question" && Boolean(activeQuestion)
  );

  // Initial load + mid-game reload recovery
  useEffect(() => {
    const existing = loadPlayerSession(pin);
    if (!existing) {
      router.replace(`/join?pin=${pin}`);
      return;
    }

    let active = true;
    getRoomBundleByPin(pin)
      .then(async (result) => {
        if (!active) return;
        if (!result) {
          setError("This room is no longer available.");
          return;
        }

        setSession(existing);
        setBundle(result);
        setPlayers(result.players);

        const status = result.room.status;
        const currentQ = result.questions[result.room.current_question_index];

        if (status === "question" && currentQ && result.room.question_started_at) {
          const hydratedQuestion: QuestionStartPayload = {
            questionId: currentQ.id,
            index: result.room.current_question_index,
            total: result.questions.length,
            prompt: currentQ.prompt,
            choices: currentQ.choices,
            timerSec: currentQ.timer_sec,
            questionStartedAt: result.room.question_started_at,
          };
          const existingAnswer = await getPlayerAnswerForQuestion(
            result.room.id,
            currentQ.id,
            existing.playerId
          );
          if (!active) return;
          setActiveQuestion(hydratedQuestion);
          activeQuestionIdRef.current = currentQ.id;
          if (existingAnswer) {
            setSelectedChoice(existingAnswer.choice_index);
            setIsLocked(true);
          }
          setPhase("question");
        } else if (status === "reveal" && currentQ) {
          const answers = await getQuestionAnswers(result.room.id, currentQ.id);
          if (!active) return;
          const counts: [number, number, number, number] = [0, 0, 0, 0];
          for (const answer of answers) {
            if (answer.choice_index >= 0 && answer.choice_index <= 3) {
              counts[answer.choice_index] += 1;
            }
          }
          const myAnswer = answers.find(
            (answer) => answer.player_id === existing.playerId
          );
          const myPlayer = result.players.find(
            (player) => player.id === existing.playerId
          );
          const isCorrect =
            myAnswer !== undefined &&
            myAnswer.choice_index === currentQ.correct_index;
          const pts = myAnswer
            ? calculateSpeedPoints(
                myAnswer.elapsed_ms,
                currentQ.timer_sec,
                isCorrect,
                Math.max(0, (myPlayer?.streak ?? 0) - (isCorrect ? 1 : 0))
              )
            : 0;

          setActiveQuestion({
            questionId: currentQ.id,
            index: result.room.current_question_index,
            total: result.questions.length,
            prompt: currentQ.prompt,
            choices: currentQ.choices,
            timerSec: currentQ.timer_sec,
            questionStartedAt:
              result.room.question_started_at ?? new Date().toISOString(),
          });
          setSelectedChoice(myAnswer?.choice_index ?? null);
          setIsLocked(true);
          setRevealPayload({
            questionId: currentQ.id,
            correctIndex: currentQ.correct_index,
            counts,
            totalAnswers: answers.length,
            playerOutcomes: {
              [existing.playerId]: {
                choiceIndex: myAnswer?.choice_index ?? null,
                isCorrect,
                pointsAwarded: pts,
                totalScore: myPlayer?.score ?? 0,
                streak: myPlayer?.streak ?? 0,
              },
            },
          });
          setPhase("reveal");
        } else if (status === "leaderboard") {
          setLeaderboardEntries(buildLeaderboardFromPlayers(result.players));
          setPhase("leaderboard");
        } else if (status === "podium" || status === "ended") {
          const allEntries = buildLeaderboardFromPlayers(result.players);
          setLeaderboardEntries(allEntries);
          setPodiumPayload({
            topThree: allEntries.slice(0, 3),
            allEntries,
          });
          setPhase("podium");
        } else {
          setPhase("lobby");
        }

        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load room.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [pin, router]);

  // Realtime Broadcast + Presence + player INSERT subscription
  useEffect(() => {
    if (!bundle || !session) return;
    const supabase = getSupabaseClient();
    const roomId = bundle.room.id;

    const roomChannel = createRoomChannel(supabase, bundle.room.pin, {
      presenceKey: session.playerId,
      handlers: {
        question_start: (payload) => {
          setActiveQuestion(payload);
          activeQuestionIdRef.current = payload.questionId;
          setSelectedChoice(null);
          setIsLocked(false);
          setSubmitError(null);
          setRevealPayload(null);
          setPhase("question");
        },
        answer_lock: (payload) => {
          if (payload.questionId === activeQuestionIdRef.current) {
            setIsLocked(true);
          }
        },
        reveal_results: (payload) => {
          setRevealPayload(payload);
          setIsLocked(true);
          setPhase("reveal");
        },
        leaderboard: (payload) => {
          setLeaderboardEntries(payload.entries);
          setPhase("leaderboard");
        },
        podium: (payload) => {
          setPodiumPayload(payload);
          setLeaderboardEntries(payload.allEntries);
          setPhase("podium");
        },
      },
      onStatusChange: (status) => {
        setChannelStatus(status);
        if (status === "SUBSCRIBED") {
          void roomChannel.trackPresence({
            playerId: session.playerId,
            nickname: session.nickname,
            isBot: false,
            joinedAt: session.joinedAt,
          });
        }
      },
    });

    channelRef.current = roomChannel;

    const playersChannel = supabase
      .channel(`player-stage-roster:${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "players",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          const inserted = payload.new as Player;
          if (!inserted?.id) return;
          setPlayers((prev) => {
            if (prev.some((player) => player.id === inserted.id)) {
              return prev;
            }
            return [...prev, inserted];
          });
        }
      )
      .subscribe();

    return () => {
      channelRef.current = null;
      void roomChannel.unsubscribe();
      void supabase.removeChannel(playersChannel);
    };
  }, [bundle, session]);

  async function handleSelectChoice(choiceIndex: number) {
    if (!bundle || !session || !activeQuestion) return;
    if (isLocked || submittingChoice || countdown.isExpired) return;

    setSelectedChoice(choiceIndex);
    setIsLocked(true);
    setSubmittingChoice(true);
    setSubmitError(null);

    const elapsedMs = Math.max(
      0,
      activeQuestion.timerSec * 1000 - countdown.remainingMs
    );

    try {
      await submitPlayerAnswer({
        roomId: bundle.room.id,
        questionId: activeQuestion.questionId,
        playerId: session.playerId,
        choiceIndex,
        elapsedMs,
      });

      await channelRef.current?.broadcast("answer_submitted", {
        questionId: activeQuestion.questionId,
        playerId: session.playerId,
      });
    } catch (err) {
      setIsLocked(false);
      setSelectedChoice(null);
      setSubmitError(
        err instanceof Error ? err.message : "Could not lock answer. Try again."
      );
    } finally {
      setSubmittingChoice(false);
    }
  }

  function handleLeave() {
    clearPlayerSession(pin);
    router.push("/");
  }

  const isConnected = channelStatus === "SUBSCRIBED";

  const myOutcome = useMemo(() => {
    if (!revealPayload || !session) return null;
    return revealPayload.playerOutcomes[session.playerId] ?? null;
  }, [revealPayload, session]);

  const myLeaderboardEntry = useMemo(() => {
    if (!session) return null;
    return (
      leaderboardEntries.find((entry) => entry.playerId === session.playerId) ??
      null
    );
  }, [leaderboardEntries, session]);

  const inputDisabled = isLocked || submittingChoice || countdown.isExpired;

  return (
    <div className="pt-safe pb-safe flex min-h-[100dvh] flex-col bg-canvas">
      <StageHeader
        maxWidthClass="max-w-md"
        rightSlot={
          <span className="rounded-full border border-hairline bg-surface px-3 py-1 font-mono text-xs font-medium text-ink-primary tabular-nums">
            PIN {formatPin(pin)}
          </span>
        }
      />

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-between gap-6 px-5 py-6">
        {loading ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-ink-secondary">
            <Loader2 className="h-6 w-6 animate-spin text-lime" strokeWidth={2} />
            <span className="text-sm">Connecting to stage…</span>
          </div>
        ) : error || !bundle || !session ? (
          <div className="my-auto rounded-[var(--radius-lg)] border border-hairline bg-surface p-6 text-center">
            <h1 className="font-display text-xl font-semibold text-ink-primary">
              Connection issue
            </h1>
            <p className="mt-2 text-sm text-ink-secondary">
              {error ?? "Could not join this stage."}
            </p>
            <Link
              href={`/join?pin=${pin}`}
              className="mt-6 inline-flex min-h-11 items-center justify-center rounded-[var(--radius-md)] border border-border-strong bg-elevated px-4 text-sm font-medium text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
            >
              Rejoin room
            </Link>
          </div>
        ) : (
          <>
            {/* PHASE 1: WAITING LOBBY */}
            {phase === "lobby" ? (
              <>
                <section className="space-y-4">
                  <div className="flex items-center justify-center">
                    <span className="inline-flex items-center gap-2 rounded-full border border-hairline bg-surface px-3.5 py-1.5 font-mono text-xs text-ink-secondary">
                      <Radio
                        className={`h-3.5 w-3.5 ${
                          isConnected ? "text-lime" : "text-ink-muted"
                        }`}
                        strokeWidth={1.75}
                      />
                      <span>
                        {isConnected
                          ? "Connected · Waiting for host"
                          : "Connecting to room…"}
                      </span>
                    </span>
                  </div>

                  <div className="rounded-[var(--radius-lg)] border border-hairline bg-surface p-6 text-center">
                    <p className="text-xs font-medium text-lime">
                      You&apos;re in
                    </p>
                    <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-ink-primary break-words">
                      {session.nickname}
                    </h1>
                    <p className="mt-3 text-sm text-ink-secondary">
                      {bundle.quiz.title}
                    </p>
                    <p className="mt-1 font-mono text-xs text-ink-muted tabular-nums">
                      <span className="font-archivo-black text-base">
                        {bundle.questions.length}{" "}
                        {bundle.questions.length === 1 ? "question" : "questions"}
                      </span>{" "}
                      · Watch this screen when the round begins
                    </p>
                  </div>

                  <div className="rounded-[var(--radius-lg)] border border-hairline bg-surface p-5">
                    <div className="flex items-center justify-between border-b border-hairline pb-3">
                      <div className="flex items-center gap-2 text-sm font-medium text-ink-primary">
                        <Users className="h-4 w-4 text-lime" strokeWidth={1.75} />
                        <span>In the room</span>
                      </div>
                      <span className="font-mono text-xs text-ink-secondary tabular-nums">
                        {players.length}{" "}
                        {players.length === 1 ? "player" : "players"}
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      {players.map((player) => {
                        const isSelf = player.id === session.playerId;
                        return (
                          <span
                            key={player.id}
                            className={`rounded-full border px-3 py-1 text-xs font-medium ${
                              isSelf
                                ? "border-lime bg-lime-soft text-lime"
                                : "border-hairline bg-inset text-ink-secondary"
                            }`}
                          >
                            {player.nickname}
                            {isSelf ? " (you)" : ""}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </section>

                <button
                  type="button"
                  onClick={handleLeave}
                  className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] border border-hairline bg-surface px-4 text-sm font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
                >
                  <LogOut className="h-4 w-4" strokeWidth={1.75} />
                  <span>Leave room</span>
                </button>
              </>
            ) : null}

            {/* PHASE 2: ACTIVE QUESTION */}
            {phase === "question" && activeQuestion ? (
              <div className="flex flex-1 flex-col gap-5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between font-mono text-xs tabular-nums">
                    <span className="rounded-full border border-hairline bg-surface px-3 py-1 font-medium text-ink-primary">
                      Q{activeQuestion.index + 1} / {activeQuestion.total}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface px-3 py-1 font-semibold ${
                        countdown.remainingSec <= 5
                          ? "text-error"
                          : "text-lime"
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" strokeWidth={2} />
                      {formatTimecode(countdown.remainingSec)}
                    </span>
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface">
                    <div
                      className={`h-full w-full origin-left rounded-full transition-transform duration-100 ease-linear ${
                        countdown.remainingSec <= 5 ? "bg-error" : "bg-lime"
                      }`}
                      style={{
                        transform: `scaleX(${countdown.progress})`,
                      }}
                      aria-hidden="true"
                    />
                  </div>
                </div>

                <section className="rounded-[var(--radius-lg)] border border-hairline bg-surface p-5">
                  <h1 className="font-display text-xl leading-snug font-semibold tracking-tight text-ink-primary">
                    {activeQuestion.prompt}
                  </h1>
                </section>

                {submitError ? (
                  <p
                    role="alert"
                    className="rounded-[var(--radius-md)] border border-error bg-error-soft px-4 py-2.5 text-xs text-error"
                  >
                    {submitError}
                  </p>
                ) : null}

                <div className="grid gap-3">
                  {activeQuestion.choices.map((choice, index) => {
                    const isSelected = selectedChoice === index;
                    return (
                      <button
                        key={index}
                        type="button"
                        onClick={() => void handleSelectChoice(index)}
                        disabled={inputDisabled}
                        className={`flex min-h-[60px] w-full items-center gap-3 rounded-[var(--radius-md)] border px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime ${
                          isSelected
                            ? "border-lime bg-lime-soft text-ink-primary"
                            : inputDisabled
                              ? "cursor-not-allowed border-hairline bg-surface/60 text-ink-muted"
                              : "cursor-pointer border-hairline bg-surface text-ink-primary hover:border-border-strong hover:bg-elevated active:border-lime"
                        }`}
                      >
                        <span
                          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] font-mono text-sm font-semibold ${
                            isSelected
                              ? "bg-lime text-lime-ink"
                              : "border border-border-strong bg-inset text-ink-secondary"
                          }`}
                        >
                          {CHOICE_LABELS[index]}
                        </span>
                        <span className="text-sm font-medium leading-snug sm:text-base">
                          {choice}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-auto flex items-center justify-center">
                  {isLocked && selectedChoice !== null ? (
                    <span className="inline-flex items-center gap-2 rounded-full border border-lime/50 bg-lime-soft px-4 py-2 font-mono text-xs font-medium text-lime">
                      <Lock className="h-3.5 w-3.5" strokeWidth={2} />
                      <span>Answer locked · Waiting for reveal</span>
                    </span>
                  ) : countdown.isExpired ? (
                    <span className="inline-flex items-center gap-2 rounded-full border border-border-strong bg-surface px-4 py-2 font-mono text-xs text-ink-secondary">
                      <Clock className="h-3.5 w-3.5 text-error" strokeWidth={2} />
                      <span>Time&apos;s up · Waiting for reveal</span>
                    </span>
                  ) : (
                    <span className="font-mono text-xs text-ink-muted">
                      Tap one answer to lock it in
                    </span>
                  )}
                </div>
              </div>
            ) : null}

            {/* PHASE 3: REVEAL */}
            {phase === "reveal" && activeQuestion && revealPayload ? (
              <div className="flex flex-1 flex-col gap-5">
                <section
                  className={`rounded-[var(--radius-lg)] border p-5 text-center ${
                    myOutcome?.isCorrect
                      ? "border-lime bg-lime-soft"
                      : "border-error bg-error-soft"
                  }`}
                >
                  <div className="flex flex-col items-center gap-2">
                    {myOutcome?.isCorrect ? (
                      <CheckCircle2
                        className="h-8 w-8 text-lime"
                        strokeWidth={2}
                      />
                    ) : (
                      <XCircle
                        className="h-8 w-8 text-error"
                        strokeWidth={2}
                      />
                    )}
                    <h1 className="font-display text-2xl font-semibold text-ink-primary">
                      {myOutcome?.isCorrect
                        ? "Correct"
                        : myOutcome?.choiceIndex === null ||
                            myOutcome?.choiceIndex === undefined
                          ? "No answer"
                          : "Incorrect"}
                    </h1>

                    <div className="flex flex-wrap items-center justify-center gap-2 font-mono tabular-nums">
                      <span
                        className={`text-base font-semibold ${
                          myOutcome?.isCorrect ? "text-lime" : "text-error"
                        }`}
                      >
                        +{(myOutcome?.pointsAwarded ?? 0).toLocaleString()} pts
                      </span>
                      {myOutcome && myOutcome.streak >= 2 ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-lime/40 bg-canvas/40 px-2 py-0.5 text-xs font-medium text-lime">
                          <Flame className="h-3 w-3" strokeWidth={2} />
                          {myOutcome.streak}× streak
                        </span>
                      ) : null}
                    </div>
                  </div>
                </section>

                <div className="space-y-2.5">
                  <p className="font-mono text-xs text-ink-muted tabular-nums">
                    Q{activeQuestion.index + 1} · {revealPayload.totalAnswers}{" "}
                    {revealPayload.totalAnswers === 1 ? "answer" : "answers"}
                  </p>
                  <ResponseBars
                    choices={activeQuestion.choices}
                    counts={revealPayload.counts}
                    totalAnswers={revealPayload.totalAnswers}
                    correctIndex={revealPayload.correctIndex}
                    selectedChoiceIndex={
                      myOutcome?.choiceIndex ?? selectedChoice
                    }
                    compact
                  />
                </div>

                <p className="mt-auto text-center font-mono text-xs text-ink-muted">
                  Waiting for host to open leaderboard…
                </p>
              </div>
            ) : null}

            {/* PHASE 4: LEADERBOARD */}
            {phase === "leaderboard" ? (
              <div className="flex flex-1 flex-col gap-5">
                {myLeaderboardEntry ? (
                  <section className="flex items-center justify-between rounded-[var(--radius-lg)] border border-lime/60 bg-lime-soft p-5">
                    <div>
                      <p className="font-mono text-xs text-lime">
                        Your position
                      </p>
                      <p className="mt-1 font-display text-3xl font-semibold text-ink-primary tabular-nums">
                        #{myLeaderboardEntry.rank}
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p className="text-xl font-semibold text-ink-primary">
                        {myLeaderboardEntry.score.toLocaleString()}
                      </p>
                      {myLeaderboardEntry.delta > 0 ? (
                        <p className="text-xs font-medium text-lime">
                          +{myLeaderboardEntry.delta.toLocaleString()} this round
                        </p>
                      ) : (
                        <p className="text-xs text-ink-secondary">points</p>
                      )}
                    </div>
                  </section>
                ) : null}

                <LeaderboardView
                  entries={leaderboardEntries}
                  highlightPlayerId={session.playerId}
                  title="Live standings"
                />

                <p className="mt-auto text-center font-mono text-xs text-ink-muted">
                  Waiting for host to advance…
                </p>
              </div>
            ) : null}

            {/* PHASE 5: FINAL PODIUM */}
            {phase === "podium" && podiumPayload ? (
              <div className="flex flex-1 flex-col gap-5">
                <div className="text-center">
                  <p className="font-mono text-xs text-lime">
                    Session complete
                  </p>
                  <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink-primary">
                    {bundle.quiz.title}
                  </h1>
                </div>

                <PodiumView
                  topThree={podiumPayload.topThree}
                  allEntries={podiumPayload.allEntries}
                  highlightPlayerId={session.playerId}
                />

                <div className="mt-auto grid gap-3">
                  <Link
                    href="/join"
                    className="inline-flex min-h-12 w-full items-center justify-center rounded-[var(--radius-md)] bg-lime px-5 text-sm font-medium text-lime-ink transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
                  >
                    Join another room
                  </Link>
                  <Link
                    href="/"
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-md)] border border-hairline bg-surface px-4 text-sm font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
                  >
                    <Home className="h-4 w-4" strokeWidth={1.75} />
                    <span>Back to home</span>
                  </Link>
                </div>
              </div>
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}
