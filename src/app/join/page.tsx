import { Suspense } from "react";
import type { Metadata } from "next";
import { PlayerJoinForm } from "@/components/player-join-form";
import { StageHeader } from "@/components/stage-header";
import { normalizePin } from "@/lib/quizmo/session";

export const metadata: Metadata = {
  title: "Join Room — Quizmo",
  description: "Enter a 6-digit room PIN and pick a nickname to join the live stage.",
};

interface JoinPageProps {
  searchParams: Promise<{ pin?: string }>;
}

async function JoinPageContent({ searchParams }: JoinPageProps) {
  const { pin } = await searchParams;
  return <PlayerJoinForm initialPin={normalizePin(pin ?? "")} />;
}

function JoinPageFallback() {
  return (
    <div className="pt-safe pb-safe flex min-h-[100dvh] flex-col bg-canvas">
      <StageHeader maxWidthClass="max-w-md" />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-8">
        <div className="h-80 animate-pulse rounded-[var(--radius-lg)] border border-hairline bg-surface" />
      </main>
    </div>
  );
}

export default function JoinPage({ searchParams }: JoinPageProps) {
  return (
    <Suspense fallback={<JoinPageFallback />}>
      <JoinPageContent searchParams={searchParams} />
    </Suspense>
  );
}
