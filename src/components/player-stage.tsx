"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Check, Clock, X } from "lucide-react";
import { CountdownRing } from "@/components/countdown-ring";
import { PlayerAvatar } from "@/components/player-avatar";
import { ReactionBar } from "@/components/reaction-bar";
import { StageHeader } from "@/components/stage-header";
import { LeaderboardView } from "@/components/stage/leaderboard-view";
import { PodiumView } from "@/components/stage/podium-view";
import { ResponseBars } from "@/components/stage/response-bars";
import {
  getPlayerAnswerForQuestion,
  getQuestionAnswers,
  getRoomAnswers,
  getRoomBundleByPin,
  removePlayer,
  submitPlayerAnswer,
  type RoomBundle,
} from "@/lib/quizmo/api";
import {
  clearPlayerSession,
  formatPin,
  loadPlayerSession,
  type PlayerSession,
} from "@/lib/quizmo/session";
import { computePodiumStats } from "@/lib/quizmo/stats";
import {
  computeTeamStandings,
  getTeamOption,
  type TeamStanding,
} from "@/lib/quizmo/teams";
import {
  calculateSpeedPoints,
  createRoomChannel,
  type RoomChannelHandle,
} from "@/lib/realtime/room-channel";
import type {
  LeaderboardEntry,
  PodiumPayload,
  QuestionStartPayload,
  ReactionKind,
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
    avatar: player.avatar,
    team: player.team,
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
  const [pausedRemainingMs, setPausedRemainingMs] = useState<number | null>(null);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [submittingChoice, setSubmittingChoice] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [revealPayload, setRevealPayload] =
    useState<RevealResultsPayload | null>(null);
  const [leaderboardEntries, setLeaderboardEntries] = useState<
    LeaderboardEntry[]
  >([]);
  const [teamStandings, setTeamStandings] = useState<TeamStanding[]>([]);
  const [podiumPayload, setPodiumPayload] = useState<PodiumPayload | null>(null);
  const [channelStatus, setChannelStatus] = useState<string>("CONNECTING");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [kicked, setKicked] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const channelRef = useRef<RoomChannelHandle | null>(null);
  const activeQuestionIdRef = useRef<string | null>(null);
  const leavingRef = useRef(false);

  useEffect(() => {
    activeQuestionIdRef.current = activeQuestion?.questionId ?? null;
  }, [activeQuestion]);

  const countdown = useCountdown(
    activeQuestion?.questionStartedAt ?? null,
    activeQuestion?.timerSec ?? 20,
    phase === "question" && Boolean(activeQuestion),
    pausedRemainingMs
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
          setError("That game is no longer open.");
          return;
        }

        const myPlayer = result.players.find(
          (player) => player.id === existing.playerId
        );
        if (!myPlayer) {
          clearPlayerSession(pin);
          router.replace(`/join?pin=${pin}`);
          return;
        }

        setSession({
          ...existing,
          avatar: myPlayer.avatar,
          team: myPlayer.team,
        });
        setBundle(result);
        setPlayers(result.players);

        const status = result.room.status;
        const currentQ = result.questions[result.room.current_question_index];
        const roomTeamMode = Boolean(result.room.team_mode);

        if (status === "question" && currentQ && result.room.question_started_at) {
          const hydratedQuestion: QuestionStartPayload = {
            questionId: currentQ.id,
            index: result.room.current_question_index,
            total: result.questions.length,
            prompt: currentQ.prompt,
            choices: currentQ.choices,
            timerSec: currentQ.timer_sec,
            pointsMultiplier: currentQ.points_multiplier === 2 ? 2 : 1,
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
          const counts = Array.from({ length: currentQ.choices.length }, () => 0);
          for (const answer of answers) {
            if (answer.choice_index >= 0 && answer.choice_index < counts.length) {
              counts[answer.choice_index] += 1;
            }
          }
          const myAnswer = answers.find(
            (answer) => answer.player_id === existing.playerId
          );
          const isCorrect =
            myAnswer !== undefined &&
            myAnswer.choice_index === currentQ.correct_index;
          const multiplier = currentQ.points_multiplier === 2 ? 2 : 1;
          const pts = myAnswer
            ? calculateSpeedPoints(
                myAnswer.elapsed_ms,
                currentQ.timer_sec,
                isCorrect,
                Math.max(0, myPlayer.streak - (isCorrect ? 1 : 0)),
                multiplier
              )
            : 0;

          setActiveQuestion({
            questionId: currentQ.id,
            index: result.room.current_question_index,
            total: result.questions.length,
            prompt: currentQ.prompt,
            choices: currentQ.choices,
            timerSec: currentQ.timer_sec,
            pointsMultiplier: multiplier,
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
            pointsMultiplier: multiplier,
            playerOutcomes: {
              [existing.playerId]: {
                choiceIndex: myAnswer?.choice_index ?? null,
                isCorrect,
                pointsAwarded: pts,
                totalScore: myPlayer.score,
                streak: myPlayer.streak,
              },
            },
          });
          setPhase("reveal");
        } else if (status === "leaderboard") {
          const entries = buildLeaderboardFromPlayers(result.players);
          setLeaderboardEntries(entries);
          setTeamStandings(roomTeamMode ? computeTeamStandings(entries) : []);
          setPhase("leaderboard");
        } else if (status === "podium" || status === "ended") {
          const allEntries = buildLeaderboardFromPlayers(result.players);
          const standings = roomTeamMode ? computeTeamStandings(allEntries) : [];
          setLeaderboardEntries(allEntries);
          setTeamStandings(standings);
          let highlights;
          let playerRecaps;
          try {
            const allAnswers = await getRoomAnswers(result.room.id);
            if (!active) return;
            const computed = computePodiumStats(
              result.questions,
              result.players,
              allAnswers
            );
            highlights = computed.highlights;
            playerRecaps = computed.playerRecaps;
          } catch {
            // Proceed without recap if query fails.
          }
          setPodiumPayload({
            topThree: allEntries.slice(0, 3),
            allEntries,
            highlights,
            playerRecaps,
            teamStandings: standings.length > 0 ? standings : undefined,
          });
          setPhase("podium");
        } else {
          setPhase("lobby");
        }

        setError(null);
      })
      .catch(() => {
        if (!active) return;
        setError("Could not load this game. Try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [pin, router]);

  // Broadcast + Presence + player INSERT/DELETE subscription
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
          setPausedRemainingMs(null);
          setSelectedChoice(null);
          setIsLocked(false);
          setSubmitError(null);
          setRevealPayload(null);
          setPhase("question");
        },
        timer_pause: (payload) => {
          if (payload.questionId !== activeQuestionIdRef.current) return;
          if (payload.paused) {
            setPausedRemainingMs(payload.remainingMs);
          } else {
            setPausedRemainingMs(null);
            if (payload.questionStartedAt) {
              setActiveQuestion((prev) =>
                prev
                  ? { ...prev, questionStartedAt: payload.questionStartedAt! }
                  : prev
              );
            }
          }
        },
        room_settings: (payload) => {
          if (payload.playerTeams) {
            setPlayers((prev) =>
              prev.map((p) => ({
                ...p,
                team:
                  p.id in payload.playerTeams!
                    ? payload.playerTeams![p.id] ?? null
                    : p.team,
              }))
            );
            if (session.playerId in payload.playerTeams) {
              const nextTeam = payload.playerTeams[session.playerId] ?? null;
              setSession((prev) => (prev ? { ...prev, team: nextTeam } : prev));
            }
          }
        },
        answer_lock: (payload) => {
          if (payload.questionId === activeQuestionIdRef.current) {
            setPausedRemainingMs(null);
            setIsLocked(true);
          }
        },
        reveal_results: (payload) => {
          setPausedRemainingMs(null);
          setRevealPayload(payload);
          setIsLocked(true);
          setPhase("reveal");
        },
        leaderboard: (payload) => {
          setLeaderboardEntries(payload.entries);
          setTeamStandings(payload.teamStandings ?? []);
          setPhase("leaderboard");
        },
        podium: (payload) => {
          setPodiumPayload(payload);
          setLeaderboardEntries(payload.allEntries);
          setTeamStandings(payload.teamStandings ?? []);
          setPhase("podium");
        },
        player_removed: (payload) => {
          if (!payload?.playerId) return;
          if (payload.playerId === session.playerId) {
            if (leavingRef.current) return;
            clearPlayerSession(pin);
            void roomChannel.unsubscribe();
            if (payload.reason === "kicked") {
              setKicked(true);
            } else {
              router.push("/");
            }
            return;
          }
          setPlayers((prev) =>
            prev.filter((player) => player.id !== payload.playerId)
          );
          setLeaderboardEntries((prev) => {
            const filtered = prev.filter(
              (entry) => entry.playerId !== payload.playerId
            );
            if (filtered.length === prev.length) return prev;
            return filtered.map((entry, index) => ({
              ...entry,
              rank: index + 1,
            }));
          });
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
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "players",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          const removedId = (payload.old as { id?: string } | null)?.id;
          if (!removedId) return;
          if (removedId === session.playerId) {
            if (leavingRef.current) return;
            clearPlayerSession(pin);
            setKicked(true);
            return;
          }
          setPlayers((prev) =>
            prev.filter((player) => player.id !== removedId)
          );
          setLeaderboardEntries((prev) => {
            const filtered = prev.filter(
              (entry) => entry.playerId !== removedId
            );
            if (filtered.length === prev.length) return prev;
            return filtered.map((entry, index) => ({
              ...entry,
              rank: index + 1,
            }));
          });
        }
      )
      .subscribe();

    return () => {
      channelRef.current = null;
      void roomChannel.unsubscribe();
      void supabase.removeChannel(playersChannel);
    };
  }, [bundle, pin, router, session]);

  async function handleSelectChoice(choiceIndex: number) {
    if (!bundle || !session || !activeQuestion) return;
    if (
      isLocked ||
      submittingChoice ||
      pausedRemainingMs !== null ||
      countdown.isExpired
    ) {
      return;
    }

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
    } catch {
      setIsLocked(false);
      setSelectedChoice(null);
      setSubmitError("Could not send your answer. Tap again.");
    } finally {
      setSubmittingChoice(false);
    }
  }

  function handleSendReaction(kind: ReactionKind) {
    if (!session) return;
    void channelRef.current?.broadcast("reaction", {
      id: crypto.randomUUID(),
      playerId: session.playerId,
      nickname: session.nickname,
      kind,
    });
  }

  async function handleLeave() {
    if (leaving) return;
    leavingRef.current = true;
    setLeaving(true);

    if (session) {
      try {
        await removePlayer(session.playerId);
      } catch {
        // Still clear local session and leave even if delete fails offline.
      }
      try {
        await channelRef.current?.broadcast("player_removed", {
          playerId: session.playerId,
          reason: "left",
        });
      } catch {
        // Ignore broadcast error during exit.
      }
    }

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

  const myRecap = useMemo(() => {
    if (!podiumPayload?.playerRecaps || !session) return null;
    return podiumPayload.playerRecaps[session.playerId] ?? null;
  }, [podiumPayload, session]);

  const myTeamMeta = getTeamOption(session?.team ?? null);
  const isTimerPaused = pausedRemainingMs !== null;
  const inputDisabled =
    isLocked || submittingChoice || isTimerPaused || countdown.isExpired;

  return (
    <div className="pt-safe pb-safe flex min-h-[100dvh] flex-col bg-transparent text-ink">
      <StageHeader
        maxWidthClass="max-w-lg"
        rightSlot={
          <span className="text-base font-bold text-ink tabular-nums">
            PIN {formatPin(pin)}
          </span>
        }
      />

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-5 pt-2 pb-10">
        {kicked ? (
          <section className="my-auto bg-surface p-6 text-center sm:p-8">
            <h1 className="font-expanded text-2xl text-ink">
              You were removed
            </h1>
            <p className="mt-2 text-base text-ink/80">
              The host removed you from this game.
            </p>
            <Link
              href="/"
              className="mt-6 inline-flex min-h-12 items-center justify-center rounded-[6px] bg-ink px-6 text-base font-bold text-surface transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
            >
              Back to home
            </Link>
          </section>
        ) : loading ? (
          <div className="flex flex-1 items-center justify-center">
            <p className="font-expanded text-xl text-ink">Joining game...</p>
          </div>
        ) : error || !bundle || !session ? (
          <section className="my-auto bg-surface p-6 text-center sm:p-8">
            <h1 className="font-expanded text-2xl text-ink">
              Could not join game
            </h1>
            <p className="mt-2 text-base text-ink/80">
              {error ?? "Check the PIN and try again."}
            </p>
            <Link
              href={`/join?pin=${pin}`}
              className="mt-6 inline-flex min-h-12 items-center justify-center rounded-[6px] bg-ink px-6 text-base font-bold text-surface transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
            >
              Try again
            </Link>
          </section>
        ) : (
          <>
            {/* LOBBY */}
            {phase === "lobby" ? (
              <>
                <section className="bg-surface p-6 sm:p-8">
                  <p className={`text-base font-bold ${isConnected ? "text-red" : "text-ink/70"}`}>
                    {isConnected ? "You're in" : "Connecting..."}
                  </p>
                  <div className="mt-3 flex items-center gap-3">
                    <PlayerAvatar nickname={session.nickname} avatar={session.avatar} size="lg" />
                    <div className="min-w-0">
                      <h1 className="font-expanded text-3xl leading-tight text-ink break-words">
                        {session.nickname}
                      </h1>
                      {myTeamMeta ? (
                        <span
                          className={`mt-1 inline-flex items-center rounded-[6px] px-2.5 py-0.5 text-sm font-bold ${myTeamMeta.badgeBg} ${myTeamMeta.badgeText}`}
                        >
                          Team {myTeamMeta.label}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <p className="mt-4 text-base font-medium text-ink">
                    {bundle.quiz.title} ·{" "}
                    <span className="tabular-nums">
                      {bundle.questions.length}{" "}
                      {bundle.questions.length === 1 ? "question" : "questions"}
                    </span>
                  </p>
                  <p className="mt-2 text-base text-ink/75">
                    Waiting for the host to start.
                  </p>
                </section>

                <ReactionBar onSend={handleSendReaction} disabled={!isConnected} />

                <section className="bg-surface p-6">
                  <div className="flex items-baseline justify-between border-b-2 border-ink/15 pb-3">
                    <h2 className="font-expanded text-xl text-ink">Players</h2>
                    <span className="text-base text-ink/75 tabular-nums">
                      {players.length}
                    </span>
                  </div>

                  <ul className="divide-y-2 divide-ink/10">
                    {players.map((player) => {
                      const isSelf = player.id === session.playerId;
                      const pTeam = getTeamOption(player.team);
                      return (
                        <li
                          key={player.id}
                          className="flex items-center justify-between gap-3 py-3"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <PlayerAvatar nickname={player.nickname} avatar={player.avatar} size="sm" />
                            <span className="truncate text-base font-bold text-ink">
                              {player.nickname}
                            </span>
                            {pTeam ? (
                              <span
                                className={`inline-flex shrink-0 items-center rounded-[6px] px-2 py-0.5 text-xs font-bold ${pTeam.badgeBg} ${pTeam.badgeText}`}
                              >
                                {pTeam.label}
                              </span>
                            ) : null}
                          </div>
                          {isSelf ? (
                            <span className="shrink-0 text-base font-semibold text-blue">
                              You
                            </span>
                          ) : player.is_bot ? (
                            <span className="shrink-0 text-base text-ink/65">Bot</span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </section>

                <button
                  type="button"
                  disabled={leaving}
                  onClick={() => void handleLeave()}
                  className="mt-auto min-h-12 w-full cursor-pointer rounded-[6px] border-2 border-ink bg-surface px-4 text-base font-bold text-ink transition-colors hover:bg-ink hover:text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {leaving ? "Leaving..." : "Leave game"}
                </button>
              </>
            ) : null}

            {/* ACTIVE QUESTION */}
            {phase === "question" && activeQuestion ? (
              <div className="flex flex-1 flex-col gap-5">
                <div className="flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <span className="font-expanded block text-lg text-ink tabular-nums">
                      Question {activeQuestion.index + 1} of {activeQuestion.total}
                    </span>
                    {activeQuestion.pointsMultiplier === 2 ? (
                      <span className="inline-flex items-center rounded-[6px] bg-ink px-2 py-0.5 text-sm font-bold text-bg">
                        2× Double points
                      </span>
                    ) : null}
                  </div>

                  <CountdownRing
                    progress={countdown.progress}
                    size={62}
                    strokeWidth={6}
                    label={String(Math.max(0, Math.ceil(countdown.remainingSec)))}
                  />
                </div>

                <section className="bg-surface p-5 sm:p-6">
                  <h1 className="font-expanded text-2xl leading-snug text-ink">
                    {activeQuestion.prompt}
                  </h1>
                </section>

                {isTimerPaused ? (
                  <div
                    role="status"
                    className="border-l-4 border-blue bg-surface px-4 py-3 text-base font-bold text-blue"
                  >
                    Timer paused by host.
                  </div>
                ) : null}

                {submitError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 border-l-4 border-ink bg-surface px-4 py-3 text-base font-medium text-ink"
                  >
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2.25} />
                    <span>{submitError}</span>
                  </div>
                ) : null}

                <div className="grid gap-3">
                  {activeQuestion.choices.map((choice, index) => {
                    const isSelected = selectedChoice === index;
                    const isTF = activeQuestion.choices.length === 2;
                    return (
                      <button
                        key={index}
                        type="button"
                        onClick={() => void handleSelectChoice(index)}
                        disabled={inputDisabled}
                        aria-pressed={isSelected}
                        className={`flex w-full items-center gap-3.5 rounded-[6px] px-4 py-3 text-left text-base font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue ${
                          isTF ? "min-h-[68px]" : "min-h-[60px]"
                        } ${
                          isSelected
                            ? "cursor-default border-2 border-blue bg-blue text-surface"
                            : inputDisabled
                              ? "cursor-not-allowed border-2 border-ink/10 bg-surface/75 text-ink/55"
                              : "cursor-pointer border-2 border-ink bg-surface text-ink hover:bg-ink hover:text-surface active:bg-blue active:text-surface"
                        }`}
                      >
                        <span
                          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] text-base font-bold ${
                            isSelected
                              ? "bg-surface text-blue"
                              : "bg-bg text-ink"
                          }`}
                        >
                          {CHOICE_LABELS[index] ?? String(index + 1)}
                        </span>
                        <span className="leading-snug">{choice}</span>
                      </button>
                    );
                  })}
                </div>

                <p className="mt-auto text-center text-base font-medium text-ink">
                  {isTimerPaused
                    ? "Waiting for the host to resume."
                    : isLocked && selectedChoice !== null
                      ? "Answer locked. Waiting for everyone else."
                      : countdown.isExpired
                        ? "Time's up. Waiting for the answer."
                        : "Tap an answer."}
                </p>
              </div>
            ) : null}

            {/* REVEAL */}
            {phase === "reveal" && activeQuestion && revealPayload ? (
              <div className="flex flex-1 flex-col gap-5">
                <section
                  role="status"
                  className="flex flex-col items-center gap-2 border-2 border-ink bg-surface p-6 text-center"
                >
                  {myOutcome?.isCorrect ? (
                    <Check className="h-9 w-9 text-ink" strokeWidth={2.5} />
                  ) : myOutcome?.choiceIndex === null ||
                    myOutcome?.choiceIndex === undefined ? (
                    <Clock className="h-9 w-9 text-red" strokeWidth={2.5} />
                  ) : (
                    <X className="h-9 w-9 text-blue" strokeWidth={2.5} />
                  )}

                  <h1 className="font-expanded text-3xl text-ink">
                    {myOutcome?.isCorrect
                      ? "Correct"
                      : myOutcome?.choiceIndex === null ||
                          myOutcome?.choiceIndex === undefined
                        ? "Time's up"
                        : "Incorrect"}
                  </h1>

                  <p className="text-lg font-bold text-ink tabular-nums">
                    +{(myOutcome?.pointsAwarded ?? 0).toLocaleString()} pts
                    {revealPayload.pointsMultiplier === 2 ? " (2×)" : ""}
                    {myOutcome && myOutcome.streak >= 2
                      ? ` · ${myOutcome.streak} in a row`
                      : ""}
                  </p>
                </section>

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

                <p className="mt-auto text-center text-base font-medium text-ink">
                  Waiting for the host to show scores.
                </p>
              </div>
            ) : null}

            {/* LEADERBOARD */}
            {phase === "leaderboard" ? (
              <div className="flex flex-1 flex-col gap-5">
                {myLeaderboardEntry ? (
                  <section className="flex items-center justify-between gap-4 bg-ink p-6 text-surface">
                    <div>
                      <p className="text-base text-surface/80">Your place</p>
                      <p className="font-expanded mt-1 text-4xl text-bg tabular-nums">
                        #{myLeaderboardEntry.rank}
                      </p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="font-expanded text-2xl text-surface">
                        {myLeaderboardEntry.score.toLocaleString()} pts
                      </p>
                      {myLeaderboardEntry.delta > 0 ? (
                        <p className="text-base font-bold text-bg">
                          +{myLeaderboardEntry.delta.toLocaleString()} this round
                        </p>
                      ) : null}
                    </div>
                  </section>
                ) : null}

                <LeaderboardView
                  entries={leaderboardEntries}
                  teamStandings={teamStandings}
                  highlightPlayerId={session.playerId}
                  title="Scores"
                />

                <p className="mt-auto text-center text-base font-medium text-ink">
                  Waiting for the next question.
                </p>
              </div>
            ) : null}

            {/* FINAL RESULTS */}
            {phase === "podium" && podiumPayload ? (
              <div className="flex flex-1 flex-col gap-6">
                <div>
                  <h1 className="font-expanded text-3xl text-ink">
                    Final results
                  </h1>
                  <p className="mt-1 text-base font-medium text-ink">
                    {bundle.quiz.title}
                  </p>
                </div>

                {myRecap ? (
                  <section
                    aria-label="Your recap"
                    className="grid grid-cols-3 gap-3 bg-surface p-5 text-center"
                  >
                    <div>
                      <p className="text-sm font-medium text-ink/70">Accuracy</p>
                      <p className="font-expanded mt-1 text-2xl text-ink tabular-nums">
                        {myRecap.correctCount}/{myRecap.totalQuestions}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-ink/70">Avg time</p>
                      <p className="font-expanded mt-1 text-2xl text-ink tabular-nums">
                        {myRecap.avgElapsedMs !== null
                          ? `${(myRecap.avgElapsedMs / 1000).toFixed(1)}s`
                          : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-ink/70">Best streak</p>
                      <p className="font-expanded mt-1 text-2xl text-ink tabular-nums">
                        {myRecap.bestStreak}
                      </p>
                    </div>
                  </section>
                ) : null}

                <PodiumView
                  topThree={podiumPayload.topThree}
                  allEntries={podiumPayload.allEntries}
                  highlightPlayerId={session.playerId}
                  highlights={podiumPayload.highlights}
                  teamStandings={teamStandings}
                  compact
                />

                <ReactionBar onSend={handleSendReaction} disabled={!isConnected} />

                <div className="mt-auto flex flex-col gap-3">
                  <Link
                    href="/join"
                    className="inline-flex min-h-14 w-full items-center justify-center rounded-[6px] bg-ink px-6 text-lg font-bold text-surface transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
                  >
                    Join another game
                  </Link>
                  <Link
                    href="/"
                    className="inline-flex min-h-12 w-full items-center justify-center rounded-[6px] border-2 border-ink bg-surface px-5 text-base font-bold text-ink transition-colors hover:bg-ink hover:text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
                  >
                    Back to home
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
