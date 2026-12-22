"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, LogOut, Radio, Users } from "lucide-react";
import { StageHeader } from "@/components/stage-header";
import { getRoomBundleByPin, type RoomBundle } from "@/lib/quizmo/api";
import {
  clearPlayerSession,
  formatPin,
  loadPlayerSession,
  type PlayerSession,
} from "@/lib/quizmo/session";
import { createRoomChannel } from "@/lib/realtime/room-channel";
import { getSupabaseClient } from "@/lib/supabase/client";
import type { Player } from "@/lib/supabase/types";

interface PlayerLobbyProps {
  pin: string;
}

export function PlayerLobby({ pin }: PlayerLobbyProps) {
  const router = useRouter();
  const [session, setSession] = useState<PlayerSession | null>(null);
  const [bundle, setBundle] = useState<RoomBundle | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [channelStatus, setChannelStatus] = useState<string>("CONNECTING");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const existing = loadPlayerSession(pin);
    if (!existing) {
      router.replace(`/join?pin=${pin}`);
      return;
    }

    let active = true;
    getRoomBundleByPin(pin)
      .then((result) => {
        if (!active) return;
        if (!result) {
          setError("This room is no longer available.");
        } else {
          setSession(existing);
          setBundle(result);
          setPlayers(result.players);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load room.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [pin, router]);

  useEffect(() => {
    if (!bundle || !session) return;
    const supabase = getSupabaseClient();
    const roomId = bundle.room.id;

    const roomChannel = createRoomChannel(supabase, bundle.room.pin, {
      presenceKey: session.playerId,
      onStatusChange: (status) => {
        setChannelStatus(status);
        if (status === "SUBSCRIBED") {
          void roomChannel.trackPresence({
            playerId: session.playerId,
            nickname: session.nickname,
            isBot: false,
            joinedAt: session.joinedAt,
          });
        }
      },
    });

    const playersChannel = supabase
      .channel(`player-lobby-roster:${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "players",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          const inserted = payload.new as Player;
          if (!inserted?.id) return;
          setPlayers((prev) => {
            if (prev.some((player) => player.id === inserted.id)) {
              return prev;
            }
            return [...prev, inserted];
          });
        }
      )
      .subscribe();

    return () => {
      void roomChannel.unsubscribe();
      void supabase.removeChannel(playersChannel);
    };
  }, [bundle, session]);

  function handleLeave() {
    clearPlayerSession(pin);
    router.push("/");
  }

  const isConnected = channelStatus === "SUBSCRIBED";

  return (
    <div className="pt-safe pb-safe flex min-h-[100dvh] flex-col bg-canvas">
      <StageHeader
        maxWidthClass="max-w-md"
        rightSlot={
          <span className="rounded-full border border-hairline bg-surface px-3 py-1 font-mono text-xs font-medium text-ink-primary tabular-nums">
            PIN {formatPin(pin)}
          </span>
        }
      />

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-between gap-6 px-5 py-6">
        {loading ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-ink-secondary">
            <Loader2 className="h-6 w-6 animate-spin text-lime" strokeWidth={2} />
            <span className="text-sm">Connecting to stage…</span>
          </div>
        ) : error || !bundle || !session ? (
          <div className="my-auto rounded-[var(--radius-lg)] border border-hairline bg-surface p-6 text-center">
            <h1 className="font-display text-xl font-semibold text-ink-primary">
              Connection issue
            </h1>
            <p className="mt-2 text-sm text-ink-secondary">
              {error ?? "Could not join this lobby."}
            </p>
            <Link
              href={`/join?pin=${pin}`}
              className="mt-6 inline-flex min-h-11 items-center justify-center rounded-[var(--radius-md)] border border-border-strong bg-elevated px-4 text-sm font-medium text-ink-primary"
            >
              Rejoin room
            </Link>
          </div>
        ) : (
          <>
            <section className="space-y-4">
              {/* Connection Pill */}
              <div className="flex items-center justify-center">
                <span className="inline-flex items-center gap-2 rounded-full border border-hairline bg-surface px-3.5 py-1.5 font-mono text-xs text-ink-secondary">
                  <Radio
                    className={`h-3.5 w-3.5 ${
                      isConnected ? "text-lime" : "text-ink-muted"
                    }`}
                    strokeWidth={1.75}
                  />
                  <span>
                    {isConnected
                      ? "Connected · Waiting for host"
                      : "Connecting to room…"}
                  </span>
                </span>
              </div>

              {/* Player confirmation card */}
              <div className="rounded-[var(--radius-lg)] border border-hairline bg-surface p-6 text-center">
                <p className="text-xs font-medium tracking-wide text-lime uppercase">
                  You&apos;re in
                </p>
                <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-ink-primary break-words">
                  {session.nickname}
                </h1>
                <p className="mt-3 text-sm text-ink-secondary">
                  {bundle.quiz.title}
                </p>
                <p className="mt-1 font-mono text-xs text-ink-muted tabular-nums">
                  {bundle.questions.length}{" "}
                  {bundle.questions.length === 1 ? "question" : "questions"} · Watch
                  this screen when the round begins
                </p>
              </div>

              {/* Roster Summary */}
              <div className="rounded-[var(--radius-lg)] border border-hairline bg-surface p-5">
                <div className="flex items-center justify-between border-b border-hairline pb-3">
                  <div className="flex items-center gap-2 text-sm font-medium text-ink-primary">
                    <Users className="h-4 w-4 text-lime" strokeWidth={1.75} />
                    <span>In the room</span>
                  </div>
                  <span className="font-mono text-xs text-ink-secondary tabular-nums">
                    {players.length} {players.length === 1 ? "player" : "players"}
                  </span>
                </div>

                <div className="mt-3.5 flex flex-wrap gap-2">
                  {players.map((player) => {
                    const isSelf = player.id === session.playerId;
                    return (
                      <span
                        key={player.id}
                        className={`rounded-full border px-3 py-1 text-xs font-medium ${
                          isSelf
                            ? "border-lime bg-lime-soft text-lime"
                            : "border-hairline bg-inset text-ink-secondary"
                        }`}
                      >
                        {player.nickname}
                        {isSelf ? " (you)" : ""}
                      </span>
                    );
                  })}
                </div>
              </div>
            </section>

            <button
              type="button"
              onClick={handleLeave}
              className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] border border-hairline bg-surface px-4 text-sm font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.75} />
              <span>Leave room</span>
            </button>
          </>
        )}
      </main>
    </div>
  );
}
