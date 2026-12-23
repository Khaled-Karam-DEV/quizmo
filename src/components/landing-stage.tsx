"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { SampleQuestionPanel } from "@/components/sample-question-panel";
import { StageHeader } from "@/components/stage-header";
import {
  createRoom,
  deleteCustomQuiz,
  getRoomBundleByPin,
  launchInstantDemoRoom,
  listQuizzesWithCounts,
  type QuizSummary,
} from "@/lib/quizmo/api";
import { formatPin, normalizePin } from "@/lib/quizmo/session";

interface LandingStageProps {
  supabaseReady: boolean;
}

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
          setQuizzesError("Could not load your quizzes right now. Refresh and try again.");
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
        setPinError("No game with that PIN. Check the host's screen and try again.");
        setCheckingPin(false);
        return;
      }
      if (bundle.room.status === "ended") {
        setPinError("That game has already ended.");
        setCheckingPin(false);
        return;
      }
      router.push(`/join?pin=${digits}`);
    } catch {
      setPinError("Could not check that PIN right now. Try again.");
      setCheckingPin(false);
    }
  }

  const busy = demoLaunching || hostingQuizId !== null || deletingQuizId !== null;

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

            <form onSubmit={handleJoinSubmit} noValidate className="max-w-md space-y-4">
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
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2.25} />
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
          <div className="mx-auto w-full max-w-6xl space-y-8 px-5 sm:px-8">
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div className="space-y-2">
                <h2 className="font-expanded text-3xl leading-tight text-ink sm:text-4xl">
                  Host a quiz
                </h2>
                <p className="max-w-xl text-base text-ink/80">
                  Pick a quiz, share the PIN, and everyone plays on their phone.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-5">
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

            {actionError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 border-l-4 border-ink bg-bg px-4 py-3 text-base font-medium text-ink"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2.25} />
                <span>{actionError}</span>
              </div>
            ) : null}

            {!supabaseReady ? (
              <p className="border-t-2 border-ink/15 pt-6 text-base text-ink">
                Connect your database to load quizzes and start games.
              </p>
            ) : quizzesLoading ? (
              <div className="divide-y-2 divide-ink/10 border-t-2 border-b-2 border-ink/15">
                {[0, 1, 2].map((row) => (
                  <div key={row} className="flex items-center justify-between py-5">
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
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2.25} />
                <span>{quizzesError}</span>
              </div>
            ) : quizzes.length === 0 ? (
              <div className="border-t-2 border-ink/15 pt-8">
                <p className="text-lg font-medium text-ink">
                  No quizzes yet. Create your first one.
                </p>
              </div>
            ) : (
              <ul className="divide-y-2 divide-ink/15 border-t-2 border-b-2 border-ink/15">
                {quizzes.map((quiz) => {
                  const isHosting = hostingQuizId === quiz.id;
                  return (
                    <li
                      key={quiz.id}
                      className="flex flex-col justify-between gap-4 py-5 sm:flex-row sm:items-center sm:gap-6"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <h3 className="text-xl font-bold leading-snug text-ink">
                          {quiz.title}
                        </h3>
                        <p className="text-base text-ink/75 tabular-nums">
                          {quiz.questionCount}{" "}
                          {quiz.questionCount === 1 ? "question" : "questions"}
                          {quiz.is_demo ? " · Sample" : ""}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        {!quiz.is_demo ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeleteQuiz(quiz.id)}
                            aria-label={`Delete ${quiz.title}`}
                            className="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-[6px] border-2 border-ink/25 bg-surface px-4 text-base font-bold text-ink transition-colors hover:border-red hover:bg-red hover:text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {deletingQuizId === quiz.id ? "Deleting..." : "Delete"}
                          </button>
                        ) : null}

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
        </section>
      </main>
    </div>
  );
}
