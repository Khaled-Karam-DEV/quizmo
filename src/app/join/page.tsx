import { Suspense } from "react";
import type { Metadata } from "next";
import { PlayerJoinForm } from "@/components/player-join-form";
import { StageHeader } from "@/components/stage-header";
import { normalizePin } from "@/lib/quizmo/session";

export const metadata: Metadata = {
  title: "Join a game — Quizmo",
  description: "Enter the 6-digit PIN from the host screen and pick your name.",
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
    <div className="pt-safe pb-safe flex min-h-[100dvh] flex-col bg-transparent text-ink">
      <StageHeader maxWidthClass="max-w-lg" />
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-5 py-8">
        <div className="h-80 bg-surface" />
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
