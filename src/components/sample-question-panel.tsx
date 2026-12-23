"use client";

import { useEffect, useState } from "react";
import { Check, Clock, X } from "lucide-react";
import { CountdownRing } from "@/components/countdown-ring";

const SAMPLE_DURATION_SEC = 15;
const SAMPLE_QUESTION =
  "Which planet spins on its side compared to every other planet in our solar system?";
const SAMPLE_CHOICES = ["Mars", "Uranus", "Neptune", "Saturn"] as const;
const CORRECT_INDEX = 1;
const CHOICE_LETTERS = ["A", "B", "C", "D"] as const;

export function SampleQuestionPanel() {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(SAMPLE_DURATION_SEC);

  const isAnswered = selectedIndex !== null;
  const isTimeUp = !isAnswered && secondsLeft <= 0;
  const isLocked = isAnswered || isTimeUp;
  const isCorrect = selectedIndex === CORRECT_INDEX;

  useEffect(() => {
    if (isLocked) return;

    const timerId = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timerId);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      window.clearInterval(timerId);
    };
  }, [isLocked]);

  function handleSelect(index: number) {
    if (isLocked) return;
    setSelectedIndex(index);
  }

  function handleReset() {
    setSelectedIndex(null);
    setSecondsLeft(SAMPLE_DURATION_SEC);
  }

  const progress = Math.max(0, Math.min(1, secondsLeft / SAMPLE_DURATION_SEC));

  return (
    <section
      aria-label="Try a sample question"
      className="bg-surface p-6 sm:p-8"
    >
      <div className="flex items-center justify-between gap-4 border-b-2 border-ink/10 pb-5">
        <div>
          <h2 className="font-expanded text-lg leading-tight text-ink sm:text-xl">
            Try one question
          </h2>
          <p className="mt-1 text-base text-ink/75">
            Tap an answer before the ring runs out.
          </p>
        </div>

        <CountdownRing
          progress={progress}
          size={60}
          strokeWidth={6}
          label={String(secondsLeft)}
          aria-hidden="true"
        />
      </div>

      <p className="mt-5 font-expanded text-xl leading-snug text-ink sm:text-2xl">
        {SAMPLE_QUESTION}
      </p>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {SAMPLE_CHOICES.map((choice, index) => {
          const isPicked = selectedIndex === index;
          const isAnswer = index === CORRECT_INDEX;
          const showCorrectOutline = isLocked && isAnswer && !isPicked;

          let styleClasses =
            "bg-surface text-ink border-2 border-ink/20 hover:border-ink hover:bg-bg/25 cursor-pointer";

          if (isPicked && isCorrect) {
            styleClasses = "bg-blue text-surface border-2 border-blue cursor-default";
          } else if (isPicked && !isCorrect) {
            styleClasses = "bg-blue text-surface border-2 border-blue cursor-default";
          } else if (showCorrectOutline) {
            styleClasses = "bg-bg/40 text-ink border-2 border-ink cursor-default";
          } else if (isLocked) {
            styleClasses =
              "bg-surface text-ink/55 border-2 border-ink/10 cursor-default";
          }

          return (
            <button
              key={choice}
              type="button"
              disabled={isLocked}
              onClick={() => handleSelect(index)}
              aria-pressed={isPicked}
              className={`flex min-h-[56px] w-full items-center justify-between gap-3 rounded-[6px] px-4 py-3 text-left text-base font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue ${styleClasses}`}
            >
              <span className="flex min-w-0 items-center gap-3">
                <span
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] font-bold ${
                    isPicked
                      ? "bg-surface text-blue"
                      : showCorrectOutline
                        ? "bg-ink text-surface"
                        : "bg-bg text-ink"
                  }`}
                >
                  {CHOICE_LETTERS[index]}
                </span>
                <span className="leading-snug">{choice}</span>
              </span>

              {isLocked && isAnswer ? (
                <Check className="h-5 w-5 shrink-0" strokeWidth={2.5} aria-label="Right answer" />
              ) : isPicked && !isCorrect ? (
                <X className="h-5 w-5 shrink-0" strokeWidth={2.5} aria-label="Wrong answer" />
              ) : null}
            </button>
          );
        })}
      </div>

      {isLocked ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-5 flex flex-col justify-between gap-4 border-t-2 border-ink/10 pt-5 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2.5 text-base font-medium text-ink">
            {isAnswered && isCorrect ? (
              <Check className="mt-0.5 h-5 w-5 shrink-0 text-ink" strokeWidth={2.5} />
            ) : isTimeUp ? (
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-red" strokeWidth={2.5} />
            ) : (
              <X className="mt-0.5 h-5 w-5 shrink-0 text-ink" strokeWidth={2.5} />
            )}
            <span>
              {isAnswered && isCorrect
                ? "Right. Uranus tilts nearly sideways."
                : isTimeUp
                  ? "Time's up. The right answer is Uranus."
                  : "Not quite. The right answer is Uranus."}
            </span>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="min-h-11 shrink-0 cursor-pointer rounded-[6px] border-2 border-ink bg-surface px-4 text-base font-bold text-ink transition-colors hover:bg-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
          >
            Try again
          </button>
        </div>
      ) : null}
    </section>
  );
}
