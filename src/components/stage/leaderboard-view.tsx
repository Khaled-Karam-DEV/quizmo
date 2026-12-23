"use client";

import { PlayerAvatar } from "@/components/player-avatar";
import { getTeamOption, type TeamStanding } from "@/lib/quizmo/teams";
import type { LeaderboardEntry } from "@/lib/realtime/types";

interface LeaderboardViewProps {
  entries: LeaderboardEntry[];
  highlightPlayerId?: string;
  title?: string;
  subtitle?: string;
  teamStandings?: TeamStanding[];
}

export function TeamStandingsBlock({
  teamStandings,
}: {
  teamStandings: TeamStanding[];
}) {
  if (teamStandings.length === 0) return null;

  return (
    <section className="bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-ink/15 pb-3">
        <h2 className="font-expanded text-xl text-ink">Team scores</h2>
        <span className="text-base text-ink/75 tabular-nums">
          {teamStandings.length}{" "}
          {teamStandings.length === 1 ? "team" : "teams"}
        </span>
      </div>

      <ol className="mt-4 grid gap-3 sm:grid-cols-2">
        {teamStandings.map((item, idx) => {
          const teamMeta = getTeamOption(item.team);
          return (
            <li
              key={item.team}
              className={`flex items-center justify-between gap-3 rounded-[6px] border-2 px-4 py-3 ${
                idx === 0
                  ? "border-ink bg-bg/35"
                  : "border-ink/15 bg-surface"
              }`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="font-expanded w-6 shrink-0 text-lg text-ink tabular-nums">
                  {idx + 1}
                </span>
                <span
                  className={`inline-flex shrink-0 items-center rounded-[6px] px-2.5 py-1 text-base font-bold ${
                    teamMeta
                      ? `${teamMeta.badgeBg} ${teamMeta.badgeText}`
                      : "bg-ink text-surface"
                  }`}
                >
                  {item.team}
                </span>
                <span className="truncate text-base text-ink/75 tabular-nums">
                  {item.memberCount}{" "}
                  {item.memberCount === 1 ? "player" : "players"}
                </span>
              </div>
              <span className="font-expanded shrink-0 text-lg text-ink tabular-nums">
                {item.totalScore.toLocaleString()}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function LeaderboardView({
  entries,
  highlightPlayerId,
  title = "Scores",
  subtitle,
  teamStandings,
}: LeaderboardViewProps) {
  return (
    <div className="space-y-5">
      {teamStandings && teamStandings.length > 0 ? (
        <TeamStandingsBlock teamStandings={teamStandings} />
      ) : null}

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
              const teamMeta = getTeamOption(entry.team);

              return (
                <li
                  key={entry.playerId}
                  className={`flex items-center justify-between gap-3 py-4 ${
                    isSelf ? "-mx-3 border-l-4 border-blue bg-bg/35 px-3" : ""
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="font-expanded w-8 shrink-0 text-xl text-ink tabular-nums">
                      {entry.rank}
                    </span>

                    <PlayerAvatar nickname={entry.nickname} avatar={entry.avatar} size="md" />

                    <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="truncate text-lg font-bold text-ink">
                        {entry.nickname}
                      </span>
                      {teamMeta ? (
                        <span
                          className={`inline-flex items-center rounded-[6px] px-2 py-0.5 text-sm font-bold ${teamMeta.badgeBg} ${teamMeta.badgeText}`}
                        >
                          {teamMeta.label}
                        </span>
                      ) : null}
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

                  <div className="flex shrink-0 items-baseline gap-2.5 tabular-nums">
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
    </div>
  );
}
