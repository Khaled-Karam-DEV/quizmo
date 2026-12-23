import type {
  REALTIME_SUBSCRIBE_STATES,
  RealtimeChannel,
  RealtimeChannelSendResponse,
  SupabaseClient,
} from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import type {
  PresencePlayer,
  RoomBroadcastEvent,
  RoomBroadcastEventMap,
} from "./types";

const ROOM_BROADCAST_EVENTS: RoomBroadcastEvent[] = [
  "question_start",
  "answer_submitted",
  "answer_lock",
  "reveal_results",
  "leaderboard",
  "podium",
  "player_removed",
  "reaction",
  "timer_pause",
  "room_settings",
];

export type RoomBroadcastHandlers = {
  [K in RoomBroadcastEvent]?: (payload: RoomBroadcastEventMap[K]) => void;
};

export interface CreateRoomChannelOptions {
  presenceKey?: string;
  handlers?: RoomBroadcastHandlers;
  onPresenceSync?: (players: PresencePlayer[]) => void;
  onStatusChange?: (status: REALTIME_SUBSCRIBE_STATES) => void;
}

export interface RoomChannelHandle {
  channel: RealtimeChannel;
  channelName: string;
  broadcast: <K extends RoomBroadcastEvent>(
    event: K,
    payload: RoomBroadcastEventMap[K]
  ) => Promise<RealtimeChannelSendResponse>;
  trackPresence: (player: PresencePlayer) => Promise<void>;
  unsubscribe: () => Promise<void>;
}

/**
 * Returns the canonical Supabase Realtime channel name for a 6-digit room PIN.
 */
export function getRoomChannelName(pin: string): string {
  return `room:${pin.trim()}`;
}

function isPresencePlayer(value: unknown): value is PresencePlayer {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.playerId === "string" &&
    typeof candidate.nickname === "string" &&
    typeof candidate.isBot === "boolean" &&
    typeof candidate.joinedAt === "string"
  );
}

function extractSortedPresencePlayers(channel: RealtimeChannel): PresencePlayer[] {
  const state = channel.presenceState<Record<string, unknown>>();
  const byId = new Map<string, PresencePlayer>();

  for (const entries of Object.values(state)) {
    for (const entry of entries) {
      if (isPresencePlayer(entry)) {
        const existing = byId.get(entry.playerId);
        if (!existing || entry.joinedAt < existing.joinedAt) {
          byId.set(entry.playerId, entry);
        }
      }
    }
  }

  return Array.from(byId.values()).sort((a, b) =>
    a.joinedAt.localeCompare(b.joinedAt)
  );
}

/**
 * Subscribes to a room's Broadcast and Presence channel (`room:<pin>`).
 */
export function createRoomChannel(
  supabase: SupabaseClient<Database>,
  pin: string,
  options: CreateRoomChannelOptions = {}
): RoomChannelHandle {
  const channelName = getRoomChannelName(pin);
  const channel = supabase.channel(channelName, {
    config: {
      broadcast: { self: true },
      presence: {
        key: options.presenceKey ?? crypto.randomUUID(),
      },
    },
  });

  if (options.handlers) {
    for (const eventName of ROOM_BROADCAST_EVENTS) {
      const handler = options.handlers[eventName];
      if (!handler) continue;
      channel.on("broadcast", { event: eventName }, (message) => {
        if (message && "payload" in message) {
          (handler as (payload: unknown) => void)(message.payload);
        }
      });
    }
  }

  if (options.onPresenceSync) {
    const syncCallback = options.onPresenceSync;
    channel.on("presence", { event: "sync" }, () => {
      syncCallback(extractSortedPresencePlayers(channel));
    });
  }

  channel.subscribe((status) => {
    options.onStatusChange?.(status);
  });

  return {
    channel,
    channelName,
    async broadcast<K extends RoomBroadcastEvent>(
      event: K,
      payload: RoomBroadcastEventMap[K]
    ) {
      return channel.send({
        type: "broadcast",
        event,
        payload,
      });
    },
    async trackPresence(player: PresencePlayer) {
      await channel.track(player);
    },
    async unsubscribe() {
      await supabase.removeChannel(channel);
    },
  };
}

/**
 * Server-anchored countdown helper so host and players stay aligned across devices.
 */
export function getRemainingMs(
  questionStartedAt: string,
  timerSec: number,
  nowMs: number = Date.now()
): number {
  const startMs = Date.parse(questionStartedAt);
  if (Number.isNaN(startMs) || timerSec <= 0) return 0;
  const deadlineMs = startMs + timerSec * 1000;
  return Math.max(0, deadlineMs - nowMs);
}

/**
 * Speed-weighted scoring helper (max 1,000 base points + small capped streak bonus).
 * Optional `multiplier` supports 2× Double Points questions.
 */
export function calculateSpeedPoints(
  elapsedMs: number,
  timerSec: number,
  isCorrect: boolean,
  streak: number = 0,
  multiplier: number = 1
): number {
  if (!isCorrect || timerSec <= 0) return 0;
  const totalMs = timerSec * 1000;
  const clampedElapsed = Math.min(Math.max(0, elapsedMs), totalMs);
  const speedRatio = 1 - clampedElapsed / totalMs;
  const basePoints = Math.round(500 + 500 * speedRatio);
  const streakBonus = Math.min(Math.max(0, streak), 5) * 40;
  const factor = multiplier === 2 ? 2 : 1;
  return (basePoints + streakBonus) * factor;
}
