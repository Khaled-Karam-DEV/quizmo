import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assignBalancedTeams,
  computeTeamStandings,
  pickBalancedTeam,
} from "./teams.ts";

describe("teams", () => {
  it("picks the fewest-member team when no preference is given", () => {
    const team = pickBalancedTeam([
      { team: "Red" },
      { team: "Blue" },
      { team: "Gold" },
    ]);
    assert.equal(team, "Ink");
  });

  it("respects a valid preferred team", () => {
    const team = pickBalancedTeam([{ team: "Red" }, { team: "Red" }], "Red");
    assert.equal(team, "Red");
  });

  it("assigns 2 teams for <= 4 players and 4 teams for > 4 players", () => {
    const small = assignBalancedTeams(["a", "b", "c", "d"]);
    assert.deepEqual(small, {
      a: "Red",
      b: "Blue",
      c: "Red",
      d: "Blue",
    });

    const large = assignBalancedTeams(["a", "b", "c", "d", "e"]);
    assert.equal(large.a, "Red");
    assert.equal(large.b, "Blue");
    assert.equal(large.c, "Gold");
    assert.equal(large.d, "Ink");
    assert.equal(large.e, "Red");
  });

  it("aggregates and sorts team standings descending by score", () => {
    const standings = computeTeamStandings([
      { nickname: "Maya", score: 1200, team: "Red" },
      { nickname: "Tariq", score: 800, team: "Blue" },
      { nickname: "Nadia", score: 1400, team: "Blue" },
      { nickname: "Solo", score: 500, team: null },
    ]);

    assert.deepEqual(standings, [
      { team: "Blue", totalScore: 2200, memberCount: 2, topPlayer: "Nadia" },
      { team: "Red", totalScore: 1200, memberCount: 1, topPlayer: "Maya" },
    ]);
  });
});
