import { createHash } from "node:crypto";
import { getSupabaseClient, isSupabaseConfigured } from "../supabase/client.ts";

export const DEFAULT_IP_LIMIT = 5;
export const DEFAULT_IP_WINDOW_MS = 10 * 60 * 1000;
export const DEFAULT_DAILY_LIMIT = 40;
export const DEFAULT_DAILY_WINDOW_MS = 24 * 60 * 60 * 1000;

export interface RateLimitEvaluationInput {
  ipCount: number;
  dailyCount: number;
  ipLimit?: number;
  dailyLimit?: number;
}

export type RateLimitDecision =
  | { allowed: true }
  | {
      allowed: false;
      reason: "ip" | "daily";
      retryAfterSec: number;
      message: string;
    };

const memByClient = new Map<string, number[]>();
let memGlobal: number[] = [];

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "local";
}

export function hashClientIdentifier(rawIp: string): string {
  return createHash("sha256").update(rawIp.trim() || "local").digest("hex");
}

export function evaluateRateLimitCounts({
  ipCount,
  dailyCount,
  ipLimit = DEFAULT_IP_LIMIT,
  dailyLimit = DEFAULT_DAILY_LIMIT,
}: RateLimitEvaluationInput): RateLimitDecision {
  if (dailyCount >= dailyLimit) {
    return {
      allowed: false,
      reason: "daily",
      retryAfterSec: 3600,
      message:
        "Daily AI quiz limit reached. Try again later or build a quiz manually.",
    };
  }

  if (ipCount >= ipLimit) {
    return {
      allowed: false,
      reason: "ip",
      retryAfterSec: 600,
      message: `You reached the short-term AI quiz limit (${ipLimit} per 10 minutes). Wait a few minutes or build a quiz manually.`,
    };
  }

  return { allowed: true };
}

function pruneTimestamps(list: number[], cutoffMs: number): number[] {
  return list.filter((ts) => ts >= cutoffMs);
}

export async function checkAndRecordGenerationUsage(
  clientHash: string,
  topic: string
): Promise<RateLimitDecision> {
  const now = Date.now();
  const ipLimit = parsePositiveInt(process.env.GEMINI_IP_LIMIT, DEFAULT_IP_LIMIT);
  const dailyLimit = parsePositiveInt(
    process.env.GEMINI_DAILY_LIMIT,
    DEFAULT_DAILY_LIMIT
  );

  const ipCutoffMs = now - DEFAULT_IP_WINDOW_MS;
  const dailyCutoffMs = now - DEFAULT_DAILY_WINDOW_MS;

  const clientEvents = pruneTimestamps(
    memByClient.get(clientHash) ?? [],
    ipCutoffMs
  );
  memByClient.set(clientHash, clientEvents);
  memGlobal = pruneTimestamps(memGlobal, dailyCutoffMs);

  let dbIpCount = 0;
  let dbDailyCount = 0;

  if (isSupabaseConfigured()) {
    try {
      const supabase = getSupabaseClient();
      const [ipRes, dailyRes] = await Promise.all([
        supabase
          .from("ai_generation_logs")
          .select("id", { count: "exact", head: true })
          .eq("client_hash", clientHash)
          .gte("created_at", new Date(ipCutoffMs).toISOString()),
        supabase
          .from("ai_generation_logs")
          .select("id", { count: "exact", head: true })
          .gte("created_at", new Date(dailyCutoffMs).toISOString()),
      ]);

      if (!ipRes.error && typeof ipRes.count === "number") {
        dbIpCount = ipRes.count;
      }
      if (!dailyRes.error && typeof dailyRes.count === "number") {
        dbDailyCount = dailyRes.count;
      }
    } catch {
      // Fall back to in-memory counts if Supabase lookup fails transiently.
    }
  }

  const decision = evaluateRateLimitCounts({
    ipCount: Math.max(clientEvents.length, dbIpCount),
    dailyCount: Math.max(memGlobal.length, dbDailyCount),
    ipLimit,
    dailyLimit,
  });

  if (!decision.allowed) {
    return decision;
  }

  clientEvents.push(now);
  memByClient.set(clientHash, clientEvents);
  memGlobal.push(now);

  if (isSupabaseConfigured()) {
    try {
      const supabase = getSupabaseClient();
      await supabase.from("ai_generation_logs").insert({
        client_hash: clientHash,
        topic: topic.trim().slice(0, 120) || "general",
      });
    } catch {
      // Keep request working if logging fails transiently.
    }
  }

  return { allowed: true };
}
