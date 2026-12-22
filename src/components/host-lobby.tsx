"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  Check,
  Copy,
  Link2,
  Loader2,
  Play,
  Radio,
  Users,
} from "lucide-react";
import { StageHeader } from "@/components/stage-header";
import { getRoomBundleByPin, type RoomBundle } from "@/lib/quizmo/api";
import { formatPin } from "@/lib/quizmo/session";
import { createRoomChannel } from "@/lib/realtime/room-channel";
import type { PresencePlayer } from "@/lib/realtime/types";
import { getSupabaseClient } from "@/lib/supabase/client";
import type { Player } from "@/lib/supabase/types";

interface HostLobbyProps {
  pin: string;
  isDemoMode: boolean;
}

const emptySubscribe = () => () => {};

function useClientOrigin(): string {
  return useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => ""
  );
}

export function HostLobby({ pin, isDemoMode }: HostLobbyProps) {
  const isValidPin = pin.length === 6;
  const [bundle, setBundle] = useState<RoomBundle | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [presencePlayers, setPresencePlayers] = useState<PresencePlayer[]>([]);
  const [channelStatus, setChannelStatus] = useState<string>("CONNECTING");
  const [loading, setLoading] = useState(isValidPin);
  const [error, setError] = useState<string | null>(
    isValidPin ? null : "Invalid room PIN. Expected 6 digits."
  );
  const [copiedField, setCopiedField] = useState<"pin" | "link" | null>(null);
  const [startNotice, setStartNotice] = useState<string | null>(null);
  const origin = useClientOrigin();
  const joinUrl = bundle && origin ? `${origin}/join?pin=${bundle.room.pin}` : "";

  useEffect(() => {
    if (!isValidPin) return;
    let active = true;

    getRoomBundleByPin(pin)
      .then((result) => {
        if (!active) return;
        if (!result) {
          setError("Room not found. Check the 6-digit PIN or launch a new room.");
        } else {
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
  }, [isValidPin, pin]);

  useEffect(() => {
    if (!bundle) return;
    const supabase = getSupabaseClient();
    const roomId = bundle.room.id;
    const roomPin = bundle.room.pin;

    const roomChannel = createRoomChannel(supabase, roomPin, {
      presenceKey: `host:${roomId}`,
      onPresenceSync: (online) => {
        setPresencePlayers(online);
      },
      onStatusChange: (status) => {
        setChannelStatus(status);
      },
    });

    const playersChannel = supabase
      .channel(`room-players:${roomId}`)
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
  }, [bundle]);

  const onlineIds = useMemo(
    () => new Set(presencePlayers.map((player) => player.playerId)),
    [presencePlayers]
  );

  async function handleCopy(kind: "pin" | "link") {
    if (!bundle) return;
    const value = kind === "pin" ? bundle.room.pin : joinUrl || `/join?pin=${bundle.room.pin}`;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(kind);
      window.setTimeout(() => {
        setCopiedField((current) => (current === kind ? null : current));
      }, 1800);
    } catch {
      // Ignore clipboard permission errors silently.
    }
  }

  const isSubscribed = channelStatus === "SUBSCRIBED";
  const showDemoBadge = Boolean(bundle?.room.is_demo || isDemoMode);
  const shortJoinPath = bundle ? `/join?pin=${bundle.room.pin}` : "";

  return (
    <div className="pt-safe pb-safe flex min-h-[100dvh] flex-col bg-canvas">
      <StageHeader
        maxWidthClass="max-w-6xl"
        rightSlot={
          <>
            {showDemoBadge ? (
              <span className="rounded-full bg-lime-soft px-2.5 py-1 font-mono text-xs font-medium text-lime">
                Demo mode
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface px-3 py-1.5 font-mono text-xs text-ink-secondary tabular-nums">
              <Radio
                className={`h-3.5 w-3.5 ${isSubscribed ? "text-lime" : "text-ink-muted"}`}
                strokeWidth={1.75}
              />
              <span>{isSubscribed ? "Live" : "Syncing"}</span>
            </span>
          </>
        }
      />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-5 py-6 sm:px-8 sm:py-8">
        {loading ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 py-20 text-ink-secondary">
            <Loader2 className="h-6 w-6 animate-spin text-lime" strokeWidth={2} />
            <span className="text-sm">Opening live lobby…</span>
          </div>
        ) : error || !bundle ? (
          <div className="mx-auto my-12 w-full max-w-md rounded-[var(--radius-lg)] border border-hairline bg-surface p-6 text-center">
            <h1 className="font-display text-xl font-semibold text-ink-primary">
              Lobby unavailable
            </h1>
            <p className="mt-2 text-sm text-ink-secondary">
              {error ?? "This room could not be found."}
            </p>
            <Link
              href="/"
              className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] border border-border-strong bg-elevated px-4 text-sm font-medium text-ink-primary transition-colors hover:border-lime hover:text-lime"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
              <span>Back to home</span>
            </Link>
          </div>
        ) : (
          <>
            {/* Quiz Header */}
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1">
                <p className="font-mono text-xs text-ink-muted tabular-nums">
                  {bundle.questions.length}{" "}
                  {bundle.questions.length === 1 ? "question" : "questions"} · Host
                  lobby
                </p>
                <h1 className="font-display text-[clamp(1.5rem,3vw,2.25rem)] font-semibold tracking-tight text-ink-primary">
                  {bundle.quiz.title}
                </h1>
              </div>

              <Link
                href="/"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-sm)] border border-hairline bg-surface px-3 text-xs font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink-primary"
              >
                <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Exit lobby</span>
              </Link>
            </div>

            {/* Hero Stage Card: PIN + QR */}
            <section className="grid gap-6 rounded-[var(--radius-lg)] border border-hairline bg-surface p-6 sm:p-8 lg:grid-cols-[1.4fr_auto] lg:items-center">
              <div className="space-y-5">
                <div className="space-y-2">
                  <span className="text-xs font-medium tracking-wide text-ink-secondary uppercase">
                    Join with room PIN
                  </span>
                  <div className="font-mono text-[clamp(2.75rem,7vw,4.5rem)] leading-none font-semibold tracking-[0.14em] text-ink-primary tabular-nums">
                    {formatPin(bundle.room.pin)}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleCopy("pin")}
                    className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] border border-border-strong bg-elevated px-4 text-sm font-medium text-ink-primary transition-colors hover:border-lime hover:text-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
                  >
                    {copiedField === "pin" ? (
                      <Check className="h-4 w-4 text-lime" strokeWidth={2.25} />
                    ) : (
                      <Copy className="h-4 w-4 text-ink-secondary" strokeWidth={1.75} />
                    )}
                    <span>{copiedField === "pin" ? "PIN copied" : "Copy PIN"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopy("link")}
                    className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] border border-border-strong bg-elevated px-4 text-sm font-medium text-ink-primary transition-colors hover:border-lime hover:text-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime"
                  >
                    {copiedField === "link" ? (
                      <Check className="h-4 w-4 text-lime" strokeWidth={2.25} />
                    ) : (
                      <Link2 className="h-4 w-4 text-ink-secondary" strokeWidth={1.75} />
                    )}
                    <span>
                      {copiedField === "link" ? "Link copied" : "Copy join link"}
                    </span>
                  </button>
                </div>

                <p className="font-mono text-xs text-ink-muted break-all">
                  {joinUrl || shortJoinPath}
                </p>
              </div>

              <div className="flex flex-col items-center gap-3 lg:items-end">
                <div className="rounded-[var(--radius-md)] bg-white p-3">
                  {joinUrl ? (
                    <QRCodeSVG
                      value={joinUrl}
                      size={168}
                      level="M"
                      bgColor="#FFFFFF"
                      fgColor="#0E0F11"
                    />
                  ) : (
                    <div className="h-[168px] w-[168px] animate-pulse bg-neutral-200" />
                  )}
                </div>
                <span className="font-mono text-xs text-ink-muted tabular-nums">
                  {shortJoinPath}
                </span>
              </div>
            </section>

            {/* Live Player Roster */}
            <section className="flex-1 space-y-4 rounded-[var(--radius-lg)] border border-hairline bg-surface p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-4">
                <div className="flex items-center gap-2.5">
                  <Users className="h-4 w-4 text-lime" strokeWidth={1.75} />
                  <h2 className="font-display text-lg font-semibold text-ink-primary">
                    Player roster
                  </h2>
                </div>

                <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                  <span className="text-ink-primary">
                    {players.length} joined
                  </span>
                  <span className="text-ink-muted">·</span>
                  <span className="text-lime">
                    {presencePlayers.length} online
                  </span>
                </div>
              </div>

              {players.length === 0 ? (
                <div className="rounded-[var(--radius-md)] border border-dashed border-border-strong bg-inset px-5 py-10 text-center">
                  <p className="text-sm text-ink-secondary">
                    Waiting for players to scan the QR code or enter PIN{" "}
                    <span className="font-mono font-semibold text-ink-primary tabular-nums">
                      {formatPin(bundle.room.pin)}
                    </span>
                    .
                  </p>
                </div>
              ) : (
                <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {players.map((player) => {
                    const isOnline = onlineIds.has(player.id);
                    return (
                      <li
                        key={player.id}
                        className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-hairline bg-inset px-4 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                              isOnline ? "bg-lime" : "bg-ink-muted"
                            }`}
                            aria-hidden="true"
                          />
                          <span className="truncate text-sm font-medium text-ink-primary">
                            {player.nickname}
                          </span>
                        </div>
                        {player.is_bot ? (
                          <span className="shrink-0 rounded-full border border-border-strong px-2 py-0.5 font-mono text-[10px] text-ink-secondary uppercase">
                            Bot
                          </span>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Bottom Action Bar */}
            <section className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-hairline bg-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
              <div className="text-sm text-ink-secondary">
                {startNotice ? (
                  <span className="text-lime">{startNotice}</span>
                ) : (
                  <span>
                    Open <span className="font-mono text-ink-primary">{shortJoinPath}</span>{" "}
                    on a phone or another tab to test live Presence sync.
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() =>
                  setStartNotice(
                    "Lobby sync is live. Real-time question rounds and bot demo players activate in Phase 3."
                  )
                }
                className="inline-flex min-h-12 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] bg-lime px-6 font-medium text-lime-ink transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
              >
                <Play className="h-4 w-4" strokeWidth={2} />
                <span>Start quiz</span>
              </button>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
