"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import { StageHeader } from "@/components/stage-header";
import { getRoomBundleByPin, joinRoomAsPlayer } from "@/lib/quizmo/api";
import {
  formatPin,
  normalizePin,
  savePlayerSession,
} from "@/lib/quizmo/session";

interface PlayerJoinFormProps {
  initialPin: string;
}

export function PlayerJoinForm({ initialPin }: PlayerJoinFormProps) {
  const router = useRouter();
  const [pin, setPin] = useState(initialPin);
  const [nickname, setNickname] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedPin = normalizePin(pin);
    const trimmedNickname = nickname.trim();

    if (normalizedPin.length !== 6) {
      setError("Enter a valid 6-digit room PIN.");
      return;
    }
    if (!trimmedNickname) {
      setError("Choose a nickname to join the stage.");
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const bundle = await getRoomBundleByPin(normalizedPin);
      if (!bundle) {
        setError("Room not found. Check the 6-digit PIN.");
        setSubmitting(false);
        return;
      }
      if (bundle.room.status === "ended") {
        setError("This room has ended.");
        setSubmitting(false);
        return;
      }

      const player = await joinRoomAsPlayer(bundle.room.id, trimmedNickname);
      savePlayerSession({
        playerId: player.id,
        roomId: bundle.room.id,
        pin: bundle.room.pin,
        nickname: player.nickname,
        joinedAt: player.joined_at,
      });

      router.push(`/play/${bundle.room.pin}`);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not join this room."
      );
      setSubmitting(false);
    }
  }

  return (
    <div className="pt-safe pb-safe flex min-h-[100dvh] flex-col bg-canvas">
      <StageHeader
        maxWidthClass="max-w-md"
        rightSlot={
          <Link
            href="/"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-sm)] border border-hairline bg-surface px-3 text-xs font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Home</span>
          </Link>
        }
      />

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-8">
        <section className="rounded-[var(--radius-lg)] border border-hairline bg-surface p-6">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
              Join stage
            </h1>
            <p className="text-sm text-ink-secondary">
              No sign-up needed. Enter the host PIN and your stage name.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div className="space-y-2">
              <label
                htmlFor="join-pin"
                className="block text-xs font-medium text-ink-secondary"
              >
                Room PIN
              </label>
              <input
                id="join-pin"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={7}
                value={formatPin(pin)}
                onChange={(event) => {
                  setPin(normalizePin(event.target.value));
                  if (error) setError(null);
                }}
                placeholder="482 910"
                className="min-h-14 w-full rounded-[var(--radius-md)] border border-border-strong bg-inset px-4 text-center font-mono text-2xl font-semibold tracking-[0.18em] text-ink-primary placeholder:text-ink-muted/60 focus-visible:border-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime/40 tabular-nums"
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor="join-nickname"
                className="block text-xs font-medium text-ink-secondary"
              >
                Nickname
              </label>
              <input
                id="join-nickname"
                type="text"
                autoComplete="nickname"
                maxLength={28}
                value={nickname}
                onChange={(event) => {
                  setNickname(event.target.value);
                  if (error) setError(null);
                }}
                placeholder="Your stage name"
                className="min-h-12 w-full rounded-[var(--radius-md)] border border-border-strong bg-inset px-4 text-base text-ink-primary placeholder:text-ink-muted focus-visible:border-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime/40"
              />
            </div>

            {error ? (
              <p
                role="alert"
                className="rounded-[var(--radius-sm)] border border-error/30 bg-error-soft px-3.5 py-2.5 text-sm text-error"
              >
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] bg-lime px-5 font-medium text-lime-ink transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
              ) : null}
              <span>{submitting ? "Joining…" : "Join stage"}</span>
              {!submitting ? (
                <ArrowRight className="h-4 w-4" strokeWidth={2} />
              ) : null}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
