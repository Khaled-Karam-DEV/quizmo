"use client";

import { Flame } from "lucide-react";
import type { LeaderboardEntry } from "@/lib/realtime/types";

interface LeaderboardViewProps {
  entries: LeaderboardEntry[];
  highlightPlayerId?: string;
  title?: string;
  subtitle?: string;
}

export function LeaderboardView({
  entries,
  highlightPlayerId,
  title = "Standings",
  subtitle,
}: LeaderboardViewProps) {
  return (
    <section className="rounded-[var(--radius-lg)] border border-hairline bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-hairline pb-4">
        <h2 className="font-display text-lg font-semibold text-ink-primary">
          {title}
        </h2>
        {subtitle ? (
          <span className="font-mono text-xs text-ink-muted tabular-nums">
            {subtitle}
          </span>
        ) : (
          <span className="font-mono text-xs text-ink-muted tabular-nums">
            {entries.length} {entries.length === 1 ? "player" : "players"}
          </span>
        )}
      </div>

      {entries.length === 0 ? (
        <p className="py-8 text-center text-sm text-ink-secondary">
          No scores recorded yet.
        </p>
      ) : (
        <ol className="mt-4 space-y-2">
          {entries.map((entry) => {
            const isSelf = entry.playerId === highlightPlayerId;
            const isLeader = entry.rank === 1;

            return (
              <li
                key={entry.playerId}
                className={`flex items-center justify-between gap-3 rounded-[var(--radius-md)] border px-4 py-3 transition-colors ${
                  isSelf
                    ? "border-lime bg-lime-soft/70"
                    : "border-hairline bg-inset"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`w-8 shrink-0 font-mono text-sm font-semibold tabular-nums ${
                      isLeader ? "text-lime" : "text-ink-muted"
                    }`}
                  >
                    #{entry.rank}
                  </span>

                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-medium text-ink-primary sm:text-base">
                      {entry.nickname}
                    </span>
                    {isSelf ? (
                      <span className="shrink-0 rounded-full border border-lime/50 bg-lime-soft px-2 py-0.5 font-mono text-[10px] font-medium text-lime uppercase">
                        You
                      </span>
                    ) : null}
                    {entry.isBot ? (
                      <span className="shrink-0 rounded-full border border-border-strong px-2 py-0.5 font-mono text-[10px] text-ink-muted uppercase">
                        Bot
                      </span>
                    ) : null}
                    {entry.streak >= 2 ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-lime-soft px-2 py-0.5 font-mono text-[10px] font-medium text-lime tabular-nums">
                        <Flame className="h-3 w-3" strokeWidth={2} />
                        {entry.streak}×
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="flex shrink-0 items-baseline gap-3 font-mono tabular-nums">
                  {entry.delta > 0 ? (
                    <span className="text-xs font-medium text-lime">
                      +{entry.delta.toLocaleString()}
                    </span>
                  ) : null}
                  <span className="text-sm font-semibold text-ink-primary sm:text-base">
                    {entry.score.toLocaleString()}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
