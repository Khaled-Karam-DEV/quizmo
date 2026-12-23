export type TeamId = "Red" | "Blue" | "Gold" | "Ink";

export interface TeamOption {
  id: TeamId;
  label: string;
  badgeBg: string;
  badgeText: string;
  borderClass: string;
}

export const TEAM_OPTIONS: readonly TeamOption[] = [
  {
    id: "Red",
    label: "Red",
    badgeBg: "bg-red",
    badgeText: "text-surface",
    borderClass: "border-red",
  },
  {
    id: "Blue",
    label: "Blue",
    badgeBg: "bg-blue",
    badgeText: "text-surface",
    borderClass: "border-blue",
  },
  {
    id: "Gold",
    label: "Gold",
    badgeBg: "bg-bg",
    badgeText: "text-ink",
    borderClass: "border-ink",
  },
  {
    id: "Ink",
    label: "Ink",
    badgeBg: "bg-ink",
    badgeText: "text-surface",
    borderClass: "border-ink",
  },
];

const VALID_TEAM_IDS = new Set<string>(TEAM_OPTIONS.map((t) => t.id));

export interface TeamStanding {
  team: TeamId;
  totalScore: number;
  memberCount: number;
  topPlayer: string;
}

export function normalizeTeamId(value?: string | null): TeamId | null {
  if (value && VALID_TEAM_IDS.has(value)) {
    return value as TeamId;
  }
  return null;
}

export function getTeamOption(value?: string | null): TeamOption | null {
  const id = normalizeTeamId(value);
  if (!id) return null;
  return TEAM_OPTIONS.find((t) => t.id === id) ?? null;
}

export function pickBalancedTeam(
  players: Array<{ team: string | null }>,
  preferred?: TeamId | null
): TeamId {
  if (preferred && VALID_TEAM_IDS.has(preferred)) {
    return preferred;
  }

  const counts = new Map<TeamId, number>();
  for (const option of TEAM_OPTIONS) {
    counts.set(option.id, 0);
  }
  for (const player of players) {
    const id = normalizeTeamId(player.team);
    if (id) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }

  let bestTeam: TeamId = TEAM_OPTIONS[0].id;
  let bestCount = counts.get(bestTeam) ?? 0;
  for (const option of TEAM_OPTIONS) {
    const c = counts.get(option.id) ?? 0;
    if (c < bestCount) {
      bestTeam = option.id;
      bestCount = c;
    }
  }
  return bestTeam;
}

export function assignBalancedTeams(
  playerIds: string[]
): Record<string, TeamId> {
  const pool: readonly TeamId[] =
    playerIds.length <= 4 ? ["Red", "Blue"] : ["Red", "Blue", "Gold", "Ink"];
  const assignments: Record<string, TeamId> = {};
  for (let i = 0; i < playerIds.length; i += 1) {
    assignments[playerIds[i]] = pool[i % pool.length];
  }
  return assignments;
}

export function computeTeamStandings(
  entries: Array<{ nickname: string; score: number; team: string | null }>
): TeamStanding[] {
  const grouped = new Map<
    TeamId,
    { totalScore: number; memberCount: number; topScore: number; topPlayer: string }
  >();

  for (const entry of entries) {
    const team = normalizeTeamId(entry.team);
    if (!team) continue;

    const current = grouped.get(team);
    if (!current) {
      grouped.set(team, {
        totalScore: entry.score,
        memberCount: 1,
        topScore: entry.score,
        topPlayer: entry.nickname,
      });
    } else {
      current.totalScore += entry.score;
      current.memberCount += 1;
      if (entry.score > current.topScore) {
        current.topScore = entry.score;
        current.topPlayer = entry.nickname;
      }
    }
  }

  return Array.from(grouped.entries())
    .map(([team, data]) => ({
      team,
      totalScore: data.totalScore,
      memberCount: data.memberCount,
      topPlayer: data.topPlayer,
    }))
    .sort((a, b) => {
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      return a.team.localeCompare(b.team);
    });
}
