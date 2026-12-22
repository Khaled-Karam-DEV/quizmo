import { ArrowRight, Play, Radio } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/supabase/client";

export default function HomePage() {
  const supabaseReady = isSupabaseConfigured();

  return (
    <main className="pt-safe pb-safe flex min-h-[100dvh] flex-col bg-canvas">
      {/* Top Signal Lime Cue Bar */}
      <div className="h-[3px] w-full bg-lime" aria-hidden="true" />

      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-between px-5 py-6 sm:px-8 sm:py-10">
        {/* Header */}
        <header className="flex items-center justify-between gap-4 border-b border-hairline pb-5">
          <div className="flex items-center gap-2.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full bg-lime"
              aria-hidden="true"
            />
            <span className="font-display text-lg font-semibold tracking-tight text-ink-primary">
              Quizmo
            </span>
          </div>

          <div className="flex items-center gap-2 rounded-full border border-hairline bg-surface px-3 py-1.5 font-mono text-xs text-ink-secondary tabular-nums">
            <Radio
              className={`h-3.5 w-3.5 ${
                supabaseReady ? "text-lime" : "text-ink-muted"
              }`}
              strokeWidth={1.75}
            />
            <span>{supabaseReady ? "Backend connected" : "Awaiting Supabase env"}</span>
          </div>
        </header>

        {/* Core Stage Focus */}
        <section className="my-10 grid gap-8 lg:grid-cols-[1.25fr_0.9fr] lg:items-center">
          <div className="space-y-6">
            <h1 className="font-display text-[clamp(2rem,5vw,3.5rem)] leading-[1.08] font-semibold tracking-[-0.025em] text-ink-primary">
              Live rounds for the room, built to read in a palm.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-ink-secondary sm:text-lg">
              Launch timed trivia with a 6-digit room PIN. Players join by
              nickname on their phones with zero sign-up and stay locked to a
              shared countdown.
            </p>

            <div className="flex flex-col gap-3 pt-2 sm:flex-row">
              <button
                type="button"
                disabled
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-md)] bg-lime px-5 font-medium text-lime-ink transition-opacity disabled:cursor-not-allowed disabled:opacity-90"
              >
                <Play className="h-4 w-4" strokeWidth={2} />
                <span>Start instant demo</span>
              </button>

              <button
                type="button"
                disabled
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-md)] border border-border-strong bg-surface px-5 font-medium text-ink-primary transition-colors disabled:cursor-not-allowed disabled:opacity-80"
              >
                <span>Build a quiz</span>
                <ArrowRight className="h-4 w-4 text-ink-secondary" strokeWidth={1.75} />
              </button>
            </div>

            <p className="text-xs text-ink-muted">
              Phase 1 scaffold complete — Builder, Lobby, and Instant Demo routes arrive in Phases 2–3.
            </p>
          </div>

          {/* Room PIN Readout Card */}
          <div className="rounded-[var(--radius-lg)] border border-hairline bg-surface p-6">
            <div className="flex items-center justify-between border-b border-hairline pb-4">
              <span className="text-sm text-ink-secondary">Sample room PIN</span>
              <span className="rounded-full bg-lime-soft px-2.5 py-1 font-mono text-xs text-lime tabular-nums">
                00:20
              </span>
            </div>

            <div className="py-6 text-center">
              <div className="font-mono text-[clamp(2.5rem,7vw,3.5rem)] leading-none font-semibold tracking-[0.14em] text-ink-primary tabular-nums">
                482 910
              </div>
              <p className="mt-3 text-sm text-ink-muted">
                Channel ready · <span className="font-mono text-ink-secondary">room:482910</span>
              </p>
            </div>

            <div className="h-1 w-full overflow-hidden rounded-full bg-inset">
              <div className="h-full w-3/4 bg-lime" />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 text-xs text-ink-secondary">
              <div className="rounded-[var(--radius-sm)] border border-hairline bg-inset px-3 py-2.5">
                <div className="text-ink-muted">Schema</div>
                <div className="mt-1 font-mono text-ink-primary tabular-nums">5 tables</div>
              </div>
              <div className="rounded-[var(--radius-sm)] border border-hairline bg-inset px-3 py-2.5">
                <div className="text-ink-muted">Sync events</div>
                <div className="mt-1 font-mono text-ink-primary tabular-nums">5 broadcast</div>
              </div>
            </div>
          </div>
        </section>

        {/* Minimal Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4 text-xs text-ink-muted">
          <span>Quizmo · Live Stage Edition</span>
          <span className="font-mono tabular-nums">Next.js · Tailwind · Supabase</span>
        </footer>
      </div>
    </main>
  );
}
