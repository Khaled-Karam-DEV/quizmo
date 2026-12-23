"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  Clock,
  Copy,
  Eye,
  Home,
  Link2,
  Loader2,
  Play,
  Radio,
  RotateCcw,
  Trophy,
  Users,
} from "lucide-react";
import { StageHeader } from "@/components/stage-header";
import { LeaderboardView } from "@/components/stage/leaderboard-view";
import { PodiumView } from "@/components/stage/podium-view";
import { ResponseBars } from "@/components/stage/response-bars";
import {
  createRoom,
  getQuestionAnswers,
  getRoomBundleByPin,
  insertDemoBots,
  submitPlayerAnswer,
  updatePlayerScoreAndStreak,
  updateRoomState,
  type RoomBundle,
} from "@/lib/quizmo/api";
import {
  computeBotDelayMs,
  DEMO_BOT_PROFILES,
  getBotProfileByNickname,
  pickBotChoice,
} from "@/lib/quizmo/bots";
import { formatPin } from "@/lib/quizmo/session";
import {
  calculateSpeedPoints,
  createRoomChannel,
  type RoomChannelHandle,
} from "@/lib/realtime/room-channel";
import type {
  LeaderboardEntry,
  PlayerRevealOutcome,
  PresencePlayer,
  RevealResultsPayload,
} from "@/lib/realtime/types";
import { useCountdown } from "@/lib/realtime/use-countdown";
import { getSupabaseClient } from "@/lib/supabase/client";
import type { Player, RoomStatus } from "@/lib/supabase/types";

type HostPhase = "lobby" | "question" | "reveal" | "leaderboard" | "podium";

const CHOICE_LABELS = ["A", "B", "C", "D"] as const;

interface HostStageProps {
  pin: string;
  isDemoMode: boolean;
}

const emptySubscribe = () => () => {};

function useClientOrigin(): string {
  return useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => ""
  );
}

function mapRoomStatusToPhase(status: RoomStatus): HostPhase {
  if (status === "ended") return "podium";
  return status;
}

function formatTimecode(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function buildSortedLeaderboard(
  players: Player[],
  deltaById: Record<string, number> = {}
): LeaderboardEntry[] {
  const sorted = [...players].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.joined_at.localeCompare(b.joined_at);
  });

  return sorted.map((player, index) => ({
    playerId: player.id,
    nickname: player.nickname,
    score: player.score,
    delta: deltaById[player.id] ?? 0,
    streak: player.streak,
    rank: index + 1,
    isBot: player.is_bot,
  }));
}

export function HostStage({ pin, isDemoMode }: HostStageProps) {
  const router = useRouter();
  const isValidPin = pin.length === 6;
  const origin = useClientOrigin();

  const [bundle, setBundle] = useState<RoomBundle | null>(null);
  const [phase, setPhase] = useState<HostPhase>("lobby");
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [questionStartedAt, setQuestionStartedAt] = useState<string | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [presencePlayers, setPresencePlayers] = useState<PresencePlayer[]>([]);
  const [answeredIds, setAnsweredIds] = useState<Set<string>>(() => new Set());
  const [revealPayload, setRevealPayload] = useState<RevealResultsPayload | null>(null);
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>([]);
  const [channelStatus, setChannelStatus] = useState<string>("CONNECTING");
  const [loading, setLoading] = useState(isValidPin);
  const [error, setError] = useState<string | null>(
    isValidPin ? null : "Invalid room PIN. Expected 6 digits."
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<"pin" | "link" | null>(null);

  const channelRef = useRef<RoomChannelHandle | null>(null);
  const playersRef = useRef<Player[]>([]);
  const bundleRef = useRef<RoomBundle | null>(null);
  const phaseRef = useRef<HostPhase>("lobby");
  const questionIndexRef = useRef(0);
  const revealingRef = useRef<string | null>(null);
  const botsSpawnedRef = useRef(false);
  const botTimeoutsRef = useRef<number[]>([]);
  const lockAndRevealRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    playersRef.current = players;
  }, [players]);

  useEffect(() => {
    bundleRef.current = bundle;
  }, [bundle]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    questionIndexRef.current = currentQuestionIndex;
  }, [currentQuestionIndex]);

  const clearBotTimers = useCallback(() => {
    for (const timerId of botTimeoutsRef.current) {
      window.clearTimeout(timerId);
    }
    botTimeoutsRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearBotTimers();
    };
  }, [clearBotTimers]);

  const activeQuestion = bundle?.questions[currentQuestionIndex] ?? null;
  const totalQuestions = bundle?.questions.length ?? 0;

  const countdown = useCountdown(
    questionStartedAt,
    activeQuestion?.timer_sec ?? 20,
    phase === "question" && Boolean(activeQuestion)
  );

  // Initial load + automatic demo bot spawn when entering demo lobby
  useEffect(() => {
    if (!isValidPin) return;
    let active = true;

    getRoomBundleByPin(pin)
      .then(async (result) => {
        if (!active) return;
        if (!result) {
          setError("Room not found. Check the 6-digit PIN or launch a new room.");
          return;
        }

        const initialPhase = mapRoomStatusToPhase(result.room.status);
        let initialPlayers = result.players;

        const shouldAutoSpawnBots =
          (result.room.is_demo || isDemoMode) &&
          initialPhase === "lobby" &&
          initialPlayers.every((player) => !player.is_bot) &&
          !botsSpawnedRef.current;

        if (shouldAutoSpawnBots) {
          botsSpawnedRef.current = true;
          try {
            const spawned = await insertDemoBots(
              result.room.id,
              DEMO_BOT_PROFILES.map((profile) => profile.nickname)
            );
            if (!active) return;
            const seen = new Set(initialPlayers.map((player) => player.id));
            initialPlayers = [
              ...initialPlayers,
              ...spawned.filter((bot) => !seen.has(bot.id)),
            ];
          } catch {
            botsSpawnedRef.current = false;
          }
        }

        setBundle(result);
        setPlayers(initialPlayers);
        playersRef.current = initialPlayers;
        setPhase(initialPhase);
        phaseRef.current = initialPhase;
        setCurrentQuestionIndex(result.room.current_question_index);
        questionIndexRef.current = result.room.current_question_index;
        setQuestionStartedAt(result.room.question_started_at);

        if (initialPhase === "leaderboard" || initialPhase === "podium") {
          setLeaderboardEntries(buildSortedLeaderboard(initialPlayers));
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
  }, [isDemoMode, isValidPin, pin]);

  // Realtime Broadcast + Presence + player INSERT subscription
  useEffect(() => {
    if (!bundle) return;
    const supabase = getSupabaseClient();
    const roomId = bundle.room.id;
    const roomPin = bundle.room.pin;

    const roomChannel = createRoomChannel(supabase, roomPin, {
      presenceKey: `host:${roomId}`,
      handlers: {
        answer_submitted: (payload) => {
          const currentQ =
            bundleRef.current?.questions[questionIndexRef.current];
          if (
            phaseRef.current === "question" &&
            currentQ &&
            payload.questionId === currentQ.id
          ) {
            setAnsweredIds((prev) => {
              if (prev.has(payload.playerId)) return prev;
              const next = new Set(prev);
              next.add(payload.playerId);
              return next;
            });
          }
        },
      },
      onPresenceSync: (online) => {
        setPresencePlayers(online);
      },
      onStatusChange: (status) => {
        setChannelStatus(status);
      },
    });

    channelRef.current = roomChannel;

    const playersChannel = supabase
      .channel(`room-players:${roomId}`)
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
  }, [bundle]);

  const scheduleBotAnswers = useCallback(
    (roomId: string, question: RoomBundle["questions"][number], startedAt: string) => {
      clearBotTimers();
      const bots = playersRef.current.filter((player) => player.is_bot);
      if (bots.length === 0) return;

      const timeouts: number[] = [];
      for (const bot of bots) {
        const profile = getBotProfileByNickname(bot.nickname);
        const delayMs = computeBotDelayMs(question.timer_sec, profile.speedFactor);
        const choiceIndex = pickBotChoice(question.correct_index, profile.accuracy);

        const timeoutId = window.setTimeout(() => {
          if (phaseRef.current !== "question") return;
          const elapsedMs = Math.max(0, Date.now() - Date.parse(startedAt));

          void submitPlayerAnswer({
            roomId,
            questionId: question.id,
            playerId: bot.id,
            choiceIndex,
            elapsedMs,
          })
            .then(() => {
              if (phaseRef.current !== "question") return;
              setAnsweredIds((prev) => {
                if (prev.has(bot.id)) return prev;
                const next = new Set(prev);
                next.add(bot.id);
                return next;
              });
              void channelRef.current?.broadcast("answer_submitted", {
                questionId: question.id,
                playerId: bot.id,
              });
            })
            .catch(() => {
              // Ignore individual bot submission failure during rapid transitions.
            });
        }, delayMs);

        timeouts.push(timeoutId);
      }

      botTimeoutsRef.current = timeouts;
    },
    [clearBotTimers]
  );

  const lockAndRevealQuestion = useCallback(async () => {
    const currentBundle = bundleRef.current;
    const question = currentBundle?.questions[questionIndexRef.current];
    if (!currentBundle || !question) return;
    if (revealingRef.current === question.id) return;

    revealingRef.current = question.id;
    clearBotTimers();
    setBusyAction("reveal");
    setActionError(null);

    try {
      const lockedAt = new Date().toISOString();
      await channelRef.current?.broadcast("answer_lock", {
        questionId: question.id,
        lockedAt,
      });

      await updateRoomState(currentBundle.room.id, { status: "reveal" });

      const answers = await getQuestionAnswers(currentBundle.room.id, question.id);
      const answerByPlayer = new Map(answers.map((answer) => [answer.player_id, answer]));

      const counts: [number, number, number, number] = [0, 0, 0, 0];
      for (const answer of answers) {
        if (answer.choice_index >= 0 && answer.choice_index <= 3) {
          counts[answer.choice_index] += 1;
        }
      }

      const playerOutcomes: Record<string, PlayerRevealOutcome> = {};
      const deltaById: Record<string, number> = {};
      const currentPlayers = playersRef.current;

      const updatedPlayers: Player[] = currentPlayers.map((player) => {
        const answer = answerByPlayer.get(player.id);
        if (!answer) {
          const nextStreak = 0;
          playerOutcomes[player.id] = {
            choiceIndex: null,
            isCorrect: false,
            pointsAwarded: 0,
            totalScore: player.score,
            streak: nextStreak,
          };
          deltaById[player.id] = 0;
          return { ...player, streak: nextStreak };
        }

        const isCorrect = answer.choice_index === question.correct_index;
        const pointsAwarded = calculateSpeedPoints(
          answer.elapsed_ms,
          question.timer_sec,
          isCorrect,
          player.streak
        );
        const nextScore = player.score + pointsAwarded;
        const nextStreak = isCorrect ? player.streak + 1 : 0;

        playerOutcomes[player.id] = {
          choiceIndex: answer.choice_index,
          isCorrect,
          pointsAwarded,
          totalScore: nextScore,
          streak: nextStreak,
        };
        deltaById[player.id] = pointsAwarded;

        return {
          ...player,
          score: nextScore,
          streak: nextStreak,
        };
      });

      await Promise.all(
        updatedPlayers.map((updated) => {
          const prev = currentPlayers.find((item) => item.id === updated.id);
          if (prev && prev.score === updated.score && prev.streak === updated.streak) {
            return Promise.resolve();
          }
          return updatePlayerScoreAndStreak(updated.id, updated.score, updated.streak);
        })
      );

      const payload: RevealResultsPayload = {
        questionId: question.id,
        correctIndex: question.correct_index,
        counts,
        totalAnswers: answers.length,
        playerOutcomes,
      };

      const nextLeaderboard = buildSortedLeaderboard(updatedPlayers, deltaById);

      setPlayers(updatedPlayers);
      playersRef.current = updatedPlayers;
      setRevealPayload(payload);
      setLeaderboardEntries(nextLeaderboard);
      setPhase("reveal");
      phaseRef.current = "reveal";

      await channelRef.current?.broadcast("reveal_results", payload);
    } catch (err) {
      revealingRef.current = null;
      setActionError(
        err instanceof Error ? err.message : "Could not reveal question results."
      );
    } finally {
      setBusyAction(null);
    }
  }, [clearBotTimers]);

  useEffect(() => {
    lockAndRevealRef.current = lockAndRevealQuestion;
  }, [lockAndRevealQuestion]);

  // Auto-lock when server-anchored countdown expires
  useEffect(() => {
    if (phase !== "question" || !activeQuestion || !countdown.isExpired) return;
    if (revealingRef.current === activeQuestion.id) return;

    const timerId = window.setTimeout(() => {
      void lockAndRevealRef.current();
    }, 0);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [activeQuestion, countdown.isExpired, phase]);

  // Auto-lock shortly after every joined player has submitted an answer
  useEffect(() => {
    if (phase !== "question" || !activeQuestion) return;
    if (players.length === 0 || answeredIds.size < players.length) return;
    if (revealingRef.current === activeQuestion.id) return;

    const timerId = window.setTimeout(() => {
      void lockAndRevealRef.current();
    }, 900);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [activeQuestion, answeredIds.size, phase, players.length]);

  const startQuestion = useCallback(
    async (index: number) => {
      const currentBundle = bundleRef.current;
      const question = currentBundle?.questions[index];
      if (!currentBundle || !question) return;

      clearBotTimers();
      revealingRef.current = null;
      setBusyAction("start");
      setActionError(null);

      try {
        const startedAt = new Date().toISOString();
        await updateRoomState(currentBundle.room.id, {
          status: "question",
          current_question_index: index,
          question_started_at: startedAt,
        });

        setAnsweredIds(new Set());
        setRevealPayload(null);
        setCurrentQuestionIndex(index);
        questionIndexRef.current = index;
        setQuestionStartedAt(startedAt);
        setPhase("question");
        phaseRef.current = "question";

        await channelRef.current?.broadcast("question_start", {
          questionId: question.id,
          index,
          total: currentBundle.questions.length,
          prompt: question.prompt,
          choices: question.choices,
          timerSec: question.timer_sec,
          questionStartedAt: startedAt,
        });

        scheduleBotAnswers(currentBundle.room.id, question, startedAt);
      } catch (err) {
        setActionError(
          err instanceof Error ? err.message : "Could not start the question."
        );
      } finally {
        setBusyAction(null);
      }
    },
    [clearBotTimers, scheduleBotAnswers]
  );

  const showLeaderboard = useCallback(async () => {
    const currentBundle = bundleRef.current;
    if (!currentBundle) return;

    setBusyAction("leaderboard");
    setActionError(null);

    try {
      await updateRoomState(currentBundle.room.id, { status: "leaderboard" });
      const entries =
        leaderboardEntries.length > 0
          ? leaderboardEntries
          : buildSortedLeaderboard(playersRef.current);

      setLeaderboardEntries(entries);
      setPhase("leaderboard");
      phaseRef.current = "leaderboard";

      await channelRef.current?.broadcast("leaderboard", {
        entries,
        questionIndex: questionIndexRef.current,
        totalQuestions: currentBundle.questions.length,
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not open leaderboard."
      );
    } finally {
      setBusyAction(null);
    }
  }, [leaderboardEntries]);

  const showPodium = useCallback(async () => {
    const currentBundle = bundleRef.current;
    if (!currentBundle) return;

    setBusyAction("podium");
    setActionError(null);

    try {
      await updateRoomState(currentBundle.room.id, { status: "podium" });
      const entries =
        leaderboardEntries.length > 0
          ? leaderboardEntries
          : buildSortedLeaderboard(playersRef.current);

      setLeaderboardEntries(entries);
      setPhase("podium");
      phaseRef.current = "podium";

      await channelRef.current?.broadcast("podium", {
        topThree: entries.slice(0, 3),
        allEntries: entries,
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not open final podium."
      );
    } finally {
      setBusyAction(null);
    }
  }, [leaderboardEntries]);

  async function handleAddBots() {
    if (!bundle || busyAction) return;
    setBusyAction("bots");
    setActionError(null);

    try {
      const spawned = await insertDemoBots(
        bundle.room.id,
        DEMO_BOT_PROFILES.map((profile) => profile.nickname)
      );
      setPlayers((prev) => {
        const seen = new Set(prev.map((player) => player.id));
        const next = [...prev, ...spawned.filter((bot) => !seen.has(bot.id))];
        playersRef.current = next;
        return next;
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not add demo bots."
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handlePlayAgain() {
    if (!bundle || busyAction) return;
    setBusyAction("replay");
    setActionError(null);

    try {
      const demoFlag = Boolean(bundle.room.is_demo || isDemoMode);
      const nextRoom = await createRoom(bundle.quiz.id, { isDemo: demoFlag });
      router.push(`/host/${nextRoom.pin}${demoFlag ? "?demo=1" : ""}`);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not launch a new room."
      );
      setBusyAction(null);
    }
  }

  async function handleCopy(kind: "pin" | "link") {
    if (!bundle) return;
    const value =
      kind === "pin" ? bundle.room.pin : joinUrl || `/join?pin=${bundle.room.pin}`;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(kind);
      window.setTimeout(() => {
        setCopiedField((current) => (current === kind ? null : current));
      }, 1800);
    } catch {
      // Ignore clipboard permission errors silently.
    }
  }

  const onlineIds = useMemo(
    () => new Set(presencePlayers.map((player) => player.playerId)),
    [presencePlayers]
  );

  const botCount = useMemo(
    () => players.filter((player) => player.is_bot).length,
    [players]
  );

  const onlineCount = useMemo(
    () =>
      players.filter((player) => player.is_bot || onlineIds.has(player.id)).length,
    [onlineIds, players]
  );

  const joinUrl = bundle && origin ? `${origin}/join?pin=${bundle.room.pin}` : "";
  const shortJoinPath = bundle ? `/join?pin=${bundle.room.pin}` : "";
  const isSubscribed = channelStatus === "SUBSCRIBED";
  const showDemoBadge = Boolean(bundle?.room.is_demo || isDemoMode);
  const isLastQuestion = currentQuestionIndex >= totalQuestions - 1;

  return (
    <div className="pt-safe pb-safe flex min-h-[100dvh] flex-col bg-canvas">
      <StageHeader
        maxWidthClass="max-w-6xl"
        rightSlot={
          <>
            {bundle ? (
              <span className="hidden rounded-full border border-hairline bg-surface px-3 py-1 font-mono text-xs font-medium text-ink-primary tabular-nums sm:inline-flex">
                PIN {formatPin(bundle.room.pin)}
              </span>
            ) : null}
            {showDemoBadge ? (
              <span className="rounded-full bg-lime-soft px-2.5 py-1 font-mono text-xs font-medium text-lime">
                Demo mode
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface px-3 py-1.5 font-mono text-xs text-ink-secondary tabular-nums">
              <Radio
                className={`h-3.5 w-3.5 ${isSubscribed ? "text-lime" : "text-ink-muted"}`}
                strokeWidth={1.75}
              />
              <span>{isSubscribed ? "Live" : "Syncing"}</span>
            </span>
          </>
        }
      />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-5 py-6 sm:px-8 sm:py-8">
        {loading ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 py-20 text-ink-secondary">
            <Loader2 className="h-6 w-6 animate-spin text-lime" strokeWidth={2} />
            <span className="text-sm">Opening host stage…</span>
          </div>
        ) : error || !bundle ? (
          <div className="mx-auto my-12 w-full max-w-md rounded-[var(--radius-lg)] border border-hairline bg-surface p-6 text-center">
            <h1 className="font-display text-xl font-semibold text-ink-primary">
              Stage unavailable
            </h1>
            <p className="mt-2 text-sm text-ink-secondary">
              {error ?? "This room could not be found."}
            </p>
            <Link
              href="/"
              className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] border border-border-strong bg-elevated px-4 text-sm font-medium text-ink-primary transition-colors hover:border-lime hover:text-lime"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
              <span>Back to home</span>
            </Link>
          </div>
        ) : (
          <>
            {actionError ? (
              <div
                role="alert"
                className="rounded-[var(--radius-md)] border border-error bg-error-soft px-4 py-3 text-sm text-error"
              >
                {actionError}
              </div>
            ) : null}

            {/* PHASE 1: LOBBY */}
            {phase === "lobby" ? (
              <>
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="space-y-1">
                    <p className="font-mono text-xs text-ink-muted tabular-nums">
                      <span className="font-archivo-black text-base">
                        {totalQuestions}{" "}
                        {totalQuestions === 1 ? "question" : "questions"}
                      </span>{" "}
                      · Host lobby
                    </p>
                    <h1 className="font-display text-[clamp(1.5rem,3vw,2.25rem)] font-semibold tracking-tight text-ink-primary">
                      {bundle.quiz.title}
                    </h1>
                  </div>

                  <Link
                    href="/"
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-sm)] border border-hairline bg-surface px-3 text-xs font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink-primary"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>Exit lobby</span>
                  </Link>
                </div>

                <section className="grid gap-6 rounded-[var(--radius-lg)] border border-hairline bg-surface p-6 sm:p-8 lg:grid-cols-[1.4fr_auto] lg:items-center">
                  <div className="space-y-5">
                    <div className="space-y-2">
                      <span className="text-xs font-medium text-ink-secondary">
                        Join with room PIN
                      </span>
                      <div className="font-mono text-[clamp(2.75rem,7vw,4.5rem)] leading-none font-semibold tracking-[0.14em] text-ink-primary tabular-nums">
                        {formatPin(bundle.room.pin)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleCopy("pin")}
                        className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] border border-border-strong bg-elevated px-4 text-sm font-medium text-ink-primary transition-colors hover:border-lime hover:text-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
                      >
                        {copiedField === "pin" ? (
                          <Check className="h-4 w-4 text-lime" strokeWidth={2.25} />
                        ) : (
                          <Copy
                            className="h-4 w-4 text-ink-secondary"
                            strokeWidth={1.75}
                          />
                        )}
                        <span>{copiedField === "pin" ? "PIN copied" : "Copy PIN"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopy("link")}
                        className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] border border-border-strong bg-elevated px-4 text-sm font-medium text-ink-primary transition-colors hover:border-lime hover:text-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
                      >
                        {copiedField === "link" ? (
                          <Check className="h-4 w-4 text-lime" strokeWidth={2.25} />
                        ) : (
                          <Link2
                            className="h-4 w-4 text-ink-secondary"
                            strokeWidth={1.75}
                          />
                        )}
                        <span>
                          {copiedField === "link" ? "Link copied" : "Copy join link"}
                        </span>
                      </button>
                    </div>

                    <p className="font-mono text-xs text-ink-muted break-all">
                      {joinUrl || shortJoinPath}
                    </p>
                  </div>

                  <div className="flex flex-col items-center gap-3 lg:items-end">
                    <div className="rounded-[var(--radius-md)] bg-white p-3">
                      {joinUrl ? (
                        <QRCodeSVG
                          value={joinUrl}
                          size={168}
                          level="M"
                          bgColor="#FFFFFF"
                          fgColor="#0E0F11"
                        />
                      ) : (
                        <div className="h-[168px] w-[168px] animate-pulse bg-neutral-200" />
                      )}
                    </div>
                    <span className="font-mono text-xs text-ink-muted tabular-nums">
                      {shortJoinPath}
                    </span>
                  </div>
                </section>

                <section className="flex-1 space-y-4 rounded-[var(--radius-lg)] border border-hairline bg-surface p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-4">
                    <div className="flex items-center gap-2.5">
                      <Users className="h-4 w-4 text-lime" strokeWidth={1.75} />
                      <h2 className="font-display text-lg font-semibold text-ink-primary">
                        Player roster
                      </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      {botCount === 0 ? (
                        <button
                          type="button"
                          onClick={handleAddBots}
                          disabled={busyAction !== null}
                          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[var(--radius-sm)] border border-border-strong bg-elevated px-3 text-xs font-medium text-ink-primary transition-colors hover:border-lime hover:text-lime disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {busyAction === "bots" ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Bot className="h-3.5 w-3.5" strokeWidth={1.75} />
                          )}
                          <span>Add 4 demo bots</span>
                        </button>
                      ) : null}

                      <div className="flex items-center gap-2.5 font-mono text-xs tabular-nums">
                        <span className="text-ink-primary">
                          {players.length} joined
                        </span>
                        <span className="text-ink-muted">·</span>
                        <span className="text-lime">{onlineCount} ready</span>
                      </div>
                    </div>
                  </div>

                  {players.length === 0 ? (
                    <div className="rounded-[var(--radius-md)] border border-dashed border-border-strong bg-inset px-5 py-10 text-center">
                      <p className="text-sm text-ink-secondary">
                        Waiting for players to scan the QR code or enter PIN{" "}
                        <span className="font-mono font-semibold text-ink-primary tabular-nums">
                          {formatPin(bundle.room.pin)}
                        </span>
                        . Or add 4 demo bots to run solo right away.
                      </p>
                    </div>
                  ) : (
                    <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {players.map((player) => {
                        const isReady = player.is_bot || onlineIds.has(player.id);
                        return (
                          <li
                            key={player.id}
                            className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-hairline bg-inset px-4 py-3"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                                  isReady ? "bg-lime" : "bg-ink-muted"
                                }`}
                                aria-hidden="true"
                              />
                              <span className="truncate text-sm font-medium text-ink-primary">
                                {player.nickname}
                              </span>
                            </div>
                            {player.is_bot ? (
                              <span className="shrink-0 rounded-full border border-border-strong px-2 py-0.5 font-mono text-[11px] text-ink-secondary">
                                Bot
                              </span>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                <section className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-hairline bg-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                  <p className="text-sm text-ink-secondary">
                    {showDemoBadge ? (
                      <span>
                        Demo bots are queued to answer live. Press{" "}
                        <span className="font-medium text-ink-primary">Start quiz</span>{" "}
                        to begin round 1.
                      </span>
                    ) : (
                      <span>
                        Share <span className="font-mono text-ink-primary">{shortJoinPath}</span>{" "}
                        with attendees, then start when ready.
                      </span>
                    )}
                  </p>

                  <button
                    type="button"
                    onClick={() => void startQuestion(0)}
                    disabled={busyAction !== null || totalQuestions === 0}
                    className="inline-flex min-h-12 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] bg-lime px-6 font-medium text-lime-ink transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {busyAction === "start" ? (
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                    ) : (
                      <Play className="h-4 w-4" strokeWidth={2} />
                    )}
                    <span>Start quiz</span>
                  </button>
                </section>
              </>
            ) : null}

            {/* PHASE 2: ACTIVE QUESTION (PROJECTOR VIEW) */}
            {phase === "question" && activeQuestion ? (
              <div className="flex flex-1 flex-col gap-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                    <span className="rounded-full border border-hairline bg-surface px-3 py-1 font-medium text-ink-primary">
                      Q{currentQuestionIndex + 1} / {totalQuestions}
                    </span>
                    <span className="text-ink-secondary">
                      {answeredIds.size} / {players.length} answered
                    </span>
                  </div>

                  <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-hairline bg-surface px-3.5 py-2 font-mono text-lg font-semibold tabular-nums">
                    <Clock
                      className={`h-4 w-4 ${
                        countdown.remainingSec <= 5 ? "text-error" : "text-lime"
                      }`}
                      strokeWidth={2}
                    />
                    <span
                      className={
                        countdown.remainingSec <= 5
                          ? "text-error"
                          : "text-ink-primary"
                      }
                    >
                      {formatTimecode(countdown.remainingSec)}
                    </span>
                  </div>
                </div>

                {/* Server-anchored countdown bar */}
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface">
                  <div
                    className={`h-full w-full origin-left rounded-full transition-transform duration-100 ease-linear ${
                      countdown.remainingSec <= 5 ? "bg-error" : "bg-lime"
                    }`}
                    style={{ transform: `scaleX(${countdown.progress})` }}
                    aria-hidden="true"
                  />
                </div>

                <section className="rounded-[var(--radius-lg)] border border-hairline bg-surface p-6 sm:p-10">
                  <h1 className="font-display text-[clamp(1.65rem,3.6vw,2.75rem)] leading-tight font-semibold tracking-tight text-ink-primary">
                    {activeQuestion.prompt}
                  </h1>
                </section>

                <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4">
                  {activeQuestion.choices.map((choice, index) => (
                    <li
                      key={index}
                      className="flex min-h-[76px] items-start gap-4 rounded-[var(--radius-md)] border border-hairline bg-surface p-5"
                    >
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-border-strong bg-inset font-mono text-sm font-semibold text-ink-primary">
                        {CHOICE_LABELS[index]}
                      </span>
                      <span className="pt-0.5 text-base font-medium leading-snug text-ink-primary sm:text-lg">
                        {choice}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="mt-auto flex flex-col gap-3 rounded-[var(--radius-lg)] border border-hairline bg-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                  <div className="font-mono text-xs text-ink-secondary tabular-nums">
                    Responses locked:{" "}
                    <span className="font-semibold text-lime">
                      {answeredIds.size}
                    </span>{" "}
                    of {players.length}
                  </div>

                  <button
                    type="button"
                    onClick={() => void lockAndRevealQuestion()}
                    disabled={busyAction !== null}
                    className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] bg-lime px-6 font-medium text-lime-ink transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {busyAction === "reveal" ? (
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                    ) : (
                      <Eye className="h-4 w-4" strokeWidth={2} />
                    )}
                    <span>Lock &amp; reveal</span>
                  </button>
                </div>
              </div>
            ) : null}

            {/* PHASE 3: REVEAL */}
            {phase === "reveal" && activeQuestion && revealPayload ? (
              <div className="flex flex-1 flex-col gap-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="rounded-full bg-lime-soft px-3 py-1 font-mono text-xs font-medium text-lime tabular-nums">
                    Q{currentQuestionIndex + 1} / {totalQuestions} · Results
                  </span>
                  <span className="font-mono text-xs text-ink-secondary tabular-nums">
                    {revealPayload.totalAnswers}{" "}
                    {revealPayload.totalAnswers === 1 ? "response" : "responses"} locked
                  </span>
                </div>

                <section className="rounded-[var(--radius-lg)] border border-hairline bg-surface p-6 sm:p-8">
                  <h1 className="font-display text-[clamp(1.5rem,3vw,2.25rem)] leading-tight font-semibold tracking-tight text-ink-primary">
                    {activeQuestion.prompt}
                  </h1>
                </section>

                <ResponseBars
                  choices={activeQuestion.choices}
                  counts={revealPayload.counts}
                  totalAnswers={revealPayload.totalAnswers}
                  correctIndex={revealPayload.correctIndex}
                />

                <div className="mt-auto flex flex-col gap-3 rounded-[var(--radius-lg)] border border-hairline bg-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                  <p className="text-sm text-ink-secondary">
                    Correct answer highlighted in Signal Lime. Scores updated for all
                    players.
                  </p>

                  <button
                    type="button"
                    onClick={() => void showLeaderboard()}
                    disabled={busyAction !== null}
                    className="inline-flex min-h-12 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] bg-lime px-6 font-medium text-lime-ink transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {busyAction === "leaderboard" ? (
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                    ) : (
                      <Trophy className="h-4 w-4" strokeWidth={2} />
                    )}
                    <span>
                      {isLastQuestion ? "View standings" : "Show leaderboard"}
                    </span>
                  </button>
                </div>
              </div>
            ) : null}

            {/* PHASE 4: LEADERBOARD */}
            {phase === "leaderboard" ? (
              <div className="flex flex-1 flex-col gap-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs text-lime tabular-nums">
                      After question {currentQuestionIndex + 1} of {totalQuestions}
                    </p>
                    <h1 className="mt-1 font-display text-[clamp(1.65rem,3vw,2.25rem)] font-semibold tracking-tight text-ink-primary">
                      Leaderboard
                    </h1>
                  </div>
                </div>

                <LeaderboardView
                  entries={leaderboardEntries}
                  subtitle={`${players.length} ${players.length === 1 ? "player" : "players"} ranked`}
                />

                <div className="mt-auto flex justify-end rounded-[var(--radius-lg)] border border-hairline bg-surface p-4 sm:p-5">
                  {isLastQuestion ? (
                    <button
                      type="button"
                      onClick={() => void showPodium()}
                      disabled={busyAction !== null}
                      className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] bg-lime px-6 font-medium text-lime-ink transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {busyAction === "podium" ? (
                        <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                      ) : (
                        <Trophy className="h-4 w-4" strokeWidth={2} />
                      )}
                      <span>Final podium</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void startQuestion(currentQuestionIndex + 1)}
                      disabled={busyAction !== null}
                      className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] bg-lime px-6 font-medium text-lime-ink transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {busyAction === "start" ? (
                        <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                      ) : (
                        <ArrowRight className="h-4 w-4" strokeWidth={2} />
                      )}
                      <span>Next question</span>
                    </button>
                  )}
                </div>
              </div>
            ) : null}

            {/* PHASE 5: FINAL PODIUM */}
            {phase === "podium" ? (
              <div className="flex flex-1 flex-col gap-6">
                <div className="text-center">
                  <p className="font-mono text-xs text-lime">
                    Session complete
                  </p>
                  <h1 className="mt-1 font-display text-[clamp(1.75rem,3.5vw,2.5rem)] font-semibold tracking-tight text-ink-primary">
                    {bundle.quiz.title}
                  </h1>
                </div>

                <PodiumView
                  topThree={leaderboardEntries.slice(0, 3)}
                  allEntries={leaderboardEntries}
                />

                <div className="mt-auto flex flex-col gap-3 rounded-[var(--radius-lg)] border border-hairline bg-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                  <Link
                    href="/"
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] border border-border-strong bg-elevated px-5 text-sm font-medium text-ink-primary transition-colors hover:border-lime hover:text-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                  >
                    <Home className="h-4 w-4" strokeWidth={1.75} />
                    <span>Back to home</span>
                  </Link>

                  <button
                    type="button"
                    onClick={() => void handlePlayAgain()}
                    disabled={busyAction !== null}
                    className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] bg-lime px-6 font-medium text-lime-ink transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {busyAction === "replay" ? (
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                    ) : (
                      <RotateCcw className="h-4 w-4" strokeWidth={2} />
                    )}
                    <span>New room</span>
                  </button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}
