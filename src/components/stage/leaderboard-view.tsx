"use client";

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
  title = "Scores",
  subtitle,
}: LeaderboardViewProps) {
  return (
    <section className="bg-surface p-5 sm:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-ink/15 pb-4">
        <h2 className="font-expanded text-2xl text-ink">{title}</h2>
        <span className="text-base text-ink/75 tabular-nums">
          {subtitle ??
            `${entries.length} ${entries.length === 1 ? "player" : "players"}`}
        </span>
      </div>

      {entries.length === 0 ? (
        <p className="py-8 text-center text-base text-ink/75">
          No scores yet.
        </p>
      ) : (
        <ol className="divide-y-2 divide-ink/10">
          {entries.map((entry) => {
            const isSelf = entry.playerId === highlightPlayerId;

            return (
              <li
                key={entry.playerId}
                className={`flex items-center justify-between gap-4 py-4 ${
                  isSelf ? "-mx-3 border-l-4 border-blue bg-bg/35 px-3" : ""
                }`}
              >
                <div className="flex min-w-0 items-center gap-4">
                  <span className="font-expanded w-10 shrink-0 text-xl text-ink tabular-nums">
                    {entry.rank}
                  </span>

                  <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
                    <span className="truncate text-lg font-bold text-ink">
                      {entry.nickname}
                    </span>
                    {isSelf ? (
                      <span className="text-base font-semibold text-blue">
                        You
                      </span>
                    ) : null}
                    {entry.isBot ? (
                      <span className="text-base text-ink/65">Bot</span>
                    ) : null}
                    {entry.streak >= 2 ? (
                      <span className="text-base font-semibold text-ink tabular-nums">
                        {entry.streak} in a row
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="flex shrink-0 items-baseline gap-3 tabular-nums">
                  {entry.delta > 0 ? (
                    <span className="text-base font-bold text-blue">
                      +{entry.delta.toLocaleString()}
                    </span>
                  ) : null}
                  <span className="font-expanded text-lg text-ink">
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
