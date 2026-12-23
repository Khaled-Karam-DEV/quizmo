import { Suspense } from "react";
import type { Metadata } from "next";
import { PlayerStage } from "@/components/player-stage";
import { StageHeader } from "@/components/stage-header";
import { normalizePin } from "@/lib/quizmo/session";

export const metadata: Metadata = {
  title: "Play — Quizmo",
  description: "Answer each question on your phone and follow the scores.",
};

interface PlayPageProps {
  params: Promise<{ pin: string }>;
}

async function PlayPageContent({ params }: PlayPageProps) {
  const { pin } = await params;
  return <PlayerStage pin={normalizePin(pin)} />;
}

function PlayPageFallback() {
  return (
    <div className="pt-safe pb-safe flex min-h-[100dvh] flex-col bg-transparent text-ink">
      <StageHeader maxWidthClass="max-w-lg" />
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-5 py-6">
        <div className="h-64 bg-surface" />
      </main>
    </div>
  );
}

export default function PlayPage({ params }: PlayPageProps) {
  return (
    <Suspense fallback={<PlayPageFallback />}>
      <PlayPageContent params={params} />
    </Suspense>
  );
}
