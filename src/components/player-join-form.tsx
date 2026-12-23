"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { PlayerAvatar } from "@/components/player-avatar";
import { StageHeader } from "@/components/stage-header";
import { getRoomBundleByPin, joinRoomAsPlayer } from "@/lib/quizmo/api";
import { AVATAR_OPTIONS, type AvatarId } from "@/lib/quizmo/avatars";
import {
  formatPin,
  normalizePin,
  savePlayerSession,
} from "@/lib/quizmo/session";
import {
  pickBalancedTeam,
  TEAM_OPTIONS,
  type TeamId,
} from "@/lib/quizmo/teams";

interface PlayerJoinFormProps {
  initialPin: string;
}

export function PlayerJoinForm({ initialPin }: PlayerJoinFormProps) {
  const router = useRouter();
  const [pin, setPin] = useState(initialPin);
  const [nickname, setNickname] = useState("");
  const [avatar, setAvatar] = useState<AvatarId>("ink");
  const [teamMode, setTeamMode] = useState(false);
  const [preferredTeam, setPreferredTeam] = useState<TeamId | "auto">("auto");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const normalizedPin = normalizePin(pin);

  useEffect(() => {
    if (normalizedPin.length !== 6) {
      return;
    }
    let active = true;
    getRoomBundleByPin(normalizedPin)
      .then((bundle) => {
        if (!active || !bundle) return;
        setTeamMode(Boolean(bundle.room.team_mode));
      })
      .catch(() => {
        // Ignore preview lookup errors; submit handles validation.
      });
    return () => {
      active = false;
    };
  }, [normalizedPin]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const digits = normalizePin(pin);
    const trimmedNickname = nickname.trim();

    if (digits.length !== 6) {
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
      const bundle = await getRoomBundleByPin(digits);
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
      if (bundle.room.is_locked) {
        setError("This room is locked by the host.");
        setSubmitting(false);
        return;
      }

      const assignedTeam = bundle.room.team_mode
        ? pickBalancedTeam(
            bundle.players,
            preferredTeam === "auto" ? null : preferredTeam
          )
        : null;

      const player = await joinRoomAsPlayer(bundle.room.id, trimmedNickname, {
        avatar,
        team: assignedTeam,
      });

      savePlayerSession({
        playerId: player.id,
        roomId: bundle.room.id,
        pin: bundle.room.pin,
        nickname: player.nickname,
        avatar: player.avatar,
        team: player.team,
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
                  const next = normalizePin(event.target.value);
                  setPin(next);
                  if (next.length < 6) setTeamMode(false);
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

            <fieldset className="space-y-2">
              <legend className="text-base font-bold text-ink">
                Pick a badge color
              </legend>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {AVATAR_OPTIONS.map((option) => {
                  const selected = avatar === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-label={option.label}
                      aria-pressed={selected}
                      onClick={() => setAvatar(option.id)}
                      className={`flex min-h-12 cursor-pointer items-center justify-center rounded-[6px] border-2 p-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue ${
                        selected
                          ? "border-blue bg-blue/10"
                          : "border-ink/20 bg-surface hover:border-ink"
                      }`}
                    >
                      <PlayerAvatar
                        nickname={nickname.trim() || "ME"}
                        avatar={option.id}
                        size="md"
                      />
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {teamMode ? (
              <fieldset className="space-y-2">
                <legend className="text-base font-bold text-ink">
                  Pick a team
                </legend>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-pressed={preferredTeam === "auto"}
                    onClick={() => setPreferredTeam("auto")}
                    className={`min-h-11 cursor-pointer rounded-[6px] border-2 px-4 text-base font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue ${
                      preferredTeam === "auto"
                        ? "border-ink bg-ink text-surface"
                        : "border-ink/25 bg-surface text-ink hover:border-ink"
                    }`}
                  >
                    Auto
                  </button>
                  {TEAM_OPTIONS.map((option) => {
                    const selected = preferredTeam === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setPreferredTeam(option.id)}
                        className={`min-h-11 cursor-pointer rounded-[6px] border-2 px-4 text-base font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue ${
                          selected
                            ? `${option.badgeBg} ${option.badgeText} ${option.borderClass}`
                            : "border-ink/25 bg-surface text-ink hover:border-ink"
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ) : null}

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
