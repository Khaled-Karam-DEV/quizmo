"use client";

import { HelpCircle, Zap } from "lucide-react";
import { PlayerAvatar } from "@/components/player-avatar";
import type { PodiumHighlights } from "@/lib/quizmo/stats";
import { getTeamOption, type TeamStanding } from "@/lib/quizmo/teams";
import type { LeaderboardEntry } from "@/lib/realtime/types";
import { LeaderboardView, TeamStandingsBlock } from "./leaderboard-view";

interface PodiumViewProps {
  topThree: LeaderboardEntry[];
  allEntries: LeaderboardEntry[];
  highlightPlayerId?: string;
  compact?: boolean;
  highlights?: PodiumHighlights;
  teamStandings?: TeamStanding[];
}

export function PodiumView({
  topThree,
  allEntries,
  highlightPlayerId,
  compact = false,
  highlights,
  teamStandings,
}: PodiumViewProps) {
  const first = topThree[0] ?? null;
  const second = topThree[1] ?? null;
  const third = topThree[2] ?? null;
  const count = topThree.length;

  const isSingle = compact || count === 1;
  const isTwo = !isSingle && count === 2;

  const gridClass = isSingle
    ? "grid grid-cols-1 gap-4"
    : isTwo
      ? "grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end"
      : "grid grid-cols-1 gap-4 sm:grid-cols-3 sm:items-end";

  const hasHighlights = Boolean(
    highlights?.fastestFinger || highlights?.toughestQuestion
  );

  return (
    <div className="space-y-8">
      {count > 0 ? (
        <section aria-label="Top players" className={gridClass}>
          {second ? (
            <div className={isSingle || isTwo ? "order-2" : "order-2 sm:order-1"}>
              <PodiumSlot
                entry={second}
                place={2}
                isSelf={second.playerId === highlightPlayerId}
                heightClass={isSingle ? "" : "sm:min-h-[180px]"}
              />
            </div>
          ) : null}

          {first ? (
            <div className={isSingle || isTwo ? "order-1" : "order-1 sm:order-2"}>
              <PodiumSlot
                entry={first}
                place={1}
                isSelf={first.playerId === highlightPlayerId}
                heightClass={isSingle ? "" : "sm:min-h-[232px]"}
              />
            </div>
          ) : null}

          {third ? (
            <div className={isSingle ? "order-3" : "order-3 sm:order-3"}>
              <PodiumSlot
                entry={third}
                place={3}
                isSelf={third.playerId === highlightPlayerId}
                heightClass={isSingle ? "" : "sm:min-h-[152px]"}
              />
            </div>
          ) : null}
        </section>
      ) : null}

      {teamStandings && teamStandings.length > 0 ? (
        <TeamStandingsBlock teamStandings={teamStandings} />
      ) : null}

      {hasHighlights ? (
        <section
          aria-label="Game highlights"
          className="grid gap-4 sm:grid-cols-2"
        >
          {highlights?.fastestFinger ? (
            <article className="flex flex-col justify-between gap-3 bg-surface p-5">
              <div className="flex items-center gap-2 text-base font-bold text-blue">
                <Zap className="h-5 w-5 shrink-0" strokeWidth={2.25} />
                <span>Fastest finger</span>
              </div>
              <div className="flex items-center gap-3">
                <PlayerAvatar nickname={highlights.fastestFinger.nickname} avatar={highlights.fastestFinger.avatar} size="md" />
                <div className="min-w-0">
                  <p className="font-expanded truncate text-xl text-ink">
                    {highlights.fastestFinger.nickname}
                  </p>
                  <p className="text-base text-ink/75 tabular-nums">
                    {(highlights.fastestFinger.elapsedMs / 1000).toFixed(1)}s on
                    question {highlights.fastestFinger.questionIndex + 1}
                  </p>
                </div>
              </div>
            </article>
          ) : null}

          {highlights?.toughestQuestion ? (
            <article className="flex flex-col justify-between gap-3 bg-surface p-5">
              <div className="flex items-center gap-2 text-base font-bold text-red">
                <HelpCircle className="h-5 w-5 shrink-0" strokeWidth={2.25} />
                <span>Toughest question</span>
              </div>
              <div className="space-y-1">
                <p className="line-clamp-2 text-base font-bold leading-snug text-ink">
                  {highlights.toughestQuestion.prompt}
                </p>
                <p className="text-base text-ink/75 tabular-nums">
                  {highlights.toughestQuestion.correctPct}% got it right
                </p>
              </div>
            </article>
          ) : null}
        </section>
      ) : null}

      {allEntries.length > 0 ? (
        <LeaderboardView
          entries={allEntries}
          highlightPlayerId={highlightPlayerId}
          title="All players"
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
  const placeLabel = place === 1 ? "1st" : place === 2 ? "2nd" : "3rd";
  const teamMeta = getTeamOption(entry.team);

  return (
    <div
      className={`flex flex-col justify-between gap-6 p-6 ${heightClass} ${
        isFirst
          ? "bg-ink text-surface"
          : isSelf
            ? "border-2 border-blue bg-surface text-ink"
            : "bg-surface text-ink"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`font-expanded text-2xl tabular-nums ${
            isFirst ? "text-bg" : "text-ink"
          }`}
        >
          {placeLabel}
        </span>

        <div className="flex items-center gap-2">
          {teamMeta ? (
            <span
              className={`inline-flex items-center rounded-[6px] px-2 py-0.5 text-sm font-bold ${
                isFirst
                  ? "bg-surface/15 text-surface"
                  : `${teamMeta.badgeBg} ${teamMeta.badgeText}`
              }`}
            >
              {teamMeta.label}
            </span>
          ) : null}
          {isSelf ? (
            <span
              className={`text-base font-bold ${
                isFirst ? "text-bg" : "text-blue"
              }`}
            >
              You
            </span>
          ) : null}
          {entry.isBot ? (
            <span
              className={`text-base ${
                isFirst ? "text-surface/75" : "text-ink/65"
              }`}
            >
              Bot
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <PlayerAvatar
          nickname={entry.nickname}
          avatar={entry.avatar}
          size="lg"
          inverted={isFirst}
        />
        <div className="min-w-0 space-y-1">
          <p
            className={`font-expanded leading-tight break-normal ${
              isFirst ? "text-2xl sm:text-3xl" : "text-xl sm:text-2xl"
            }`}
          >
            {entry.nickname}
          </p>
          <p
            className={`text-lg font-bold tabular-nums ${
              isFirst ? "text-bg" : "text-ink/80"
            }`}
          >
            {entry.score.toLocaleString()} pts
          </p>
        </div>
      </div>
    </div>
  );
}
