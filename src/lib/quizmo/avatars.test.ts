import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AVATAR_PALETTE,
  getAvatarByJoinIndex,
  getInitials,
  normalizeAvatarId,
} from "./avatars.ts";

describe("AVATAR_PALETTE", () => {
  it("matches the exact 6-color palette order", () => {
    assert.deepEqual(
      AVATAR_PALETTE.map((c) => [c.id, c.bg, c.fg]),
      [
        ["butter", "#F9DC7A", "#1B1B1F"],
        ["apricot", "#F2A65A", "#1B1B1F"],
        ["coral", "#EE7F62", "#1B1B1F"],
        ["red", "#D6331C", "#FFFFFF"],
        ["berry", "#7A2E3A", "#FAF0CA"],
        ["ink", "#1B1B1F", "#FAF0CA"],
      ]
    );
  });

  it("cycles join-order colors cleanly for 4 and 8 players", () => {
    const firstFour = [0, 1, 2, 3].map((i) => getAvatarByJoinIndex(i).id);
    assert.deepEqual(firstFour, ["butter", "apricot", "coral", "red"]);

    const eightPlayers = [0, 1, 2, 3, 4, 5, 6, 7].map(
      (i) => getAvatarByJoinIndex(i).id
    );
    assert.deepEqual(eightPlayers, [
      "butter",
      "apricot",
      "coral",
      "red",
      "berry",
      "ink",
      "butter",
      "apricot",
    ]);
  });

  it("prefers fallback joinIndex for legacy stored avatar values", () => {
    assert.equal(normalizeAvatarId("diamond", 4), "berry");
    assert.equal(normalizeAvatarId("red", 2), "red");
  });
});

describe("getInitials", () => {
  it("formats Latin, one-letter, long, and Arabic names cleanly", () => {
    assert.equal(getInitials("Khaled Karam"), "KK");
    assert.equal(getInitials("Maya"), "MA");
    assert.equal(getInitials("A"), "A");
    assert.equal(getInitials("Alexandria Montgomery-Smith"), "AM");
    assert.equal(getInitials("سارة"), "سا");
    assert.equal(getInitials("خالد كرم"), "خ ك");
    assert.equal(getInitials(""), "?");
  });
});
