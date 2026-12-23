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
    <ul className={compact ? "space-y-2.5" : "space-y-3"}>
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
            className={`rounded-[var(--radius-md)] border transition-colors ${
              compact ? "p-3" : "p-4"
            } ${
              isCorrect
                ? "border-lime bg-lime-soft/70"
                : isWrongPick
                  ? "border-error bg-error-soft/70"
                  : "border-hairline bg-surface"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <span
                  className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] font-mono text-xs font-semibold ${
                    isCorrect
                      ? "bg-lime text-lime-ink"
                      : isWrongPick
                        ? "bg-error text-canvas"
                        : "border border-border-strong bg-inset text-ink-secondary"
                  }`}
                >
                  {CHOICE_LABELS[index]}
                </span>
                <div className="min-w-0">
                  <p
                    className={`font-medium leading-snug break-words ${
                      compact ? "text-sm" : "text-base"
                    } ${
                      isCorrect
                        ? "text-ink-primary"
                        : isWrongPick
                          ? "text-ink-primary"
                          : "text-ink-secondary"
                    }`}
                  >
                    {label}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2 font-mono text-xs tabular-nums">
                {isCorrect ? (
                  <Check className="h-4 w-4 text-lime" strokeWidth={2} />
                ) : isWrongPick ? (
                  <X className="h-4 w-4 text-error" strokeWidth={2} />
                ) : null}
                <span
                  className={
                    isCorrect ? "font-semibold text-lime" : "text-ink-primary"
                  }
                >
                  {pct}%
                </span>
                <span className="text-ink-muted">({count})</span>
              </div>
            </div>

            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-inset">
              <div
                className={`h-full w-full origin-left rounded-full transition-transform duration-500 ease-out ${
                  isCorrect
                    ? "bg-lime"
                    : isWrongPick
                      ? "bg-error/80"
                      : "bg-border-strong"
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
