"use client";

import { useState } from "react";
import { Flame, ThumbsUp, Trophy, Zap } from "lucide-react";
import type { ReactionKind } from "@/lib/realtime/types";

export const REACTION_OPTIONS: ReadonlyArray<{
  kind: ReactionKind;
  label: string;
}> = [
  { kind: "hype", label: "Hype" },
  { kind: "fast", label: "Fast" },
  { kind: "gg", label: "GG" },
  { kind: "nice", label: "Nice" },
];

export function ReactionIcon({
  kind,
  className = "h-4 w-4 shrink-0",
}: {
  kind: ReactionKind;
  className?: string;
}) {
  switch (kind) {
    case "hype":
      return <Flame className={className} strokeWidth={2.25} />;
    case "fast":
      return <Zap className={className} strokeWidth={2.25} />;
    case "gg":
      return <Trophy className={className} strokeWidth={2.25} />;
    case "nice":
      return <ThumbsUp className={className} strokeWidth={2.25} />;
  }
}

interface ReactionBarProps {
  onSend: (kind: ReactionKind) => void;
  disabled?: boolean;
}

export function ReactionBar({ onSend, disabled = false }: ReactionBarProps) {
  const [cooling, setCooling] = useState(false);

  function handleClick(kind: ReactionKind) {
    if (disabled || cooling) return;
    onSend(kind);
    setCooling(true);
    window.setTimeout(() => {
      setCooling(false);
    }, 600);
  }

  return (
    <section aria-label="Send a reaction" className="bg-surface p-4">
      <p className="mb-3 text-base font-bold text-ink">Send a reaction</p>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {REACTION_OPTIONS.map((option) => (
          <button
            key={option.kind}
            type="button"
            disabled={disabled || cooling}
            onClick={() => handleClick(option.kind)}
            className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-[6px] border-2 border-ink bg-surface px-3 text-base font-bold text-ink transition-colors hover:bg-ink hover:text-surface active:bg-blue active:border-blue active:text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-55"
          >
            <ReactionIcon kind={option.kind} />
            <span>{option.label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
