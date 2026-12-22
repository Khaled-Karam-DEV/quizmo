import { Suspense } from "react";
import type { Metadata } from "next";
import { PlayerLobby } from "@/components/player-lobby";
import { StageHeader } from "@/components/stage-header";
import { normalizePin } from "@/lib/quizmo/session";

export const metadata: Metadata = {
  title: "Waiting Lobby — Quizmo",
  description: "Connected to the live Quizmo stage. Waiting for the host to start.",
};

interface PlayPageProps {
  params: Promise<{ pin: string }>;
}

async function PlayPageContent({ params }: PlayPageProps) {
  const { pin } = await params;
  return <PlayerLobby pin={normalizePin(pin)} />;
}

function PlayPageFallback() {
  return (
    <div className="pt-safe pb-safe flex min-h-[100dvh] flex-col bg-canvas">
      <StageHeader maxWidthClass="max-w-md" />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-6">
        <div className="h-64 animate-pulse rounded-[var(--radius-lg)] border border-hairline bg-surface" />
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
