"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Loader2,
  Play,
  Plus,
  Radio,
} from "lucide-react";
import { StageHeader } from "@/components/stage-header";
import {
  createRoom,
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
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [quizzesLoading, setQuizzesLoading] = useState(supabaseReady);
  const [quizzesError, setQuizzesError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [demoLaunching, setDemoLaunching] = useState(false);
  const [hostingQuizId, setHostingQuizId] = useState<string | null>(null);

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
      .catch((err: unknown) => {
        if (active) {
          setQuizzesError(
            err instanceof Error ? err.message : "Could not load quizzes."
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

  async function handleStartDemo() {
    if (!supabaseReady) {
      setActionError("Connect Supabase environment variables to launch a demo room.");
      return;
    }
    setActionError(null);
    setDemoLaunching(true);
    try {
      const room = await launchInstantDemoRoom();
      router.push(`/host/${room.pin}?demo=1`);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : "Failed to launch demo room."
      );
      setDemoLaunching(false);
    }
  }

  async function handleHostQuiz(quizId: string) {
    if (!supabaseReady) {
      setActionError("Connect Supabase environment variables to host a room.");
      return;
    }
    setActionError(null);
    setHostingQuizId(quizId);
    try {
      const room = await createRoom(quizId);
      router.push(`/host/${room.pin}`);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : "Failed to create live room."
      );
      setHostingQuizId(null);
    }
  }

  function handleJoinSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const digits = normalizePin(pinInput);
    if (digits.length !== 6) {
      setPinError("Enter all 6 digits of the room PIN.");
      return;
    }
    setPinError(null);
    router.push(`/join?pin=${digits}`);
  }

  const busy = demoLaunching || hostingQuizId !== null;

  return (
    <div className="pt-safe pb-safe flex min-h-[100dvh] flex-col bg-canvas">
      <StageHeader
        rightSlot={
          <div className="flex items-center gap-2 rounded-full border border-hairline bg-surface px-3 py-1.5 font-mono text-xs text-ink-secondary tabular-nums">
            <Radio
              className={`h-3.5 w-3.5 ${
                supabaseReady ? "text-lime" : "text-ink-muted"
              }`}
              strokeWidth={1.75}
            />
            <span className="hidden sm:inline">
              {supabaseReady ? "Live backend" : "Backend offline"}
            </span>
          </div>
        }
      />

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-12 px-5 py-8 sm:px-8 sm:py-12">
        {/* Hero Stage */}
        <section className="grid gap-8 lg:grid-cols-[1.25fr_0.9fr] lg:items-center lg:gap-10">
          <div className="space-y-6">
            <h1 className="font-display text-[clamp(2rem,5vw,3.5rem)] leading-[1.08] font-semibold tracking-[-0.025em] text-ink-primary">
              Live rounds for the room, built to read in a palm.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-ink-secondary sm:text-lg">
              Launch timed trivia with a 6-digit room PIN. Players join by
              nickname on their phones with zero sign-up and stay locked to a
              shared countdown.
            </p>

            <div className="flex flex-col gap-3 pt-1 sm:flex-row">
              <button
                type="button"
                onClick={handleStartDemo}
                disabled={busy}
                className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] bg-lime px-5 font-medium text-lime-ink transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:cursor-not-allowed disabled:opacity-60"
              >
                {demoLaunching ? (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                ) : (
                  <Play className="h-4 w-4" strokeWidth={2} />
                )}
                <span>{demoLaunching ? "Launching demo…" : "Start instant demo"}</span>
              </button>

              <Link
                href="/builder"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-md)] border border-border-strong bg-surface px-5 font-medium text-ink-primary transition-colors hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
              >
                <Plus className="h-4 w-4 text-ink-secondary" strokeWidth={1.75} />
                <span>Build a quiz</span>
              </Link>
            </div>

            {actionError ? (
              <p
                role="alert"
                className="rounded-[var(--radius-sm)] border border-error/30 bg-error-soft px-3.5 py-2.5 text-sm text-error"
              >
                {actionError}
              </p>
            ) : null}
          </div>

          {/* Join a live room card */}
          <div className="rounded-[var(--radius-lg)] border border-hairline bg-surface p-6">
            <div className="flex items-center justify-between border-b border-hairline pb-4">
              <span className="text-sm font-medium text-ink-primary">
                Join a live room
              </span>
              <span className="font-mono text-xs text-ink-muted tabular-nums">
                6-digit PIN
              </span>
            </div>

            <form onSubmit={handleJoinSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="landing-pin-input" className="sr-only">
                  6-digit room PIN
                </label>
                <input
                  id="landing-pin-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={7}
                  value={formatPin(pinInput)}
                  onChange={(event) => {
                    const nextDigits = normalizePin(event.target.value);
                    setPinInput(nextDigits);
                    if (pinError && nextDigits.length === 6) {
                      setPinError(null);
                    }
                  }}
                  placeholder="482 910"
                  aria-invalid={pinError ? "true" : "false"}
                  className="min-h-14 w-full rounded-[var(--radius-md)] border border-border-strong bg-inset px-4 text-center font-mono text-2xl font-semibold tracking-[0.18em] text-ink-primary placeholder:text-ink-muted/60 focus-visible:border-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime/40 tabular-nums"
                />
              </div>

              {pinError ? (
                <p role="alert" className="text-xs text-error">
                  {pinError}
                </p>
              ) : null}

              <button
                type="submit"
                className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] border border-border-strong bg-elevated px-5 font-medium text-ink-primary transition-colors hover:border-lime hover:text-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
              >
                <span>Join room</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </form>

            <p className="mt-4 text-center text-xs text-ink-muted">
              No account needed. Enter the PIN shown on the host screen.
            </p>
          </div>
        </section>

        {/* Ready to host deck */}
        <section className="space-y-4 border-t border-hairline pt-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold tracking-tight text-ink-primary">
                Ready to host
              </h2>
              <p className="mt-1 text-sm text-ink-secondary">
                Launch a fresh room PIN from the seeded deck or a quiz you built.
              </p>
            </div>
            <Link
              href="/builder"
              className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-ink-secondary transition-colors hover:text-lime"
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              <span>New quiz</span>
            </Link>
          </div>

          {!supabaseReady ? (
            <div className="rounded-[var(--radius-md)] border border-hairline bg-surface p-5 text-sm text-ink-secondary">
              Configure <span className="font-mono text-ink-primary">NEXT_PUBLIC_SUPABASE_URL</span>{" "}
              and <span className="font-mono text-ink-primary">NEXT_PUBLIC_SUPABASE_ANON_KEY</span>{" "}
              to load quizzes and launch rooms.
            </div>
          ) : quizzesLoading ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {[0, 1].map((skeleton) => (
                <div
                  key={skeleton}
                  className="h-32 animate-pulse rounded-[var(--radius-lg)] border border-hairline bg-surface"
                />
              ))}
            </div>
          ) : quizzesError ? (
            <div className="rounded-[var(--radius-md)] border border-error/30 bg-error-soft p-4 text-sm text-error">
              {quizzesError}
            </div>
          ) : quizzes.length === 0 ? (
            <div className="rounded-[var(--radius-md)] border border-hairline bg-surface p-6 text-center">
              <p className="text-sm text-ink-secondary">
                No quizzes found yet. Build your first round in under a minute.
              </p>
              <Link
                href="/builder"
                className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] bg-lime px-4 text-sm font-medium text-lime-ink"
              >
                <Plus className="h-4 w-4" strokeWidth={2} />
                <span>Build a quiz</span>
              </Link>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {quizzes.map((quiz) => {
                const isHosting = hostingQuizId === quiz.id;
                return (
                  <article
                    key={quiz.id}
                    className="flex flex-col justify-between gap-4 rounded-[var(--radius-lg)] border border-hairline bg-surface p-5"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="font-display text-lg font-semibold leading-snug text-ink-primary">
                          {quiz.title}
                        </h3>
                        {quiz.is_demo ? (
                          <span className="shrink-0 rounded-full bg-lime-soft px-2.5 py-1 font-mono text-xs font-medium text-lime">
                            Demo
                          </span>
                        ) : null}
                      </div>
                      {quiz.description ? (
                        <p className="line-clamp-2 text-sm text-ink-secondary">
                          {quiz.description}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between gap-3 border-t border-hairline pt-4">
                      <span className="font-mono text-xs text-ink-muted tabular-nums">
                        {quiz.questionCount}{" "}
                        {quiz.questionCount === 1 ? "question" : "questions"}
                      </span>

                      <button
                        type="button"
                        disabled={busy || quiz.questionCount === 0}
                        onClick={() => handleHostQuiz(quiz.id)}
                        className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] border border-border-strong bg-elevated px-4 text-sm font-medium text-ink-primary transition-colors hover:border-lime hover:text-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isHosting ? (
                          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                        ) : (
                          <Play className="h-3.5 w-3.5" strokeWidth={2} />
                        )}
                        <span>{isHosting ? "Launching…" : "Host live"}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <footer className="mt-auto border-t border-hairline">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-4 text-xs text-ink-muted sm:px-8">
          <span>Quizmo · Live Stage Edition</span>
          <span className="font-mono tabular-nums">Next.js · Tailwind · Supabase</span>
        </div>
      </footer>
    </div>
  );
}
