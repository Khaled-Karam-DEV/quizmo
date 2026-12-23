"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle } from "lucide-react";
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
      setError("Enter all 6 digits of the PIN.");
      return;
    }
    if (!trimmedNickname) {
      setError("Enter a name to join.");
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const bundle = await getRoomBundleByPin(normalizedPin);
      if (!bundle) {
        setError("No game with that PIN. Check the host's screen and try again.");
        setSubmitting(false);
        return;
      }
      if (bundle.room.status === "ended") {
        setError("That game has already ended.");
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
    } catch {
      setError("Could not join that game right now. Try again.");
      setSubmitting(false);
    }
  }

  return (
    <div className="pt-safe pb-safe flex min-h-[100dvh] flex-col bg-transparent text-ink">
      <StageHeader
        maxWidthClass="max-w-lg"
        rightSlot={
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center rounded-[6px] border-2 border-ink bg-surface px-4 text-base font-bold text-ink transition-colors hover:bg-ink hover:text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
          >
            Home
          </Link>
        }
      />

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-5 py-8">
        <section className="bg-surface p-6 sm:p-8">
          <h1 className="font-expanded text-3xl leading-tight text-ink">
            Join a game
          </h1>
          <p className="mt-2 text-base text-ink/80">
            Enter the PIN from the host screen and pick your name.
          </p>

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
            <div className="space-y-2">
              <label
                htmlFor="join-pin"
                className="block text-base font-bold text-ink"
              >
                Game PIN
              </label>
              <input
                id="join-pin"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={12}
                value={formatPin(pin)}
                onChange={(event) => {
                  setPin(normalizePin(event.target.value));
                  if (error) setError(null);
                }}
                aria-invalid={error ? "true" : "false"}
                className="font-expanded min-h-14 w-full rounded-[6px] border-2 border-ink bg-surface px-4 text-center text-2xl tracking-[0.14em] text-ink tabular-nums focus-visible:border-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor="join-nickname"
                className="block text-base font-bold text-ink"
              >
                Your name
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
                className="min-h-14 w-full rounded-[6px] border-2 border-ink bg-surface px-4 text-lg font-medium text-ink focus-visible:border-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
              />
            </div>

            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 border-l-4 border-ink bg-bg px-4 py-3 text-base font-medium text-ink"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2.25} />
                <span>{error}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="min-h-14 w-full cursor-pointer rounded-[6px] bg-ink px-6 text-lg font-bold text-surface transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Joining..." : "Join game"}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
