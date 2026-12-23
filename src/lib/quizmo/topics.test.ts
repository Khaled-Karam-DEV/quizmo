import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  encodeTopicRunDescription,
  parseTopicRunDescription,
  TOPIC_RUN_PREFIX,
} from "./topics.ts";
import { formatPin, normalizePin } from "./session.ts";

describe("topic run metadata", () => {
  it("encodes and parses topic run descriptions cleanly", () => {
    const encoded = encodeTopicRunDescription(
      "World Food Tour",
      "hard",
      "Global culinary trivia"
    );
    assert.ok(encoded.startsWith(TOPIC_RUN_PREFIX));
    assert.deepEqual(parseTopicRunDescription(encoded), {
      topic: "World Food Tour",
      difficulty: "hard",
    });
  });

  it("returns null for non-topic descriptions", () => {
    assert.equal(parseTopicRunDescription("Regular quiz"), null);
    assert.equal(parseTopicRunDescription(null), null);
  });
});

describe("PIN helpers", () => {
  it("normalizes pasted PINs with spaces or punctuation", () => {
    assert.equal(normalizePin("482 910"), "482910");
    assert.equal(normalizePin("12-34-56-78"), "123456");
  });

  it("formats PINs with a space after the third digit", () => {
    assert.equal(formatPin("482910"), "482 910");
    assert.equal(formatPin("48"), "48");
  });
});
