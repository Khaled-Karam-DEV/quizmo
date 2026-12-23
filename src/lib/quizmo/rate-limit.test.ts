import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_DAILY_LIMIT,
  DEFAULT_IP_LIMIT,
  evaluateRateLimitCounts,
  extractClientIp,
  hashClientIdentifier,
} from "./rate-limit.ts";

describe("evaluateRateLimitCounts", () => {
  it("allows requests when below both limits", () => {
    const decision = evaluateRateLimitCounts({
      ipCount: 2,
      dailyCount: 10,
      ipLimit: DEFAULT_IP_LIMIT,
      dailyLimit: DEFAULT_DAILY_LIMIT,
    });
    assert.deepEqual(decision, { allowed: true });
  });

  it("blocks when per-IP window limit is reached", () => {
    const decision = evaluateRateLimitCounts({
      ipCount: 5,
      dailyCount: 12,
      ipLimit: 5,
      dailyLimit: 40,
    });
    assert.equal(decision.allowed, false);
    if (!decision.allowed) {
      assert.equal(decision.reason, "ip");
      assert.equal(decision.retryAfterSec, 600);
    }
  });

  it("blocks when daily global limit is reached and prioritizes daily over ip", () => {
    const decision = evaluateRateLimitCounts({
      ipCount: 5,
      dailyCount: 40,
      ipLimit: 5,
      dailyLimit: 40,
    });
    assert.equal(decision.allowed, false);
    if (!decision.allowed) {
      assert.equal(decision.reason, "daily");
      assert.equal(decision.retryAfterSec, 3600);
    }
  });
});

describe("client IP helpers", () => {
  it("hashes IP deterministically as a 64-char hex SHA-256 without raw IP", () => {
    const h1 = hashClientIdentifier("203.0.113.10");
    const h2 = hashClientIdentifier("203.0.113.10");
    const h3 = hashClientIdentifier("203.0.113.11");
    assert.equal(h1.length, 64);
    assert.equal(h1, h2);
    assert.notEqual(h1, h3);
    assert.ok(!h1.includes("203.0.113.10"));
  });

  it("extracts first IP from x-forwarded-for, x-real-ip, or falls back to local", () => {
    const req1 = new Request("http://localhost/api/generate-quiz", {
      headers: { "x-forwarded-for": "198.51.100.1, 10.0.0.2" },
    });
    assert.equal(extractClientIp(req1), "198.51.100.1");

    const req2 = new Request("http://localhost/api/generate-quiz", {
      headers: { "x-real-ip": "192.0.2.5" },
    });
    assert.equal(extractClientIp(req2), "192.0.2.5");

    const req3 = new Request("http://localhost/api/generate-quiz");
    assert.equal(extractClientIp(req3), "local");
  });
});
