"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Check, GripVertical } from "lucide-react";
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
const QUESTION_COUNTS = [3, 5, 8] as const;
const QUICK_TOPICS = ["World food", "Space", "Cinema", "History"] as const;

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
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingMode, setSavingMode] = useState<"save" | "launch" | null>(null);
  const [savedQuiz, setSavedQuiz] = useState<{ id: string; title: string } | null>(
    null
  );
  const [launchingSaved, setLaunchingSaved] = useState(false);

  const [topic, setTopic] = useState("");
  const [generateCount, setGenerateCount] = useState<number>(5);
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [generateNotice, setGenerateNotice] = useState<string | null>(null);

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

  function handleReorderQuestion(fromIndex: number, toIndex: number) {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= questions.length ||
      toIndex >= questions.length
    ) {
      return;
    }

    setQuestions((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, moved);
      return copy;
    });

    setActiveIndex((current) => {
      if (current === fromIndex) return toIndex;
      if (fromIndex < current && toIndex >= current) return current - 1;
      if (fromIndex > current && toIndex <= current) return current + 1;
      return current;
    });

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
        return `Question ${i + 1} needs a question.`;
      }
      const emptyChoiceIndex = q.choices.findIndex((choice) => !choice.trim());
      if (emptyChoiceIndex !== -1) {
        setActiveIndex(i);
        return `Question ${i + 1} is missing answer ${CHOICE_LABELS[emptyChoiceIndex]}.`;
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
    } catch {
      setError("Could not save this quiz right now. Try again.");
    } finally {
      setSavingMode(null);
    }
  }

  async function handleLaunchSaved() {
    if (!savedQuiz) return;
    setError(null);
    setLaunchingSaved(true);
    try {
      const room = await createRoom(savedQuiz.id);
      router.push(`/host/${room.pin}`);
    } catch {
      setError("Could not start a game right now. Try again.");
      setLaunchingSaved(false);
    }
  }

  async function handleGenerateFromTopic() {
    const trimmed = topic.trim();
    if (trimmed.length < 2) {
      setGenerateError("Type a topic first.");
      setGenerateNotice(null);
      return;
    }

    setGenerateError(null);
    setGenerateNotice(null);
    setError(null);
    setGenerating(true);

    try {
      const response = await fetch("/api/generate-quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: trimmed, count: generateCount }),
      });

      const data = (await response.json()) as {
        title?: string;
        description?: string;
        questions?: Array<{
          prompt: string;
          choices: ChoiceTuple;
          correctIndex: number;
          timerSec: number;
        }>;
        error?: string;
      };

      if (!response.ok || !data.questions?.length) {
        setGenerateError(
          data.error ?? "Could not draft a quiz right now. Try again."
        );
        return;
      }

      setTitle(data.title ?? trimmed);
      setDescription(data.description ?? "");
      setQuestions(
        data.questions.map((question) => ({
          id: crypto.randomUUID(),
          prompt: question.prompt,
          choices: question.choices,
          correctIndex: question.correctIndex,
          timerSec: question.timerSec,
        }))
      );
      setActiveIndex(0);
      setSavedQuiz(null);
      setGenerateNotice(
        `Drafted ${data.questions.length} ${
          data.questions.length === 1 ? "question" : "questions"
        }. Review them below, then save or host.`
      );
    } catch {
      setGenerateError("Could not draft a quiz right now. Try again.");
    } finally {
      setGenerating(false);
    }
  }

  const busy = savingMode !== null || launchingSaved || generating;

  return (
    <div className="pt-safe pb-safe flex min-h-[100dvh] flex-col bg-transparent text-ink">
      <StageHeader
        maxWidthClass="max-w-6xl"
        rightSlot={
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center rounded-[6px] border-2 border-ink bg-surface px-4 text-base font-bold text-ink transition-colors hover:bg-ink hover:text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
          >
            Home
          </Link>
        }
      />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-5 pt-4 pb-12 sm:px-8 sm:pt-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <h1 className="font-expanded text-3xl leading-tight text-ink sm:text-4xl">
            Create a quiz
          </h1>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => handlePersist("save")}
              className="min-h-12 cursor-pointer rounded-[6px] border-2 border-ink bg-surface px-5 text-base font-bold text-ink transition-colors hover:bg-ink hover:text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-60"
            >
              {savingMode === "save" ? "Saving..." : "Save quiz"}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => handlePersist("launch")}
              className="min-h-12 cursor-pointer rounded-[6px] bg-ink px-5 text-base font-bold text-surface transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-60"
            >
              {savingMode === "launch" ? "Starting..." : "Save and host"}
            </button>
          </div>
        </div>

        {/* Generate from a topic (Gemini) */}
        <section className="space-y-4 bg-surface p-6 sm:p-8">
          <div className="space-y-1">
            <h2 className="font-expanded text-2xl leading-tight text-ink">
              Generate from a topic
            </h2>
            <p className="text-base text-ink/75">
              Type any topic to draft questions, then edit them below before hosting.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-[1fr_auto_auto] md:items-end">
            <div className="space-y-2">
              <label
                htmlFor="ai-topic"
                className="block text-base font-bold text-ink"
              >
                Topic
              </label>
              <input
                id="ai-topic"
                type="text"
                maxLength={120}
                value={topic}
                onChange={(event) => {
                  setTopic(event.target.value);
                  if (generateError) setGenerateError(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void handleGenerateFromTopic();
                  }
                }}
                className="min-h-12 w-full rounded-[6px] border-2 border-ink bg-surface px-4 text-base font-medium text-ink focus-visible:border-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
              />
            </div>

            <fieldset className="space-y-2">
              <legend className="text-base font-bold text-ink">
                Questions
              </legend>
              <div className="flex gap-2">
                {QUESTION_COUNTS.map((countOption) => {
                  const selected = generateCount === countOption;
                  return (
                    <button
                      key={countOption}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setGenerateCount(countOption)}
                      className={`min-h-12 min-w-[52px] cursor-pointer rounded-[6px] border-2 px-3 text-base font-bold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue ${
                        selected
                          ? "border-blue bg-blue text-surface"
                          : "border-ink/25 bg-surface text-ink hover:border-ink"
                      }`}
                    >
                      {countOption}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleGenerateFromTopic()}
              className="min-h-12 cursor-pointer rounded-[6px] bg-ink px-5 text-base font-bold text-surface transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-60"
            >
              {generating ? "Generating..." : "Generate quiz"}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {QUICK_TOPICS.map((quickTopic) => (
              <button
                key={quickTopic}
                type="button"
                disabled={busy}
                onClick={() => {
                  setTopic(quickTopic);
                  if (generateError) setGenerateError(null);
                }}
                className="min-h-10 cursor-pointer rounded-[6px] border-2 border-ink/25 bg-surface px-3 text-base font-bold text-ink transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-60"
              >
                {quickTopic}
              </button>
            ))}
          </div>

          {generateError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 border-l-4 border-ink bg-bg/45 px-4 py-3 text-base font-medium text-ink"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2.25} />
              <span>{generateError}</span>
            </div>
          ) : null}

          {generateNotice ? (
            <div
              role="status"
              className="flex items-center gap-2.5 border-l-4 border-blue bg-bg/35 px-4 py-3 text-base font-medium text-ink"
            >
              <Check className="h-5 w-5 shrink-0 text-blue" strokeWidth={2.5} />
              <span>{generateNotice}</span>
            </div>
          ) : null}
        </section>

        {/* Quiz Title & Description */}
        <section className="grid gap-5 bg-surface p-6 sm:grid-cols-[1.3fr_1fr] sm:p-8">
          <div className="space-y-2">
            <label
              htmlFor="quiz-title"
              className="block text-base font-bold text-ink"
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
                if (error) setError(null);
              }}
              className="min-h-12 w-full rounded-[6px] border-2 border-ink bg-surface px-4 text-lg font-bold text-ink focus-visible:border-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="quiz-description"
              className="block text-base font-bold text-ink"
            >
              Short description (optional)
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
              className="min-h-12 w-full rounded-[6px] border-2 border-ink/25 bg-surface px-4 text-base text-ink focus-visible:border-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
            />
          </div>
        </section>

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 border-l-4 border-ink bg-surface px-4 py-3 text-base font-medium text-ink"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2.25} />
            <span>{error}</span>
          </div>
        ) : null}

        {savedQuiz ? (
          <div
            role="status"
            className="flex flex-col justify-between gap-4 border-l-4 border-blue bg-surface px-5 py-4 sm:flex-row sm:items-center"
          >
            <div className="flex items-center gap-2.5 text-base font-medium text-ink">
              <Check className="h-5 w-5 shrink-0 text-blue" strokeWidth={2.5} />
              <span>
                Saved <strong>{savedQuiz.title}</strong>.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <Link
                href="/"
                className="inline-flex min-h-11 items-center justify-center rounded-[6px] border-2 border-ink bg-surface px-4 text-base font-bold text-ink transition-colors hover:bg-ink hover:text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
              >
                Back to home
              </Link>
              <button
                type="button"
                disabled={launchingSaved}
                onClick={handleLaunchSaved}
                className="min-h-11 cursor-pointer rounded-[6px] bg-ink px-4 text-base font-bold text-surface transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:opacity-60"
              >
                {launchingSaved ? "Starting..." : "Host now"}
              </button>
            </div>
          </div>
        ) : null}

        {/* Question List + Editor */}
        <div className="grid flex-1 gap-6 lg:grid-cols-[280px_1fr] lg:items-start">
          {/* Question List */}
          <aside className="space-y-4 bg-surface p-5">
            <div className="border-b-2 border-ink/15 pb-3">
              <div className="flex items-baseline justify-between">
                <h2 className="text-base font-bold text-ink">Questions</h2>
                <span className="text-base font-bold text-ink/75 tabular-nums">
                  {questions.length}
                </span>
              </div>
              {questions.length > 1 ? (
                <p className="mt-1 text-sm text-ink/65">Drag to reorder</p>
              ) : null}
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-x-visible lg:pb-0">
              {questions.map((question, index) => {
                const isActive = index === safeActiveIndex;
                const isDragging = draggedIndex === index;
                const isDropTarget =
                  dragOverIndex === index &&
                  draggedIndex !== null &&
                  draggedIndex !== index;
                const label = question.prompt.trim() || `Question ${index + 1}`;
                const canDrag = questions.length > 1;
                return (
                  <button
                    key={question.id}
                    type="button"
                    draggable={canDrag}
                    onClick={() => setActiveIndex(index)}
                    onDragStart={(event) => {
                      if (!canDrag) return;
                      setDraggedIndex(index);
                      setDragOverIndex(index);
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", String(index));
                    }}
                    onDragOver={(event) => {
                      if (!canDrag) return;
                      event.preventDefault();
                      event.dataTransfer.dropEffect = "move";
                    }}
                    onDragEnter={() => {
                      if (!canDrag) return;
                      setDragOverIndex(index);
                    }}
                    onDrop={(event) => {
                      if (!canDrag) return;
                      event.preventDefault();
                      const raw = event.dataTransfer.getData("text/plain");
                      const parsed = Number.parseInt(raw, 10);
                      const from =
                        draggedIndex !== null
                          ? draggedIndex
                          : Number.isInteger(parsed)
                            ? parsed
                            : -1;
                      if (from !== -1) {
                        handleReorderQuestion(from, index);
                      }
                      setDraggedIndex(null);
                      setDragOverIndex(null);
                    }}
                    onDragEnd={() => {
                      setDraggedIndex(null);
                      setDragOverIndex(null);
                    }}
                    className={`flex min-h-12 min-w-[180px] shrink-0 items-center justify-between gap-2.5 rounded-[6px] px-3 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue lg:min-w-0 ${
                      canDrag ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
                    } ${
                      isActive
                        ? "bg-blue text-surface"
                        : "bg-bg/35 text-ink hover:bg-bg/70"
                    } ${isDragging ? "opacity-55" : ""} ${
                      isDropTarget ? "ring-2 ring-ink ring-offset-2" : ""
                    }`}
                  >
                    {canDrag ? (
                      <GripVertical
                        className="h-5 w-5 shrink-0 opacity-65"
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-bold">
                        {label}
                      </span>
                      <span
                        className={`block text-base tabular-nums ${
                          isActive ? "text-surface/85" : "text-ink/70"
                        }`}
                      >
                        {question.timerSec}s
                      </span>
                    </span>
                    <span className="font-expanded shrink-0 text-base tabular-nums">
                      {index + 1}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleAddQuestion}
              className="min-h-12 w-full cursor-pointer rounded-[6px] border-2 border-ink bg-surface px-4 text-base font-bold text-ink transition-colors hover:bg-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
            >
              Add question
            </button>
          </aside>

          {/* Active Question Editor */}
          {activeQuestion ? (
            <section className="space-y-6 bg-surface p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink/15 pb-4">
                <h2 className="font-expanded text-2xl text-ink tabular-nums">
                  Question {safeActiveIndex + 1}
                </h2>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={questions.length <= 1}
                    onClick={() => handleDeleteQuestion(safeActiveIndex)}
                    className="min-h-11 cursor-pointer rounded-[6px] border-2 border-ink/25 bg-surface px-4 text-base font-bold text-ink transition-colors hover:border-red hover:bg-red hover:text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Delete
                  </button>
                </div>
              </div>

              {/* Prompt */}
              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="question-prompt"
                    className="text-base font-bold text-ink"
                  >
                    Question
                  </label>
                  <span className="text-base text-ink/70 tabular-nums">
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
                  className="w-full resize-none rounded-[6px] border-2 border-ink bg-surface px-4 py-3 text-xl font-bold leading-snug text-ink focus-visible:border-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
                />
              </div>

              {/* Time limit */}
              <fieldset className="space-y-3">
                <legend className="text-base font-bold text-ink">
                  Time limit
                </legend>
                <div className="flex flex-wrap gap-2">
                  {TIMER_PRESETS.map((seconds) => {
                    const selected = activeQuestion.timerSec === seconds;
                    return (
                      <button
                        key={seconds}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          updateActiveQuestion((current) => ({
                            ...current,
                            timerSec: seconds,
                          }))
                        }
                        className={`min-h-12 min-w-[68px] cursor-pointer rounded-[6px] border-2 px-4 text-base font-bold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue ${
                          selected
                            ? "border-blue bg-blue text-surface"
                            : "border-ink/25 bg-surface text-ink hover:border-ink"
                        }`}
                      >
                        {seconds}s
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              {/* Answers */}
              <fieldset className="space-y-3">
                <legend className="text-base font-bold text-ink">
                  Answers — mark which one is right
                </legend>

                <div className="grid gap-4 sm:grid-cols-2">
                  {CHOICE_LABELS.map((letter, choiceIndex) => {
                    const isCorrect = activeQuestion.correctIndex === choiceIndex;
                    const inputId = `choice-input-${choiceIndex}`;
                    return (
                      <div
                        key={letter}
                        className={`space-y-2 p-4 ${
                          isCorrect
                            ? "border-2 border-blue bg-bg/25"
                            : "border-2 border-ink/15 bg-surface"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor={inputId}
                            className="text-base font-bold text-ink"
                          >
                            Answer {letter}
                          </label>
                          <button
                            type="button"
                            aria-pressed={isCorrect}
                            onClick={() =>
                              updateActiveQuestion((current) => ({
                                ...current,
                                correctIndex: choiceIndex,
                              }))
                            }
                            className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-[6px] px-3 text-base font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue ${
                              isCorrect
                                ? "bg-blue text-surface"
                                : "border-2 border-ink/25 bg-surface text-ink hover:border-ink"
                            }`}
                          >
                            {isCorrect ? (
                              <Check className="h-4 w-4 shrink-0" strokeWidth={2.5} />
                            ) : null}
                            <span>{isCorrect ? "Correct" : "Mark right"}</span>
                          </button>
                        </div>

                        <input
                          id={inputId}
                          type="text"
                          maxLength={120}
                          value={activeQuestion.choices[choiceIndex]}
                          onChange={(event) => {
                            const value = event.target.value;
                            updateActiveQuestion((current) => {
                              const nextChoices = [...current.choices] as ChoiceTuple;
                              nextChoices[choiceIndex] = value;
                              return { ...current, choices: nextChoices };
                            });
                          }}
                          className="min-h-12 w-full rounded-[6px] border-2 border-ink/25 bg-surface px-3 text-base text-ink focus-visible:border-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
                        />
                      </div>
                    );
                  })}
                </div>
              </fieldset>
            </section>
          ) : null}
        </div>
      </main>
    </div>
  );
}
