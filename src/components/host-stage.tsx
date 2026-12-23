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
import { AlertCircle, Lock, Pause, Play, Unlock, Volume2, VolumeX } from "lucide-react";
import { CountdownRing } from "@/components/countdown-ring";
import { PlayerAvatar } from "@/components/player-avatar";
import { ReactionOverlay } from "@/components/reaction-overlay";
import { StageHeader } from "@/components/stage-header";
import { LeaderboardView } from "@/components/stage/leaderboard-view";
import { PodiumView } from "@/components/stage/podium-view";
import { ResponseBars } from "@/components/stage/response-bars";
import {
  createQuizWithQuestions,
  createRoom,
  getQuestionAnswers,
  getRoomAnswers,
  getRoomBundleByPin,
  insertDemoBots,
  removePlayer,
  submitPlayerAnswer,
  updatePlayerScoreAndStreak,
  updatePlayerTeam,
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
  isSoundEnabled,
  playSound,
  setSoundEnabled,
} from "@/lib/quizmo/sound";
import {
  computePodiumStats,
  type PlayerRecap,
  type PodiumHighlights,
} from "@/lib/quizmo/stats";
import {
  assignBalancedTeams,
  computeTeamStandings,
  getTeamOption,
  type TeamStanding,
} from "@/lib/quizmo/teams";
import {
  encodeTopicRunDescription,
  parseTopicRunDescription,
} from "@/lib/quizmo/topics";
import {
  calculateSpeedPoints,
  createRoomChannel,
  type RoomChannelHandle,
} from "@/lib/realtime/room-channel";
import type {
  LeaderboardEntry,
  PlayerRevealOutcome,
  PresencePlayer,
  ReactionPayload,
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
    avatar: player.avatar,
    team: player.team,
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
  const [pausedRemainingMs, setPausedRemainingMs] = useState<number | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [presencePlayers, setPresencePlayers] = useState<PresencePlayer[]>([]);
  const [answeredIds, setAnsweredIds] = useState<Set<string>>(() => new Set());
  const [revealPayload, setRevealPayload] = useState<RevealResultsPayload | null>(null);
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>([]);
  const [podiumHighlights, setPodiumHighlights] = useState<PodiumHighlights | undefined>(
    undefined
  );
  const [teamStandings, setTeamStandings] = useState<TeamStanding[]>([]);
  const [reactions, setReactions] = useState<ReactionPayload[]>([]);
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());
  const [autoAdvance, setAutoAdvance] = useState(false);
  const [autoAdvanceSec, setAutoAdvanceSec] = useState<number | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [teamMode, setTeamMode] = useState(false);
  const [loading, setLoading] = useState(isValidPin);
  const [error, setError] = useState<string | null>(
    isValidPin ? null : "That PIN must be 6 digits."
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [kickingPlayerId, setKickingPlayerId] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<"pin" | "link" | null>(null);

  const channelRef = useRef<RoomChannelHandle | null>(null);
  const playersRef = useRef<Player[]>([]);
  const bundleRef = useRef<RoomBundle | null>(null);
  const phaseRef = useRef<HostPhase>("lobby");
  const questionIndexRef = useRef(0);
  const pausedRef = useRef<number | null>(null);
  const revealingRef = useRef<string | null>(null);
  const botsSpawnedRef = useRef(false);
  const botTimeoutsRef = useRef<number[]>([]);
  const seenOnlineHumanIdsRef = useRef<Set<string>>(new Set());
  const disconnectTimersRef = useRef<Map<string, number>>(new Map());
  const lastTickSecRef = useRef<number | null>(null);
  const lockAndRevealRef = useRef<() => Promise<void>>(async () => {});
  const showLeaderboardRef = useRef<() => Promise<void>>(async () => {});
  const showPodiumRef = useRef<() => Promise<void>>(async () => {});
  const startQuestionRef = useRef<(idx: number) => Promise<void>>(async () => {});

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

  useEffect(() => {
    pausedRef.current = pausedRemainingMs;
  }, [pausedRemainingMs]);

  const clearBotTimers = useCallback(() => {
    for (const timerId of botTimeoutsRef.current) {
      window.clearTimeout(timerId);
    }
    botTimeoutsRef.current = [];
  }, []);

  const clearDisconnectTimer = useCallback((playerId: string) => {
    const timerId = disconnectTimersRef.current.get(playerId);
    if (timerId !== undefined) {
      window.clearTimeout(timerId);
      disconnectTimersRef.current.delete(playerId);
    }
  }, []);

  const pushReaction = useCallback((payload: ReactionPayload) => {
    setReactions((prev) => [...prev.slice(-4), payload]);
    window.setTimeout(() => {
      setReactions((prev) => prev.filter((item) => item.id !== payload.id));
    }, 2600);
  }, []);

  const removePlayerFromState = useCallback(
    (playerId: string) => {
      clearDisconnectTimer(playerId);
      seenOnlineHumanIdsRef.current.delete(playerId);
      setPlayers((prev) => {
        const next = prev.filter((player) => player.id !== playerId);
        playersRef.current = next;
        return next;
      });
      setAnsweredIds((prev) => {
        if (!prev.has(playerId)) return prev;
        const next = new Set(prev);
        next.delete(playerId);
        return next;
      });
      setLeaderboardEntries((prev) => {
        const filtered = prev.filter((entry) => entry.playerId !== playerId);
        if (filtered.length === prev.length) return prev;
        return filtered.map((entry, index) => ({ ...entry, rank: index + 1 }));
      });
    },
    [clearDisconnectTimer]
  );

  useEffect(() => {
    const disconnectTimers = disconnectTimersRef.current;
    return () => {
      clearBotTimers();
      for (const timerId of disconnectTimers.values()) {
        window.clearTimeout(timerId);
      }
      disconnectTimers.clear();
    };
  }, [clearBotTimers]);

  const activeQuestion = bundle?.questions[currentQuestionIndex] ?? null;
  const totalQuestions = bundle?.questions.length ?? 0;

  const countdown = useCountdown(
    questionStartedAt,
    activeQuestion?.timer_sec ?? 20,
    phase === "question" && Boolean(activeQuestion),
    pausedRemainingMs
  );

  // Subtle tick cue during the final 5 seconds
  useEffect(() => {
    if (phase !== "question" || pausedRemainingMs !== null) {
      lastTickSecRef.current = null;
      return;
    }
    const sec = countdown.remainingSec;
    if (sec >= 1 && sec <= 5 && lastTickSecRef.current !== sec) {
      lastTickSecRef.current = sec;
      playSound("tick");
    }
  }, [countdown.remainingSec, pausedRemainingMs, phase]);

  // Initial load + automatic demo bot spawn when entering demo lobby
  useEffect(() => {
    if (!isValidPin) return;
    let active = true;

    getRoomBundleByPin(pin)
      .then(async (result) => {
        if (!active) return;
        if (!result) {
          setError("No game with that PIN. Start a new game from the home page.");
          return;
        }

        const initialPhase = mapRoomStatusToPhase(result.room.status);
        let initialPlayers = result.players;
        const roomTeamMode = Boolean(result.room.team_mode);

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
              DEMO_BOT_PROFILES.map((profile, idx) => ({
                nickname: profile.nickname,
                avatar: profile.avatar,
                team: roomTeamMode
                  ? idx % 2 === 0
                    ? "Red"
                    : "Blue"
                  : null,
              }))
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
        setIsLocked(Boolean(result.room.is_locked));
        setTeamMode(roomTeamMode);
        setPlayers(initialPlayers);
        playersRef.current = initialPlayers;
        setPhase(initialPhase);
        phaseRef.current = initialPhase;
        setCurrentQuestionIndex(result.room.current_question_index);
        questionIndexRef.current = result.room.current_question_index;
        setQuestionStartedAt(result.room.question_started_at);

        if (initialPhase === "leaderboard" || initialPhase === "podium") {
          const entries = buildSortedLeaderboard(initialPlayers);
          setLeaderboardEntries(entries);
          if (roomTeamMode) {
            setTeamStandings(computeTeamStandings(entries));
          }
        }
        if (initialPhase === "podium") {
          try {
            const allAnswers = await getRoomAnswers(result.room.id);
            if (!active) return;
            const stats = computePodiumStats(
              result.questions,
              initialPlayers,
              allAnswers
            );
            setPodiumHighlights(stats.highlights);
          } catch {
            // Ignore stats lookup failure on reload.
          }
        }

        setError(null);
      })
      .catch(() => {
        if (!active) return;
        setError("Could not load this game right now. Refresh and try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isDemoMode, isValidPin, pin]);

  // Broadcast + Presence + player INSERT/UPDATE/DELETE subscription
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
        player_removed: (payload) => {
          if (payload?.playerId) {
            removePlayerFromState(payload.playerId);
          }
        },
        reaction: (payload) => {
          if (payload?.id) {
            pushReaction(payload);
          }
        },
      },
      onPresenceSync: (online) => {
        setPresencePlayers(online);
        const currentOnlineIds = new Set(online.map((player) => player.playerId));

        for (const id of currentOnlineIds) {
          seenOnlineHumanIdsRef.current.add(id);
          clearDisconnectTimer(id);
        }

        for (const seenId of seenOnlineHumanIdsRef.current) {
          if (currentOnlineIds.has(seenId)) continue;
          if (disconnectTimersRef.current.has(seenId)) continue;

          const timerId = window.setTimeout(() => {
            disconnectTimersRef.current.delete(seenId);
            const target = playersRef.current.find((p) => p.id === seenId);
            if (!target || target.is_bot) return;

            removePlayerFromState(seenId);
            void removePlayer(seenId).catch(() => {
              // Ignore delete failures if row was already removed.
            });
            void channelRef.current?.broadcast("player_removed", {
              playerId: seenId,
              reason: "left",
            });
          }, 3500);

          disconnectTimersRef.current.set(seenId, timerId);
        }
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
            const next = [...prev, inserted];
            playersRef.current = next;
            if (!inserted.is_bot) {
              playSound("join");
            }
            return next;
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
          if (removedId) {
            removePlayerFromState(removedId);
          }
        }
      )
      .subscribe();

    return () => {
      channelRef.current = null;
      void roomChannel.unsubscribe();
      void supabase.removeChannel(playersChannel);
    };
  }, [bundle, clearDisconnectTimer, pushReaction, removePlayerFromState]);

  const scheduleBotAnswers = useCallback(
    (
      roomId: string,
      question: RoomBundle["questions"][number],
      startedAt: string
    ) => {
      clearBotTimers();
      const bots = playersRef.current.filter((player) => player.is_bot);
      if (bots.length === 0) return;

      const timeouts: number[] = [];
      for (const bot of bots) {
        const profile = getBotProfileByNickname(bot.nickname);
        const delayMs = computeBotDelayMs(question.timer_sec, profile.speedFactor);
        const choiceIndex = pickBotChoice(
          question.correct_index,
          profile.accuracy,
          question.choices.length
        );

        const timeoutId = window.setTimeout(() => {
          if (phaseRef.current !== "question" || pausedRef.current !== null) return;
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
    setPausedRemainingMs(null);
    pausedRef.current = null;
    setBusyAction("reveal");
    setActionError(null);
    playSound("lock");

    try {
      const lockedAt = new Date().toISOString();
      await channelRef.current?.broadcast("answer_lock", {
        questionId: question.id,
        lockedAt,
      });

      await updateRoomState(currentBundle.room.id, { status: "reveal" });

      const answers = await getQuestionAnswers(currentBundle.room.id, question.id);
      const answerByPlayer = new Map(answers.map((answer) => [answer.player_id, answer]));

      const counts = Array.from({ length: question.choices.length }, () => 0);
      for (const answer of answers) {
        if (answer.choice_index >= 0 && answer.choice_index < counts.length) {
          counts[answer.choice_index] += 1;
        }
      }

      const multiplier = question.points_multiplier === 2 ? 2 : 1;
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
          player.streak,
          multiplier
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
        pointsMultiplier: multiplier,
        playerOutcomes,
      };

      const nextLeaderboard = buildSortedLeaderboard(updatedPlayers, deltaById);

      setPlayers(updatedPlayers);
      playersRef.current = updatedPlayers;
      setRevealPayload(payload);
      setLeaderboardEntries(nextLeaderboard);
      setTeamStandings(teamMode ? computeTeamStandings(nextLeaderboard) : []);
      setPhase("reveal");
      phaseRef.current = "reveal";
      playSound("reveal");

      await channelRef.current?.broadcast("reveal_results", payload);
    } catch {
      revealingRef.current = null;
      setActionError("Could not show the answer right now. Try again.");
    } finally {
      setBusyAction(null);
    }
  }, [clearBotTimers, teamMode]);

  useEffect(() => {
    lockAndRevealRef.current = lockAndRevealQuestion;
  }, [lockAndRevealQuestion]);

  // Auto-lock when server-anchored countdown expires
  useEffect(() => {
    if (
      phase !== "question" ||
      !activeQuestion ||
      pausedRemainingMs !== null ||
      !countdown.isExpired
    ) {
      return;
    }
    if (revealingRef.current === activeQuestion.id) return;

    const timerId = window.setTimeout(() => {
      void lockAndRevealRef.current();
    }, 0);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [activeQuestion, countdown.isExpired, pausedRemainingMs, phase]);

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
      setPausedRemainingMs(null);
      pausedRef.current = null;
      lastTickSecRef.current = null;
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
          pointsMultiplier: question.points_multiplier === 2 ? 2 : 1,
          questionStartedAt: startedAt,
        });

        scheduleBotAnswers(currentBundle.room.id, question, startedAt);
      } catch {
        setActionError("Could not start the question. Try again.");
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
      const standings = teamMode ? computeTeamStandings(entries) : [];

      setLeaderboardEntries(entries);
      setTeamStandings(standings);
      setPhase("leaderboard");
      phaseRef.current = "leaderboard";

      await channelRef.current?.broadcast("leaderboard", {
        entries,
        questionIndex: questionIndexRef.current,
        totalQuestions: currentBundle.questions.length,
        teamStandings: standings.length > 0 ? standings : undefined,
      });
    } catch {
      setActionError("Could not show the scores right now. Try again.");
    } finally {
      setBusyAction(null);
    }
  }, [leaderboardEntries, teamMode]);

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
      const standings = teamMode ? computeTeamStandings(entries) : [];

      let highlights: PodiumHighlights | undefined;
      let playerRecaps: Record<string, PlayerRecap> | undefined;
      try {
        const allAnswers = await getRoomAnswers(currentBundle.room.id);
        const computed = computePodiumStats(
          currentBundle.questions,
          playersRef.current,
          allAnswers
        );
        highlights = computed.highlights;
        playerRecaps = computed.playerRecaps;
      } catch {
        // Proceed to podium even if highlight stats fail.
      }

      setLeaderboardEntries(entries);
      setTeamStandings(standings);
      setPodiumHighlights(highlights);
      setPhase("podium");
      phaseRef.current = "podium";
      playSound("podium");

      await channelRef.current?.broadcast("podium", {
        topThree: entries.slice(0, 3),
        allEntries: entries,
        highlights,
        playerRecaps,
        teamStandings: standings.length > 0 ? standings : undefined,
      });
    } catch {
      setActionError("Could not open the final results. Try again.");
    } finally {
      setBusyAction(null);
    }
  }, [leaderboardEntries, teamMode]);

  useEffect(() => {
    showLeaderboardRef.current = showLeaderboard;
    showPodiumRef.current = showPodium;
    startQuestionRef.current = startQuestion;
  }, [showLeaderboard, showPodium, startQuestion]);

  // Hands-free auto-advance on Reveal and Leaderboard phases
  useEffect(() => {
    if (!autoAdvance || (phase !== "reveal" && phase !== "leaderboard")) {
      const clearId = window.setTimeout(() => setAutoAdvanceSec(null), 0);
      return () => window.clearTimeout(clearId);
    }

    const initialSec = phase === "reveal" ? 5 : 4;
    let remaining = initialSec;
    const initId = window.setTimeout(() => setAutoAdvanceSec(remaining), 0);

    const intervalId = window.setInterval(() => {
      remaining -= 1;
      setAutoAdvanceSec(Math.max(0, remaining));
      if (remaining <= 0) {
        window.clearInterval(intervalId);
        if (phaseRef.current === "reveal") {
          void showLeaderboardRef.current();
        } else if (phaseRef.current === "leaderboard") {
          const total = bundleRef.current?.questions.length ?? 0;
          if (questionIndexRef.current >= total - 1) {
            void showPodiumRef.current();
          } else {
            void startQuestionRef.current(questionIndexRef.current + 1);
          }
        }
      }
    }, 1000);

    return () => {
      window.clearTimeout(initId);
      window.clearInterval(intervalId);
    };
  }, [autoAdvance, currentQuestionIndex, phase]);

  async function handleTogglePauseTimer() {
    if (!bundle || !activeQuestion || phase !== "question") return;
    setActionError(null);

    if (pausedRemainingMs === null) {
      const frozen = Math.max(100, countdown.remainingMs);
      clearBotTimers();
      setPausedRemainingMs(frozen);
      pausedRef.current = frozen;
      await channelRef.current?.broadcast("timer_pause", {
        questionId: activeQuestion.id,
        paused: true,
        remainingMs: frozen,
      });
    } else {
      const newStartedAt = new Date(
        Date.now() - (activeQuestion.timer_sec * 1000 - pausedRemainingMs)
      ).toISOString();
      setPausedRemainingMs(null);
      pausedRef.current = null;
      setQuestionStartedAt(newStartedAt);
      try {
        await updateRoomState(bundle.room.id, {
          question_started_at: newStartedAt,
        });
      } catch {
        // Keep resumed state locally even if timestamp persist fails.
      }
      await channelRef.current?.broadcast("timer_pause", {
        questionId: activeQuestion.id,
        paused: false,
        remainingMs: pausedRemainingMs,
        questionStartedAt: newStartedAt,
      });
    }
  }

  async function handleToggleLockRoom() {
    if (!bundle || busyAction) return;
    const nextLocked = !isLocked;
    setBusyAction("lock");
    setActionError(null);
    try {
      await updateRoomState(bundle.room.id, { is_locked: nextLocked });
      setIsLocked(nextLocked);
      await channelRef.current?.broadcast("room_settings", {
        isLocked: nextLocked,
        teamMode,
      });
    } catch {
      setActionError("Could not update room lock right now. Try again.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleToggleTeamMode() {
    if (!bundle || busyAction) return;
    const nextTeamMode = !teamMode;
    setBusyAction("team");
    setActionError(null);

    try {
      await updateRoomState(bundle.room.id, { team_mode: nextTeamMode });
      const playerTeams: Record<string, string | null> = {};

      let nextPlayers: Player[];
      if (nextTeamMode) {
        const assigned = assignBalancedTeams(playersRef.current.map((p) => p.id));
        nextPlayers = playersRef.current.map((p) => {
          const t = assigned[p.id] ?? "Red";
          playerTeams[p.id] = t;
          return { ...p, team: t };
        });
      } else {
        nextPlayers = playersRef.current.map((p) => {
          playerTeams[p.id] = null;
          return { ...p, team: null };
        });
      }

      await Promise.all(
        nextPlayers.map((p) => updatePlayerTeam(p.id, playerTeams[p.id] ?? null))
      );

      setTeamMode(nextTeamMode);
      setPlayers(nextPlayers);
      playersRef.current = nextPlayers;
      await channelRef.current?.broadcast("room_settings", {
        isLocked,
        teamMode: nextTeamMode,
        playerTeams,
      });
    } catch {
      setActionError("Could not switch team mode right now. Try again.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleAddBots() {
    if (!bundle || busyAction) return;
    setBusyAction("bots");
    setActionError(null);

    try {
      const spawned = await insertDemoBots(
        bundle.room.id,
        DEMO_BOT_PROFILES.map((profile, idx) => ({
          nickname: profile.nickname,
          avatar: profile.avatar,
          team: teamMode ? (idx % 2 === 0 ? "Red" : "Blue") : null,
        }))
      );
      setPlayers((prev) => {
        const seen = new Set(prev.map((player) => player.id));
        const next = [...prev, ...spawned.filter((bot) => !seen.has(bot.id))];
        playersRef.current = next;
        return next;
      });
    } catch {
      setActionError("Could not add bot players right now. Try again.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleKickPlayer(playerId: string) {
    if (!bundle || kickingPlayerId) return;
    setKickingPlayerId(playerId);
    setActionError(null);
    clearDisconnectTimer(playerId);

    try {
      await removePlayer(playerId);
      removePlayerFromState(playerId);
      await channelRef.current?.broadcast("player_removed", {
        playerId,
        reason: "kicked",
      });
    } catch {
      setActionError("Could not remove that player right now. Try again.");
    } finally {
      setKickingPlayerId(null);
    }
  }

  async function handlePlayAgain() {
    if (!bundle || busyAction) return;
    setBusyAction("replay");
    setActionError(null);

    try {
      const demoFlag = Boolean(bundle.room.is_demo || isDemoMode);
      const topicRun = parseTopicRunDescription(bundle.quiz.description);

      if (topicRun) {
        try {
          const response = await fetch("/api/generate-quiz", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              topic: topicRun.topic,
              count: bundle.questions.length || 5,
              difficulty: topicRun.difficulty,
              includeTrueFalse: true,
              freshSeed: crypto.randomUUID(),
            }),
          });
          const data = (await response.json()) as {
            description?: string;
            questions?: Array<{
              prompt: string;
              choices: string[];
              correctIndex: number;
              timerSec: number;
              pointsMultiplier?: number;
            }>;
          };
          if (response.ok && data.questions?.length) {
            const { quiz } = await createQuizWithQuestions({
              title: bundle.quiz.title,
              description: encodeTopicRunDescription(
                topicRun.topic,
                topicRun.difficulty,
                data.description ?? ""
              ),
              questions: data.questions.map((q) => ({
                prompt: q.prompt,
                choices: q.choices,
                correctIndex: q.correctIndex,
                timerSec: q.timerSec,
                pointsMultiplier: q.pointsMultiplier === 2 ? 2 : 1,
              })),
            });
            const nextRoom = await createRoom(quiz.id, { teamMode });
            router.push(`/host/${nextRoom.pin}`);
            return;
          }
        } catch {
          // Fall back to replaying the same quiz below.
        }
      }

      const nextRoom = await createRoom(bundle.quiz.id, {
        isDemo: demoFlag,
        teamMode,
      });
      router.push(`/host/${nextRoom.pin}${demoFlag ? "?demo=1" : ""}`);
    } catch {
      setActionError("Could not start a new game. Try again.");
      setBusyAction(null);
    }
  }

  function handleToggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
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
  const isLastQuestion = currentQuestionIndex >= totalQuestions - 1;
  const isTimerPaused = pausedRemainingMs !== null;

  return (
    <div className="pt-safe pb-safe flex min-h-[100dvh] flex-col bg-transparent text-ink">
      <StageHeader
        maxWidthClass="max-w-6xl"
        rightSlot={
          <div className="flex items-center gap-3">
            {bundle && phase !== "lobby" ? (
              <span className="hidden text-base font-bold text-ink tabular-nums sm:inline">
                PIN {formatPin(bundle.room.pin)}
              </span>
            ) : null}
            <button
              type="button"
              onClick={handleToggleSound}
              aria-pressed={soundOn}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[6px] border-2 border-ink bg-surface px-3.5 text-base font-bold text-ink transition-colors hover:bg-ink hover:text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
            >
              {soundOn ? (
                <Volume2 className="h-4 w-4 shrink-0" strokeWidth={2.25} />
              ) : (
                <VolumeX className="h-4 w-4 shrink-0" strokeWidth={2.25} />
              )}
              <span>{soundOn ? "Sound on" : "Sound off"}</span>
            </button>
          </div>
        }
      />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-5 pt-2 pb-12 sm:px-8 sm:pt-4">
        {loading ? (
          <div className="flex flex-1 flex-col items-center justify-center py-20">
            <p className="font-expanded text-xl text-ink">Opening game...</p>
          </div>
        ) : error || !bundle ? (
          <section className="mx-auto my-12 w-full max-w-lg bg-surface p-8 text-center">
            <h1 className="font-expanded text-2xl text-ink">Game not found</h1>
            <p className="mt-3 text-base text-ink/80">
              {error ?? "We could not find that game."}
            </p>
            <Link
              href="/"
              className="mt-6 inline-flex min-h-12 items-center justify-center rounded-[6px] bg-ink px-6 text-base font-bold text-surface transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
            >
              Back to home
            </Link>
          </section>
        ) : (
          <>
            {actionError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 border-l-4 border-ink bg-surface px-4 py-3 text-base font-medium text-ink"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2.25} />
                <span>{actionError}</span>
              </div>
            ) : null}

            {/* LOBBY */}
            {phase === "lobby" ? (
              <>
                <section className="grid gap-8 pt-2 lg:grid-cols-[1.3fr_auto] lg:items-center">
                  <div className="space-y-5">
                    <div className="space-y-2">
                      <h1 className="font-expanded text-3xl leading-tight text-ink sm:text-4xl">
                        {bundle.quiz.title}
                      </h1>
                      <p className="text-lg font-medium text-ink tabular-nums">
                        {totalQuestions}{" "}
                        {totalQuestions === 1 ? "question" : "questions"} · Join with this PIN
                      </p>
                    </div>

                    <div className="font-expanded text-[clamp(3.25rem,10vw,6.25rem)] leading-none tracking-[0.06em] text-ink tabular-nums">
                      {formatPin(bundle.room.pin)}
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleCopy("pin")}
                        className="min-h-12 cursor-pointer rounded-[6px] border-2 border-ink bg-surface px-5 text-base font-bold text-ink transition-colors hover:bg-ink hover:text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
                      >
                        {copiedField === "pin" ? "PIN copied" : "Copy PIN"}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopy("link")}
                        className="min-h-12 cursor-pointer rounded-[6px] border-2 border-ink bg-surface px-5 text-base font-bold text-ink transition-colors hover:bg-ink hover:text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
                      >
                        {copiedField === "link" ? "Link copied" : "Copy join link"}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        aria-pressed={isLocked}
                        disabled={busyAction !== null}
                        onClick={() => void handleToggleLockRoom()}
                        className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[6px] border-2 px-4 text-base font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:opacity-60 ${
                          isLocked
                            ? "border-red bg-red text-surface"
                            : "border-ink bg-surface text-ink hover:bg-ink hover:text-surface"
                        }`}
                      >
                        {isLocked ? (
                          <Lock className="h-4 w-4 shrink-0" strokeWidth={2.25} />
                        ) : (
                          <Unlock className="h-4 w-4 shrink-0" strokeWidth={2.25} />
                        )}
                        <span>{isLocked ? "Room locked" : "Lock room"}</span>
                      </button>

                      <button
                        type="button"
                        aria-pressed={teamMode}
                        disabled={busyAction !== null}
                        onClick={() => void handleToggleTeamMode()}
                        className={`min-h-11 cursor-pointer rounded-[6px] border-2 px-4 text-base font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:opacity-60 ${
                          teamMode
                            ? "border-blue bg-blue text-surface"
                            : "border-ink bg-surface text-ink hover:bg-ink hover:text-surface"
                        }`}
                      >
                        Team mode: {teamMode ? "On" : "Off"}
                      </button>

                      <button
                        type="button"
                        aria-pressed={autoAdvance}
                        onClick={() => setAutoAdvance((prev) => !prev)}
                        className={`min-h-11 cursor-pointer rounded-[6px] border-2 px-4 text-base font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue ${
                          autoAdvance
                            ? "border-ink bg-ink text-surface"
                            : "border-ink bg-surface text-ink hover:bg-ink hover:text-surface"
                        }`}
                      >
                        Auto-advance: {autoAdvance ? "On" : "Off"}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col items-start gap-3 lg:items-end">
                    <div className="bg-surface p-4">
                      {joinUrl ? (
                        <QRCodeSVG
                          value={joinUrl}
                          size={180}
                          level="M"
                          bgColor="#FFFFFF"
                          fgColor="#1B1B1F"
                        />
                      ) : (
                        <div className="h-[180px] w-[180px] bg-bg/30" />
                      )}
                    </div>
                    <span className="text-base font-medium text-ink break-all">
                      {joinUrl || shortJoinPath}
                    </span>
                  </div>
                </section>

                {/* Players block */}
                <section className="space-y-6 bg-surface p-6 sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-ink/15 pb-4">
                    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                      <h2 className="font-expanded text-2xl text-ink">Players</h2>
                      <span className="text-base font-medium text-ink/75 tabular-nums">
                        {players.length} joined · {onlineCount} ready
                      </span>
                    </div>

                    {botCount === 0 ? (
                      <button
                        type="button"
                        onClick={handleAddBots}
                        disabled={busyAction !== null}
                        className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[6px] border-2 border-ink bg-surface px-4 text-base font-bold text-ink transition-colors hover:bg-ink hover:text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {busyAction === "bots" ? "Adding..." : "Add 4 bot players"}
                      </button>
                    ) : null}
                  </div>

                  {players.length === 0 ? (
                    <p className="py-6 text-lg text-ink/80">
                      Waiting for players to enter PIN{" "}
                      <strong className="font-expanded tabular-nums">
                        {formatPin(bundle.room.pin)}
                      </strong>
                      .
                    </p>
                  ) : (
                    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {players.map((player) => {
                        const isReady = player.is_bot || onlineIds.has(player.id);
                        const isKicking = kickingPlayerId === player.id;
                        const teamMeta = getTeamOption(player.team);
                        return (
                          <li
                            key={player.id}
                            className="flex items-center justify-between gap-3 border-b-2 border-ink/15 py-3"
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-3">
                              <PlayerAvatar nickname={player.nickname} avatar={player.avatar} size="md" />
                              <div className="min-w-0 flex-1">
                                <span className="block truncate text-lg font-bold text-ink">
                                  {player.nickname}
                                </span>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm text-ink/65">
                                    {player.is_bot
                                      ? "Bot"
                                      : isReady
                                        ? "Ready"
                                        : "Joined"}
                                  </span>
                                  {teamMeta ? (
                                    <span
                                      className={`inline-flex items-center rounded-[6px] px-2 py-0.5 text-xs font-bold ${teamMeta.badgeBg} ${teamMeta.badgeText}`}
                                    >
                                      {teamMeta.label}
                                    </span>
                                  ) : null}
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              disabled={kickingPlayerId !== null}
                              onClick={() => void handleKickPlayer(player.id)}
                              aria-label={`Kick ${player.nickname}`}
                              className="min-h-9 shrink-0 cursor-pointer rounded-[6px] border-2 border-ink/25 bg-surface px-3 text-sm font-bold text-ink transition-colors hover:border-ink hover:bg-ink hover:text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {isKicking ? "Removing..." : "Kick"}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  <div className="flex flex-col justify-between gap-4 border-t-2 border-ink/15 pt-6 sm:flex-row sm:items-center">
                    <Link
                      href="/"
                      className="inline-flex min-h-11 items-center justify-center rounded-[6px] border-2 border-ink bg-surface px-4 text-base font-bold text-ink transition-colors hover:bg-ink hover:text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
                    >
                      Leave lobby
                    </Link>

                    <button
                      type="button"
                      onClick={() => void startQuestion(0)}
                      disabled={busyAction !== null || totalQuestions === 0}
                      className="min-h-14 cursor-pointer rounded-[6px] bg-ink px-8 text-lg font-bold text-surface transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {busyAction === "start" ? "Starting..." : "Start game"}
                    </button>
                  </div>
                </section>

                <ReactionOverlay reactions={reactions} />
              </>
            ) : null}

            {/* QUESTION (BIG SCREEN) */}
            {phase === "question" && activeQuestion ? (
              <div className="flex flex-1 flex-col gap-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-3">
                      <p className="font-expanded text-xl text-ink tabular-nums">
                        Question {currentQuestionIndex + 1} of {totalQuestions}
                      </p>
                      {activeQuestion.points_multiplier === 2 ? (
                        <span className="inline-flex items-center rounded-[6px] bg-ink px-2.5 py-1 text-sm font-bold text-bg">
                          2× Double points
                        </span>
                      ) : null}
                      {isTimerPaused ? (
                        <span className="inline-flex items-center rounded-[6px] bg-blue px-2.5 py-1 text-sm font-bold text-surface">
                          Paused
                        </span>
                      ) : null}
                    </div>
                    <p className="text-base font-medium text-ink tabular-nums">
                      {answeredIds.size} of {players.length} answered
                    </p>
                  </div>

                  <CountdownRing
                    progress={countdown.progress}
                    size={84}
                    strokeWidth={7}
                    label={String(Math.max(0, Math.ceil(countdown.remainingSec)))}
                  />
                </div>

                <section className="bg-surface p-6 sm:p-10">
                  <h1 className="font-expanded text-[clamp(1.75rem,4vw,3.15rem)] leading-[1.12] tracking-[-0.015em] text-ink">
                    {activeQuestion.prompt}
                  </h1>
                </section>

                <ul className="grid gap-4 sm:grid-cols-2">
                  {activeQuestion.choices.map((choice, index) => (
                    <li
                      key={index}
                      className={`flex items-center gap-4 bg-surface p-5 ${
                        activeQuestion.choices.length === 2
                          ? "min-h-[104px]"
                          : "min-h-[84px]"
                      }`}
                    >
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] bg-bg text-lg font-bold text-ink">
                        {CHOICE_LABELS[index] ?? String(index + 1)}
                      </span>
                      <span className="text-lg font-bold leading-snug text-ink sm:text-2xl">
                        {choice}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => void handleTogglePauseTimer()}
                    disabled={busyAction !== null}
                    className="inline-flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-[6px] border-2 border-ink bg-surface px-6 text-lg font-bold text-ink transition-colors hover:bg-ink hover:text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isTimerPaused ? (
                      <Play className="h-5 w-5 shrink-0" strokeWidth={2.25} />
                    ) : (
                      <Pause className="h-5 w-5 shrink-0" strokeWidth={2.25} />
                    )}
                    <span>{isTimerPaused ? "Resume timer" : "Pause timer"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void lockAndRevealQuestion()}
                    disabled={busyAction !== null}
                    className="min-h-14 cursor-pointer rounded-[6px] bg-ink px-8 text-lg font-bold text-surface transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {busyAction === "reveal" ? "Showing..." : "Show answer"}
                  </button>
                </div>
              </div>
            ) : null}

            {/* REVEAL */}
            {phase === "reveal" && activeQuestion && revealPayload ? (
              <div className="flex flex-1 flex-col gap-6">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <h1 className="font-expanded text-2xl text-ink tabular-nums sm:text-3xl">
                      Question {currentQuestionIndex + 1} results
                    </h1>
                    {revealPayload.pointsMultiplier === 2 ? (
                      <span className="inline-flex items-center rounded-[6px] bg-ink px-2.5 py-1 text-sm font-bold text-bg">
                        2× Double points
                      </span>
                    ) : null}
                  </div>
                  <span className="text-base font-medium text-ink tabular-nums">
                    {revealPayload.totalAnswers}{" "}
                    {revealPayload.totalAnswers === 1 ? "answer" : "answers"}
                  </span>
                </div>

                <section className="bg-surface p-6 sm:p-8">
                  <p className="font-expanded text-2xl leading-snug text-ink sm:text-3xl">
                    {activeQuestion.prompt}
                  </p>
                </section>

                <ResponseBars
                  choices={activeQuestion.choices}
                  counts={revealPayload.counts}
                  totalAnswers={revealPayload.totalAnswers}
                  correctIndex={revealPayload.correctIndex}
                />

                <div className="mt-auto flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => void showLeaderboard()}
                    disabled={busyAction !== null}
                    className="min-h-14 cursor-pointer rounded-[6px] bg-ink px-8 text-lg font-bold text-surface transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {busyAction === "leaderboard"
                      ? "Loading..."
                      : autoAdvance && autoAdvanceSec !== null
                        ? `Show scores (${autoAdvanceSec}s)`
                        : "Show scores"}
                  </button>
                </div>
              </div>
            ) : null}

            {/* LEADERBOARD */}
            {phase === "leaderboard" ? (
              <div className="flex flex-1 flex-col gap-6">
                <h1 className="font-expanded text-3xl text-ink tabular-nums sm:text-4xl">
                  Scores after question {currentQuestionIndex + 1} of {totalQuestions}
                </h1>

                <LeaderboardView
                  entries={leaderboardEntries}
                  teamStandings={teamStandings}
                  subtitle={`${players.length} ${players.length === 1 ? "player" : "players"}`}
                />

                <div className="mt-auto flex justify-end pt-2">
                  {isLastQuestion ? (
                    <button
                      type="button"
                      onClick={() => void showPodium()}
                      disabled={busyAction !== null}
                      className="min-h-14 cursor-pointer rounded-[6px] bg-ink px-8 text-lg font-bold text-surface transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {busyAction === "podium"
                        ? "Loading..."
                        : autoAdvance && autoAdvanceSec !== null
                          ? `Final results (${autoAdvanceSec}s)`
                          : "Final results"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void startQuestion(currentQuestionIndex + 1)}
                      disabled={busyAction !== null}
                      className="min-h-14 cursor-pointer rounded-[6px] bg-ink px-8 text-lg font-bold text-surface transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {busyAction === "start"
                        ? "Starting..."
                        : autoAdvance && autoAdvanceSec !== null
                          ? `Next question (${autoAdvanceSec}s)`
                          : "Next question"}
                    </button>
                  )}
                </div>
              </div>
            ) : null}

            {/* FINAL RESULTS */}
            {phase === "podium" ? (
              <div className="flex flex-1 flex-col gap-8">
                <div className="space-y-2">
                  <h1 className="font-expanded text-3xl text-ink sm:text-5xl">
                    Final results
                  </h1>
                  <p className="text-lg font-medium text-ink">
                    {bundle.quiz.title}
                  </p>
                </div>

                <PodiumView
                  topThree={leaderboardEntries.slice(0, 3)}
                  allEntries={leaderboardEntries}
                  highlights={podiumHighlights}
                  teamStandings={teamStandings}
                />

                <div className="mt-auto flex flex-wrap items-center justify-between gap-4 pt-2">
                  <Link
                    href="/"
                    className="inline-flex min-h-12 items-center justify-center rounded-[6px] border-2 border-ink bg-surface px-5 text-base font-bold text-ink transition-colors hover:bg-ink hover:text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
                  >
                    Back to home
                  </Link>

                  <button
                    type="button"
                    onClick={() => void handlePlayAgain()}
                    disabled={busyAction !== null}
                    className="min-h-14 cursor-pointer rounded-[6px] bg-ink px-8 text-lg font-bold text-surface transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {busyAction === "replay"
                      ? parseTopicRunDescription(bundle.quiz.description)
                        ? "Generating fresh round..."
                        : "Starting..."
                      : "Play again"}
                  </button>
                </div>

                <ReactionOverlay reactions={reactions} />
              </div>
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}
