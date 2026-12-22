"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Loader2,
  Play,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { StageHeader } from "@/components/stage-header";
import { createQuizWithQuestions, createRoom } from "@/lib/quizmo/api";
import type { ChoiceTuple } from "@/lib/supabase/types";

interface DraftQuestion {
  id: string;
  prompt: string;
  choices: ChoiceTuple;
  correctIndex: number;
  timerSec: number;
}

const CHOICE_LABELS = ["A", "B", "C", "D"] as const;
const TIMER_PRESETS = [10, 15, 20, 30, 45, 60] as const;

function createEmptyQuestion(): DraftQuestion {
  return {
    id: crypto.randomUUID(),
    prompt: "",
    choices: ["", "", "", ""],
    correctIndex: 0,
    timerSec: 20,
  };
}

export function QuizBuilder() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [questions, setQuestions] = useState<DraftQuestion[]>(() => [
    {
      id: "initial-q-1",
      prompt: "",
      choices: ["", "", "", ""],
      correctIndex: 0,
      timerSec: 20,
    },
  ]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [savingMode, setSavingMode] = useState<"save" | "launch" | null>(null);
  const [savedQuiz, setSavedQuiz] = useState<{ id: string; title: string } | null>(
    null
  );
  const [launchingSaved, setLaunchingSaved] = useState(false);

  const safeActiveIndex = Math.min(activeIndex, Math.max(0, questions.length - 1));
  const activeQuestion = questions[safeActiveIndex];

  function updateActiveQuestion(updater: (current: DraftQuestion) => DraftQuestion) {
    setQuestions((prev) =>
      prev.map((question, index) =>
        index === safeActiveIndex ? updater(question) : question
      )
    );
    if (savedQuiz) setSavedQuiz(null);
  }

  function handleAddQuestion() {
    const next = createEmptyQuestion();
    setQuestions((prev) => {
      const updated = [...prev, next];
      setActiveIndex(updated.length - 1);
      return updated;
    });
    setError(null);
    if (savedQuiz) setSavedQuiz(null);
  }

  function handleMoveQuestion(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= questions.length) return;
    setQuestions((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIndex, 0, moved);
      return copy;
    });
    setActiveIndex(targetIndex);
    if (savedQuiz) setSavedQuiz(null);
  }

  function handleDeleteQuestion(index: number) {
    if (questions.length <= 1) return;
    setQuestions((prev) => prev.filter((_, itemIndex) => itemIndex !== index));
    setActiveIndex((prev) => {
      if (prev > index) return prev - 1;
      if (prev === index) return Math.max(0, index - 1);
      return prev;
    });
    if (savedQuiz) setSavedQuiz(null);
  }

  function validateQuiz(): string | null {
    if (!title.trim()) {
      return "Add a quiz title before saving.";
    }
    for (let i = 0; i < questions.length; i += 1) {
      const q = questions[i];
      if (!q.prompt.trim()) {
        setActiveIndex(i);
        return `Question ${String(i + 1).padStart(2, "0")} needs a prompt.`;
      }
      const emptyChoiceIndex = q.choices.findIndex((choice) => !choice.trim());
      if (emptyChoiceIndex !== -1) {
        setActiveIndex(i);
        return `Question ${String(i + 1).padStart(2, "0")} is missing choice ${CHOICE_LABELS[emptyChoiceIndex]}.`;
      }
    }
    return null;
  }

  async function handlePersist(mode: "save" | "launch") {
    const validationError = validateQuiz();
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    setSavingMode(mode);

    try {
      const { quiz } = await createQuizWithQuestions({
        title,
        description,
        questions: questions.map((q) => ({
          prompt: q.prompt,
          choices: q.choices,
          correctIndex: q.correctIndex,
          timerSec: q.timerSec,
        })),
      });

      if (mode === "launch") {
        const room = await createRoom(quiz.id);
        router.push(`/host/${room.pin}`);
        return;
      }

      setSavedQuiz({ id: quiz.id, title: quiz.title });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not save quiz.");
    } finally {
      if (mode === "save") {
        setSavingMode(null);
      } else {
        setSavingMode(null);
      }
    }
  }

  async function handleLaunchSaved() {
    if (!savedQuiz) return;
    setError(null);
    setLaunchingSaved(true);
    try {
      const room = await createRoom(savedQuiz.id);
      router.push(`/host/${room.pin}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to launch live room.");
      setLaunchingSaved(false);
    }
  }

  const busy = savingMode !== null || launchingSaved;

  return (
    <div className="pt-safe pb-safe flex min-h-[100dvh] flex-col bg-canvas">
      <StageHeader
        maxWidthClass="max-w-6xl"
        rightSlot={
          <Link
            href="/"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-sm)] border border-hairline bg-surface px-3 text-xs font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Back</span>
          </Link>
        }
      />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-5 py-6 sm:px-8 sm:py-8">
        {/* Top Builder Control Bar */}
        <section className="rounded-[var(--radius-lg)] border border-hairline bg-surface p-5">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="grid flex-1 gap-4 sm:grid-cols-[1.3fr_1fr]">
              <div className="space-y-1.5">
                <label
                  htmlFor="quiz-title"
                  className="block text-xs font-medium text-ink-secondary"
                >
                  Quiz title
                </label>
                <input
                  id="quiz-title"
                  type="text"
                  maxLength={140}
                  value={title}
                  onChange={(event) => {
                    setTitle(event.target.value);
                    if (savedQuiz) setSavedQuiz(null);
                  }}
                  placeholder="Design Systems Warmup"
                  className="min-h-12 w-full rounded-[var(--radius-md)] border border-border-strong bg-inset px-4 font-display text-base font-medium text-ink-primary placeholder:text-ink-muted focus-visible:border-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime/40"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="quiz-description"
                  className="block text-xs font-medium text-ink-secondary"
                >
                  Description <span className="text-ink-muted">(optional)</span>
                </label>
                <input
                  id="quiz-description"
                  type="text"
                  maxLength={240}
                  value={description}
                  onChange={(event) => {
                    setDescription(event.target.value);
                    if (savedQuiz) setSavedQuiz(null);
                  }}
                  placeholder="Quick team check before the sprint review"
                  className="min-h-12 w-full rounded-[var(--radius-md)] border border-hairline bg-inset px-4 text-sm text-ink-primary placeholder:text-ink-muted focus-visible:border-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime/40"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row lg:shrink-0">
              <button
                type="button"
                disabled={busy}
                onClick={() => handlePersist("save")}
                className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] border border-border-strong bg-elevated px-4 text-sm font-medium text-ink-primary transition-colors hover:border-lime hover:text-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-60"
              >
                {savingMode === "save" ? (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                ) : (
                  <Save className="h-4 w-4" strokeWidth={1.75} />
                )}
                <span>{savingMode === "save" ? "Saving…" : "Save quiz"}</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => handlePersist("launch")}
                className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] bg-lime px-5 text-sm font-medium text-lime-ink transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-60"
              >
                {savingMode === "launch" ? (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                ) : (
                  <Play className="h-4 w-4" strokeWidth={2} />
                )}
                <span>
                  {savingMode === "launch" ? "Launching…" : "Save & launch room"}
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* Feedback banners */}
        {error ? (
          <div
            role="alert"
            className="rounded-[var(--radius-md)] border border-error/30 bg-error-soft px-4 py-3 text-sm text-error"
          >
            {error}
          </div>
        ) : null}

        {savedQuiz ? (
          <div className="flex flex-col justify-between gap-3 rounded-[var(--radius-md)] border border-lime/40 bg-lime-soft px-4 py-3.5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2.5 text-sm text-ink-primary">
              <Check className="h-4 w-4 shrink-0 text-lime" strokeWidth={2.25} />
              <span>
                Saved <strong className="font-medium">{savedQuiz.title}</strong> to
                your deck.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/"
                className="inline-flex min-h-10 items-center rounded-[var(--radius-sm)] border border-border-strong bg-surface px-3.5 text-xs font-medium text-ink-primary transition-colors hover:bg-elevated"
              >
                Back to home
              </Link>
              <button
                type="button"
                disabled={launchingSaved}
                onClick={handleLaunchSaved}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-[var(--radius-sm)] bg-lime px-3.5 text-xs font-medium text-lime-ink transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {launchingSaved ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
                ) : (
                  <Play className="h-3.5 w-3.5" strokeWidth={2} />
                )}
                <span>Launch live room</span>
              </button>
            </div>
          </div>
        ) : null}

        {/* Builder Workspace: Rail + Active Editor */}
        <div className="grid flex-1 gap-6 lg:grid-cols-[260px_1fr] lg:items-start">
          {/* Question Rail */}
          <aside className="space-y-3 rounded-[var(--radius-lg)] border border-hairline bg-surface p-4">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-medium text-ink-secondary">
                Questions
              </span>
              <span className="font-mono text-xs text-ink-muted tabular-nums">
                {String(questions.length).padStart(2, "0")}
              </span>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-x-visible lg:pb-0">
              {questions.map((question, index) => {
                const isActive = index === safeActiveIndex;
                const label = question.prompt.trim() || "Untitled question";
                return (
                  <div
                    key={question.id}
                    className={`group flex min-w-[180px] shrink-0 items-center gap-2 rounded-[var(--radius-md)] border p-2 transition-colors lg:min-w-0 ${
                      isActive
                        ? "border-lime bg-lime-soft"
                        : "border-hairline bg-inset hover:border-border-strong"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveIndex(index)}
                      className="flex min-h-10 min-w-0 flex-1 cursor-pointer items-start gap-2.5 text-left focus-visible:outline-none"
                    >
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          isActive ? "text-lime" : "text-ink-muted"
                        }`}
                      >
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium text-ink-primary">
                          {label}
                        </span>
                        <span className="mt-0.5 block font-mono text-[11px] text-ink-muted tabular-nums">
                          {question.timerSec}s
                        </span>
                      </span>
                    </button>

                    <div className="hidden items-center gap-0.5 lg:flex">
                      <button
                        type="button"
                        aria-label={`Move question ${index + 1} up`}
                        disabled={index === 0}
                        onClick={() => handleMoveQuestion(index, -1)}
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] text-ink-muted transition-colors hover:bg-elevated hover:text-ink-primary disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move question ${index + 1} down`}
                        disabled={index === questions.length - 1}
                        onClick={() => handleMoveQuestion(index, 1)}
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] text-ink-muted transition-colors hover:bg-elevated hover:text-ink-primary disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete question ${index + 1}`}
                        disabled={questions.length <= 1}
                        onClick={() => handleDeleteQuestion(index)}
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] text-ink-muted transition-colors hover:bg-error-soft hover:text-error disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleAddQuestion}
              className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] border border-dashed border-border-strong bg-transparent px-3 text-sm font-medium text-ink-secondary transition-colors hover:border-lime hover:text-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              <span>Add question</span>
            </button>
          </aside>

          {/* Active Question Editor */}
          {activeQuestion ? (
            <section className="space-y-6 rounded-[var(--radius-lg)] border border-hairline bg-surface p-5 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-4">
                <div className="flex items-center gap-2.5">
                  <span className="rounded-full bg-lime-soft px-2.5 py-1 font-mono text-xs font-semibold text-lime tabular-nums">
                    Q{String(safeActiveIndex + 1).padStart(2, "0")}
                  </span>
                  <span className="text-sm text-ink-secondary">
                    Question editor
                  </span>
                </div>

                {/* Mobile reorder/delete controls */}
                <div className="flex items-center gap-1 lg:hidden">
                  <button
                    type="button"
                    aria-label="Move question up"
                    disabled={safeActiveIndex === 0}
                    onClick={() => handleMoveQuestion(safeActiveIndex, -1)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-sm)] border border-hairline bg-inset text-ink-secondary disabled:opacity-30"
                  >
                    <ArrowUp className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    aria-label="Move question down"
                    disabled={safeActiveIndex === questions.length - 1}
                    onClick={() => handleMoveQuestion(safeActiveIndex, 1)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-sm)] border border-hairline bg-inset text-ink-secondary disabled:opacity-30"
                  >
                    <ArrowDown className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete question"
                    disabled={questions.length <= 1}
                    onClick={() => handleDeleteQuestion(safeActiveIndex)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-sm)] border border-hairline bg-inset text-ink-secondary hover:text-error disabled:opacity-30"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                </div>
              </div>

              {/* Prompt */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="question-prompt"
                    className="text-sm font-medium text-ink-primary"
                  >
                    Prompt
                  </label>
                  <span className="font-mono text-xs text-ink-muted tabular-nums">
                    {activeQuestion.prompt.length}/280
                  </span>
                </div>
                <textarea
                  id="question-prompt"
                  rows={3}
                  maxLength={280}
                  value={activeQuestion.prompt}
                  onChange={(event) => {
                    const value = event.target.value;
                    updateActiveQuestion((current) => ({ ...current, prompt: value }));
                  }}
                  placeholder="Which CSS unit adapts directly to mobile browser viewport chrome?"
                  className="w-full resize-none rounded-[var(--radius-md)] border border-border-strong bg-inset px-4 py-3 font-display text-lg font-medium leading-snug text-ink-primary placeholder:text-ink-muted focus-visible:border-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime/40"
                />
              </div>

              {/* Timer presets */}
              <div className="space-y-2.5">
                <span className="block text-sm font-medium text-ink-primary">
                  Countdown timer
                </span>
                <div className="flex flex-wrap gap-2">
                  {TIMER_PRESETS.map((seconds) => {
                    const selected = activeQuestion.timerSec === seconds;
                    return (
                      <button
                        key={seconds}
                        type="button"
                        onClick={() =>
                          updateActiveQuestion((current) => ({
                            ...current,
                            timerSec: seconds,
                          }))
                        }
                        className={`min-h-11 min-w-[60px] cursor-pointer rounded-[var(--radius-md)] border px-3.5 font-mono text-sm font-medium transition-colors tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime ${
                          selected
                            ? "border-lime bg-lime-soft text-lime"
                            : "border-hairline bg-inset text-ink-secondary hover:border-border-strong hover:text-ink-primary"
                        }`}
                      >
                        {seconds}s
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4 Choices */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium text-ink-primary">
                    Answer choices
                  </span>
                  <span className="text-xs text-ink-muted">
                    Select the letter marking the correct answer
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {CHOICE_LABELS.map((letter, choiceIndex) => {
                    const isCorrect = activeQuestion.correctIndex === choiceIndex;
                    return (
                      <div
                        key={letter}
                        className={`flex items-center gap-2.5 rounded-[var(--radius-md)] border p-2 transition-colors ${
                          isCorrect
                            ? "border-lime bg-lime-soft/60"
                            : "border-hairline bg-inset"
                        }`}
                      >
                        <button
                          type="button"
                          aria-label={`Mark choice ${letter} as correct`}
                          aria-pressed={isCorrect}
                          onClick={() =>
                            updateActiveQuestion((current) => ({
                              ...current,
                              correctIndex: choiceIndex,
                            }))
                          }
                          className={`inline-flex min-h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border font-mono text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime ${
                            isCorrect
                              ? "border-lime bg-lime text-lime-ink"
                              : "border-border-strong bg-surface text-ink-secondary hover:border-lime hover:text-lime"
                          }`}
                        >
                          {isCorrect ? (
                            <Check className="h-4 w-4" strokeWidth={2.5} />
                          ) : (
                            letter
                          )}
                        </button>

                        <input
                          type="text"
                          maxLength={120}
                          aria-label={`Choice ${letter} text`}
                          value={activeQuestion.choices[choiceIndex]}
                          onChange={(event) => {
                            const value = event.target.value;
                            updateActiveQuestion((current) => {
                              const nextChoices = [...current.choices] as ChoiceTuple;
                              nextChoices[choiceIndex] = value;
                              return { ...current, choices: nextChoices };
                            });
                          }}
                          placeholder={`Option ${letter}`}
                          className="min-h-12 min-w-0 flex-1 bg-transparent px-2 text-sm text-ink-primary placeholder:text-ink-muted focus-visible:outline-none"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          ) : null}
        </div>
      </main>
    </div>
  );
}
