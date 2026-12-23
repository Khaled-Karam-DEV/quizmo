"use client";

import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Sparkles } from "lucide-react";
import { SampleQuestionPanel } from "@/components/sample-question-panel";
import { StageHeader } from "@/components/stage-header";
import {
  createQuizWithQuestions,
  createRoom,
  deleteCustomQuiz,
  getRoomBundleByPin,
  launchInstantDemoRoom,
  listQuizzesWithCounts,
  type QuizSummary,
} from "@/lib/quizmo/api";
import { formatPin, normalizePin } from "@/lib/quizmo/session";
import {
  DIFFICULTY_OPTIONS,
  encodeTopicRunDescription,
  FEATURED_QUIZ_CARDS,
  TOPIC_RUN_PREFIX,
  type FeaturedQuizCard,
  type QuizDifficulty,
} from "@/lib/quizmo/topics";

interface LandingStageProps {
  supabaseReady: boolean;
}

const ANY_TOPIC_PRESETS = ["90s Football", "Anime", "World History"] as const;

export function LandingStage({ supabaseReady }: LandingStageProps) {
  const router = useRouter();
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [checkingPin, setCheckingPin] = useState(false);

  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [quizzesLoading, setQuizzesLoading] = useState(supabaseReady);
  const [quizzesError, setQuizzesError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [demoLaunching, setDemoLaunching] = useState(false);
  const [difficulty, setDifficulty] = useState<QuizDifficulty>("medium");
  const [anyTopicInput, setAnyTopicInput] = useState("");
  const [hostingCardId, setHostingCardId] = useState<string | null>(null);
  const [hostingQuizId, setHostingQuizId] = useState<string | null>(null);
  const [deletingQuizId, setDeletingQuizId] = useState<string | null>(null);

  useEffect(() => {
    if (!supabaseReady) return;
    let active = true;

    listQuizzesWithCounts()
      .then((rows) => {
        if (active) {
          setQuizzes(rows);
          setQuizzesError(null);
        }
      })
      .catch(() => {
        if (active) {
          setQuizzesError(
            "Could not load your quizzes right now. Refresh and try again."
          );
        }
      })
      .finally(() => {
        if (active) {
          setQuizzesLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [supabaseReady]);

  useEffect(() => {
    const resetBusy = () => {
      setDemoLaunching(false);
      setHostingCardId(null);
      setHostingQuizId(null);
      setDeletingQuizId(null);
      setCheckingPin(false);
    };
    window.addEventListener("pageshow", resetBusy);
    return () => {
      window.removeEventListener("pageshow", resetBusy);
      resetBusy();
    };
  }, []);

  async function handleStartDemo() {
    if (!supabaseReady) {
      setActionError("Connect the database first to start a demo game.");
      return;
    }
    setActionError(null);
    setDemoLaunching(true);
    try {
      const room = await launchInstantDemoRoom();
      router.push(`/host/${room.pin}?demo=1`);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error && err.message.includes("No demo quiz")
          ? "No sample quiz is loaded yet. Run the sample setup first."
          : "Could not start a demo game right now. Try again."
      );
      setDemoLaunching(false);
    }
  }

  async function launchGeneratedTopicGame(
    cardId: string,
    title: string,
    topicPrompt: string,
    questionCount: number,
    fallbackQuizId?: string
  ) {
    if (!supabaseReady) {
      setActionError("Connect the database first to host a quiz.");
      return;
    }

    setActionError(null);
    setHostingCardId(cardId);

    try {
      const response = await fetch("/api/generate-quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topicPrompt,
          count: questionCount,
          difficulty,
          includeTrueFalse: true,
          freshSeed: crypto.randomUUID(),
        }),
      });

      const data = (await response.json()) as {
        title?: string;
        description?: string;
        questions?: Array<{
          prompt: string;
          choices: string[];
          correctIndex: number;
          timerSec: number;
          pointsMultiplier?: number;
        }>;
      };

      if (!response.ok || !data.questions?.length) {
        if (fallbackQuizId) {
          const fallbackRoom = await createRoom(fallbackQuizId);
          router.push(`/host/${fallbackRoom.pin}`);
          return;
        }
        setActionError("Could not generate fresh questions right now. Try again.");
        setHostingCardId(null);
        return;
      }

      const { quiz } = await createQuizWithQuestions({
        title: title || data.title || topicPrompt.slice(0, 60),
        description: encodeTopicRunDescription(
          topicPrompt,
          difficulty,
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

      const room = await createRoom(quiz.id);
      router.push(`/host/${room.pin}`);
    } catch {
      if (fallbackQuizId) {
        try {
          const fallbackRoom = await createRoom(fallbackQuizId);
          router.push(`/host/${fallbackRoom.pin}`);
          return;
        } catch {
          // Fall through to error message below.
        }
      }
      setActionError("Could not start that topic game right now. Try again.");
      setHostingCardId(null);
    }
  }

  async function handleHostFeaturedCard(card: FeaturedQuizCard) {
    if (!supabaseReady) {
      setActionError("Connect the database first to host a quiz.");
      return;
    }

    if (card.mode === "fixed-demo" && card.fixedQuizId) {
      setActionError(null);
      setHostingCardId(card.id);
      try {
        const room = await createRoom(card.fixedQuizId);
        router.push(`/host/${room.pin}`);
      } catch {
        setActionError("Could not start that game right now. Try again.");
        setHostingCardId(null);
      }
      return;
    }

    await launchGeneratedTopicGame(
      card.id,
      card.title,
      card.topicPrompt ?? card.title,
      card.questionCount,
      card.fallbackQuizId
    );
  }

  async function handleAnyTopicSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = anyTopicInput.trim();
    if (trimmed.length < 2) {
      setActionError("Type a topic first to generate and host a game.");
      return;
    }
    await launchGeneratedTopicGame("any-topic", trimmed, trimmed, 5);
  }

  async function handleHostQuiz(quizId: string) {
    if (!supabaseReady) {
      setActionError("Connect the database first to host a quiz.");
      return;
    }
    setActionError(null);
    setHostingQuizId(quizId);
    try {
      const room = await createRoom(quizId);
      router.push(`/host/${room.pin}`);
    } catch {
      setActionError("Could not start a game for that quiz. Try again.");
      setHostingQuizId(null);
    }
  }

  async function handleDeleteQuiz(quizId: string) {
    if (!supabaseReady || deletingQuizId) return;
    setActionError(null);
    setDeletingQuizId(quizId);
    try {
      await deleteCustomQuiz(quizId);
      setQuizzes((prev) => prev.filter((quiz) => quiz.id !== quizId));
    } catch {
      setActionError("Could not delete that quiz right now. Try again.");
    } finally {
      setDeletingQuizId(null);
    }
  }

  async function handleJoinSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const digits = normalizePin(pinInput);
    if (digits.length !== 6) {
      setPinError("Enter all 6 digits of the PIN.");
      return;
    }
    if (!supabaseReady) {
      setPinError("Could not check that PIN right now. Try again.");
      return;
    }

    setPinError(null);
    setCheckingPin(true);

    try {
      const bundle = await getRoomBundleByPin(digits);
      if (!bundle) {
        setPinError(
          "No game with that PIN. Check the host's screen and try again."
        );
        setCheckingPin(false);
        return;
      }
      if (bundle.room.status === "ended") {
        setPinError("That game has already ended.");
        setCheckingPin(false);
        return;
      }
      if (bundle.room.is_locked) {
        setPinError("This room is locked by the host.");
        setCheckingPin(false);
        return;
      }
      router.push(`/join?pin=${digits}`);
    } catch {
      setPinError("Could not check that PIN right now. Try again.");
      setCheckingPin(false);
    }
  }

  const busy =
    demoLaunching ||
    hostingCardId !== null ||
    hostingQuizId !== null ||
    deletingQuizId !== null;

  const customQuizzes = quizzes.filter(
    (quiz) => !quiz.is_demo && !quiz.description?.startsWith(TOPIC_RUN_PREFIX)
  );

  return (
    <div className="pt-safe pb-safe flex min-h-[100dvh] flex-col bg-transparent text-ink">
      <StageHeader
        rightSlot={
          <Link
            href="/builder"
            className="inline-flex min-h-11 items-center justify-center rounded-[6px] border-2 border-ink bg-surface px-4 text-base font-bold text-ink transition-colors hover:bg-ink hover:text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
          >
            Create a quiz
          </Link>
        }
      />

      <main className="flex flex-1 flex-col">
        {/* Hero: Join area + playable sample question */}
        <section className="mx-auto grid w-full max-w-6xl gap-10 px-5 pt-4 pb-12 sm:px-8 sm:pt-8 sm:pb-16 lg:grid-cols-[1fr_1.05fr] lg:items-start lg:gap-12 lg:pt-12">
          {/* Dominant Join Area */}
          <div className="space-y-6">
            <h1 className="font-expanded text-[clamp(2.25rem,5.5vw,3.75rem)] leading-[1.04] tracking-[-0.02em] text-ink">
              Got a PIN?
              <br />
              Jump in.
            </h1>

            <form
              onSubmit={handleJoinSubmit}
              noValidate
              className="max-w-md space-y-4"
            >
              <div className="space-y-2">
                <label
                  htmlFor="landing-pin-input"
                  className="block text-base font-bold text-ink"
                >
                  Game PIN
                </label>
                <input
                  id="landing-pin-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={12}
                  value={formatPin(pinInput)}
                  onChange={(event) => {
                    const nextDigits = normalizePin(event.target.value);
                    setPinInput(nextDigits);
                    if (pinError) setPinError(null);
                  }}
                  aria-invalid={pinError ? "true" : "false"}
                  aria-describedby={pinError ? "landing-pin-error" : undefined}
                  className="font-expanded min-h-14 w-full rounded-[6px] border-2 border-ink bg-surface px-4 text-center text-2xl tracking-[0.14em] text-ink tabular-nums focus-visible:border-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
                />
              </div>

              {pinError ? (
                <div
                  id="landing-pin-error"
                  role="alert"
                  className="flex items-start gap-2.5 border-l-4 border-ink bg-surface px-4 py-3 text-base font-medium text-ink"
                >
                  <AlertCircle
                    className="mt-0.5 h-5 w-5 shrink-0"
                    strokeWidth={2.25}
                  />
                  <span>{pinError}</span>
                </div>
              ) : null}

              <button
                type="submit"
                disabled={checkingPin}
                className="min-h-14 w-full cursor-pointer rounded-[6px] bg-ink px-6 text-lg font-bold text-surface transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-60"
              >
                {checkingPin ? "Checking PIN..." : "Join game"}
              </button>
            </form>
          </div>

          {/* Playable local sample question */}
          <SampleQuestionPanel />
        </section>

        {/* Host Section (full-width square white block) */}
        <section className="w-full flex-1 bg-surface py-12 sm:py-16">
          <div className="mx-auto w-full max-w-6xl space-y-12 px-5 sm:px-8">
            <div className="space-y-8">
              <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
                <div className="space-y-2">
                  <h2 className="font-expanded text-3xl leading-tight text-ink sm:text-4xl">
                    Host a quiz
                  </h2>
                  <p className="max-w-xl text-base text-ink/80">
                    Pick a topic for fresh questions every game, or build your own.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href="/builder"
                    className="inline-flex min-h-12 items-center justify-center rounded-[6px] bg-ink px-5 text-base font-bold text-surface transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
                  >
                    Create a quiz
                  </Link>

                  <button
                    type="button"
                    onClick={handleStartDemo}
                    disabled={busy}
                    className="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-[6px] border-2 border-ink bg-surface px-5 text-base font-bold text-ink transition-colors hover:bg-ink hover:text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {demoLaunching ? "Starting demo..." : "Try a demo game"}
                  </button>
                </div>
              </div>

              {/* Difficulty selector for live-generated topic games */}
              <fieldset className="flex flex-wrap items-center gap-3 border-t-2 border-b-2 border-ink/10 py-4">
                <legend className="sr-only">Topic difficulty</legend>
                <span className="text-base font-bold text-ink">
                  Topic difficulty
                </span>
                <div className="flex flex-wrap gap-2">
                  {DIFFICULTY_OPTIONS.map((option) => {
                    const selected = difficulty === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={selected}
                        disabled={busy}
                        onClick={() => setDifficulty(option.id)}
                        className={`min-h-11 cursor-pointer rounded-[6px] border-2 px-4 text-base font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-60 ${
                          selected
                            ? "border-blue bg-blue text-surface"
                            : "border-ink/25 bg-surface text-ink hover:border-ink"
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              {actionError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 border-l-4 border-ink bg-bg px-4 py-3 text-base font-medium text-ink"
                >
                  <AlertCircle
                    className="mt-0.5 h-5 w-5 shrink-0"
                    strokeWidth={2.25}
                  />
                  <span>{actionError}</span>
                </div>
              ) : null}

              {/* Featured Quiz Containers — Why hire Khaled? first, 4 live topics, + Any topic */}
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {FEATURED_QUIZ_CARDS.map((card) => {
                  const isLaunchingCard = hostingCardId === card.id;
                  const isFixedDemo = card.mode === "fixed-demo";

                  return (
                    <article
                      key={card.id}
                      className="flex flex-col overflow-hidden border-2 border-ink bg-surface"
                    >
                      <div className="relative aspect-[16/9] w-full overflow-hidden border-b-2 border-ink bg-bg-start">
                        <Image
                          src={card.coverSrc}
                          alt={card.coverAlt}
                          fill
                          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                          className="object-cover"
                          priority={isFixedDemo}
                        />
                      </div>

                      <div className="flex flex-1 flex-col justify-between gap-5 p-5">
                        <div className="space-y-2">
                          <h3 className="font-expanded text-xl leading-snug text-ink">
                            {card.title}
                          </h3>
                          <p className="text-base leading-relaxed text-ink/75">
                            {card.subtitle}
                          </p>
                        </div>

                        <div className="space-y-3">
                          <p className="text-base font-medium text-ink/70 tabular-nums">
                            {card.questionCount} questions ·{" "}
                            {isFixedDemo ? "Featured demo" : "Fresh every game"}
                          </p>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleHostFeaturedCard(card)}
                            className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center rounded-[6px] bg-ink px-5 text-base font-bold text-surface transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {isLaunchingCard
                              ? isFixedDemo
                                ? "Starting..."
                                : "Generating questions..."
                              : "Host"}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}

                {/* 6th Card: Instant Any Topic Generator */}
                <article className="flex flex-col justify-between overflow-hidden border-2 border-ink bg-bg/35 p-5">
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-ink">
                      <Sparkles className="h-5 w-5 shrink-0" strokeWidth={2.25} />
                      <h3 className="font-expanded text-xl leading-snug">
                        Any topic
                      </h3>
                    </div>

                    <p className="text-base leading-relaxed text-ink/80">
                      Type anything you want to play. Five fresh questions, including a 2× finale.
                    </p>

                    <div className="flex flex-wrap gap-2">
                      {ANY_TOPIC_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setAnyTopicInput(preset);
                            if (actionError) setActionError(null);
                          }}
                          className="min-h-10 cursor-pointer rounded-[6px] border-2 border-ink/30 bg-surface px-3 text-base font-bold text-ink transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <form
                    onSubmit={handleAnyTopicSubmit}
                    noValidate
                    className="mt-5 space-y-3"
                  >
                    <div className="space-y-1.5">
                      <label
                        htmlFor="any-topic-input"
                        className="block text-base font-bold text-ink"
                      >
                        Your topic
                      </label>
                      <input
                        id="any-topic-input"
                        type="text"
                        maxLength={120}
                        value={anyTopicInput}
                        onChange={(event) => {
                          setAnyTopicInput(event.target.value);
                          if (actionError) setActionError(null);
                        }}
                        className="min-h-12 w-full rounded-[6px] border-2 border-ink bg-surface px-3.5 text-base font-medium text-ink focus-visible:border-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center rounded-[6px] bg-ink px-5 text-base font-bold text-surface transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {hostingCardId === "any-topic"
                        ? "Generating questions..."
                        : "Generate & host"}
                    </button>
                  </form>
                </article>
              </div>
            </div>

            {/* User-Created Quizzes */}
            <div className="space-y-5 border-t-2 border-ink/15 pt-10">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h3 className="font-expanded text-2xl text-ink">Your quizzes</h3>
                {!quizzesLoading && !quizzesError && supabaseReady ? (
                  <span className="text-base text-ink/70 tabular-nums">
                    {customQuizzes.length}{" "}
                    {customQuizzes.length === 1 ? "saved" : "saved"}
                  </span>
                ) : null}
              </div>

              {!supabaseReady ? (
                <p className="text-base text-ink/75">
                  Connect your database to load saved quizzes and start games.
                </p>
              ) : quizzesLoading ? (
                <div className="divide-y-2 divide-ink/10 border-t-2 border-b-2 border-ink/15">
                  {[0, 1].map((row) => (
                    <div
                      key={row}
                      className="flex items-center justify-between py-5"
                    >
                      <div className="h-6 w-56 bg-bg/50" />
                      <div className="h-12 w-24 rounded-[6px] bg-bg/50" />
                    </div>
                  ))}
                </div>
              ) : quizzesError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 border-l-4 border-ink bg-bg px-4 py-3 text-base font-medium text-ink"
                >
                  <AlertCircle
                    className="mt-0.5 h-5 w-5 shrink-0"
                    strokeWidth={2.25}
                  />
                  <span>{quizzesError}</span>
                </div>
              ) : customQuizzes.length === 0 ? (
                <p className="text-base text-ink/75">
                  No custom quizzes yet. Create your first one above.
                </p>
              ) : (
                <ul className="divide-y-2 divide-ink/15 border-t-2 border-b-2 border-ink/15">
                  {customQuizzes.map((quiz) => {
                    const isHosting = hostingQuizId === quiz.id;
                    return (
                      <li
                        key={quiz.id}
                        className="flex flex-col justify-between gap-4 py-5 sm:flex-row sm:items-center sm:gap-6"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <h4 className="text-xl font-bold leading-snug text-ink">
                            {quiz.title}
                          </h4>
                          <p className="text-base text-ink/75 tabular-nums">
                            {quiz.questionCount}{" "}
                            {quiz.questionCount === 1
                              ? "question"
                              : "questions"}
                          </p>
                        </div>

                        <div className="flex flex-wrap shrink-0 items-center gap-3">
                          <Link
                            href={`/builder?edit=${quiz.id}`}
                            aria-label={`Edit ${quiz.title}`}
                            className="inline-flex min-h-12 items-center justify-center rounded-[6px] border-2 border-ink bg-surface px-4 text-base font-bold text-ink transition-colors hover:bg-ink hover:text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
                          >
                            Edit
                          </Link>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeleteQuiz(quiz.id)}
                            aria-label={`Delete ${quiz.title}`}
                            className="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-[6px] border-2 border-ink/25 bg-surface px-4 text-base font-bold text-ink transition-colors hover:border-red hover:bg-red hover:text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {deletingQuizId === quiz.id
                              ? "Deleting..."
                              : "Delete"}
                          </button>

                          <button
                            type="button"
                            disabled={busy || quiz.questionCount === 0}
                            onClick={() => handleHostQuiz(quiz.id)}
                            className="inline-flex min-h-12 shrink-0 cursor-pointer items-center justify-center rounded-[6px] bg-ink px-6 text-base font-bold text-surface transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {isHosting ? "Starting..." : "Host"}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
