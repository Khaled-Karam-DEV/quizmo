"use client";

import type { ReactionPayload } from "@/lib/realtime/types";
import { REACTION_OPTIONS, ReactionIcon } from "./reaction-bar";

interface ReactionOverlayProps {
  reactions: ReactionPayload[];
}

export function ReactionOverlay({ reactions }: ReactionOverlayProps) {
  if (reactions.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-4 z-40 flex max-w-[calc(100vw-2rem)] flex-col items-end gap-2 sm:right-6 sm:bottom-6"
    >
      {reactions.map((item) => {
        const meta =
          REACTION_OPTIONS.find((opt) => opt.kind === item.kind) ??
          REACTION_OPTIONS[0];
        return (
          <div
            key={item.id}
            className="inline-flex items-center gap-2 rounded-[6px] border-2 border-ink bg-surface px-3.5 py-2 text-base font-bold text-ink"
          >
            <ReactionIcon kind={item.kind} className="h-4 w-4 shrink-0 text-blue" />
            <span className="max-w-[140px] truncate">{item.nickname}</span>
            <span className="text-ink/70">{meta.label}</span>
          </div>
        );
      })}
    </div>
  );
}
