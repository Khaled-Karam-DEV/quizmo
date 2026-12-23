import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeBotDelayMs, pickBotChoice } from "./bots.ts";

describe("pickBotChoice", () => {
  it("supports 2-choice True/False questions", () => {
    assert.equal(pickBotChoice(0, 1, 2), 0);
    assert.equal(pickBotChoice(0, 0, 2), 1);
    assert.equal(pickBotChoice(1, 0, 2), 0);
  });

  it("supports 4-choice multiple choice questions", () => {
    assert.equal(pickBotChoice(2, 1, 4), 2);
    const wrong = pickBotChoice(2, 0, 4);
    assert.ok(wrong >= 0 && wrong <= 3 && wrong !== 2);
  });
});

describe("computeBotDelayMs", () => {
  it("stays within brisk bounded window", () => {
    for (let i = 0; i < 20; i += 1) {
      const delay = computeBotDelayMs(20, 0.5);
      assert.ok(delay >= 1200 && delay <= 9500);
    }
  });
});
