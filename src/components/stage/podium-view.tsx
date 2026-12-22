"use client";

import { Trophy } from "lucide-react";
import type { LeaderboardEntry } from "@/lib/realtime/types";
import { LeaderboardView } from "./leaderboard-view";

interface PodiumViewProps {
  topThree: LeaderboardEntry[];
  allEntries: LeaderboardEntry[];
  highlightPlayerId?: string;
}

export function PodiumView({
  topThree,
  allEntries,
  highlightPlayerId,
}: PodiumViewProps) {
  const first = topThree[0] ?? null;
  const second = topThree[1] ?? null;
  const third = topThree[2] ?? null;

  return (
    <div className="space-y-6">
      {topThree.length > 0 ? (
        <section className="rounded-[var(--radius-lg)] border border-hairline bg-surface p-5 sm:p-8">
          <div className="mb-6 flex items-center justify-center gap-2 text-center">
            <Trophy className="h-4 w-4 text-lime" strokeWidth={2} />
            <h2 className="font-display text-lg font-semibold text-ink-primary">
              Final podium
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end sm:gap-4">
            {/* 2nd Place (left on desktop, 2nd on mobile) */}
            {second ? (
              <div className="order-2 sm:order-1">
                <PodiumSlot
                  entry={second}
                  place={2}
                  isSelf={second.playerId === highlightPlayerId}
                  heightClass="sm:min-h-[168px]"
                />
              </div>
            ) : (
              <div className="hidden sm:order-1 sm:block" />
            )}

            {/* 1st Place (center on desktop, top on mobile) */}
            {first ? (
              <div className="order-1 sm:order-2">
                <PodiumSlot
                  entry={first}
                  place={1}
                  isSelf={first.playerId === highlightPlayerId}
                  heightClass="sm:min-h-[208px]"
                />
              </div>
            ) : null}

            {/* 3rd Place (right on desktop, 3rd on mobile) */}
            {third ? (
              <div className="order-3 sm:order-3">
                <PodiumSlot
                  entry={third}
                  place={3}
                  isSelf={third.playerId === highlightPlayerId}
                  heightClass="sm:min-h-[144px]"
                />
              </div>
            ) : (
              <div className="hidden sm:order-3 sm:block" />
            )}
          </div>
        </section>
      ) : null}

      {allEntries.length > 0 ? (
        <LeaderboardView
          entries={allEntries}
          highlightPlayerId={highlightPlayerId}
          title="Full standings"
        />
      ) : null}
    </div>
  );
}

interface PodiumSlotProps {
  entry: LeaderboardEntry;
  place: 1 | 2 | 3;
  isSelf: boolean;
  heightClass: string;
}

function PodiumSlot({ entry, place, isSelf, heightClass }: PodiumSlotProps) {
  const isFirst = place === 1;

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden rounded-[var(--radius-md)] border transition-colors ${heightClass} ${
        isFirst
          ? "border-lime/60 bg-elevated"
          : "border-hairline bg-inset"
      }`}
    >
      {isFirst ? (
        <div className="h-[3px] w-full bg-lime" aria-hidden="true" />
      ) : null}

      <div className="flex flex-1 flex-col justify-between gap-4 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`font-mono text-xs font-semibold tracking-wide uppercase tabular-nums ${
              isFirst ? "text-lime" : "text-ink-muted"
            }`}
          >
            #{place}
          </span>

          <div className="flex items-center gap-1.5">
            {isSelf ? (
              <span className="rounded-full bg-lime-soft px-2 py-0.5 font-mono text-[10px] font-medium text-lime uppercase">
                You
              </span>
            ) : null}
            {entry.isBot ? (
              <span className="rounded-full border border-border-strong px-2 py-0.5 font-mono text-[10px] text-ink-muted uppercase">
                Bot
              </span>
            ) : null}
          </div>
        </div>

        <div className="space-y-1">
          <p
            className={`font-display font-semibold tracking-tight text-ink-primary break-words ${
              isFirst ? "text-xl sm:text-2xl" : "text-lg sm:text-xl"
            }`}
          >
            {entry.nickname}
          </p>
          <p
            className={`font-mono font-semibold tabular-nums ${
              isFirst ? "text-lg text-lime" : "text-base text-ink-secondary"
            }`}
          >
            {entry.score.toLocaleString()} pts
          </p>
        </div>
      </div>
    </div>
  );
}
