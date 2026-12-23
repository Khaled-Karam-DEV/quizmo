"use client";

import { Check, X } from "lucide-react";
import type { ChoiceTuple } from "@/lib/supabase/types";

const CHOICE_LABELS = ["A", "B", "C", "D"] as const;

interface ResponseBarsProps {
  choices: ChoiceTuple;
  counts: [number, number, number, number];
  totalAnswers: number;
  correctIndex: number;
  selectedChoiceIndex?: number | null;
  compact?: boolean;
}

export function ResponseBars({
  choices,
  counts,
  totalAnswers,
  correctIndex,
  selectedChoiceIndex = null,
  compact = false,
}: ResponseBarsProps) {
  const safeTotal = Math.max(0, totalAnswers);

  return (
    <ul className={compact ? "space-y-3" : "space-y-4"}>
      {choices.map((label, index) => {
        const count = counts[index] ?? 0;
        const pct = safeTotal > 0 ? Math.round((count / safeTotal) * 100) : 0;
        const isCorrect = index === correctIndex;
        const isWrongPick =
          selectedChoiceIndex !== null &&
          selectedChoiceIndex === index &&
          !isCorrect;

        return (
          <li
            key={index}
            className={`bg-surface ${compact ? "p-4" : "p-5"} ${
              isCorrect
                ? "border-2 border-ink"
                : isWrongPick
                  ? "border-2 border-blue"
                  : "border-2 border-ink/10"
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] text-base font-bold ${
                    isCorrect
                      ? "bg-ink text-surface"
                      : isWrongPick
                        ? "bg-blue text-surface"
                        : "bg-bg text-ink"
                  }`}
                >
                  {CHOICE_LETTERS_SAFE[index]}
                </span>
                <div className="min-w-0 space-y-1">
                  <p
                    className={`font-bold leading-snug break-words text-ink ${
                      compact ? "text-base" : "text-lg sm:text-xl"
                    }`}
                  >
                    {label}
                  </p>
                  {isCorrect ? (
                    <span className="inline-flex items-center gap-1.5 text-base font-bold text-ink">
                      <Check className="h-4 w-4 shrink-0" strokeWidth={2.5} />
                      <span>Correct</span>
                    </span>
                  ) : isWrongPick ? (
                    <span className="inline-flex items-center gap-1.5 text-base font-bold text-blue">
                      <X className="h-4 w-4 shrink-0" strokeWidth={2.5} />
                      <span>Your answer</span>
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="flex shrink-0 items-baseline gap-2 text-base tabular-nums">
                <span className="font-expanded text-lg text-ink">{pct}%</span>
                <span className="text-ink/75">({count})</span>
              </div>
            </div>

            <div className="mt-3 h-3 w-full overflow-hidden bg-bg/40">
              <div
                className={`h-full w-full origin-left transition-transform duration-500 ease-out ${
                  isCorrect ? "bg-ink" : isWrongPick ? "bg-blue" : "bg-ink/35"
                }`}
                style={{ transform: `scaleX(${pct / 100})` }}
                aria-hidden="true"
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const CHOICE_LETTERS_SAFE = CHOICE_LABELS;
