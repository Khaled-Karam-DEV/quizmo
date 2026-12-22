import { Suspense } from "react";
import type { Metadata } from "next";
import { HostLobby } from "@/components/host-lobby";
import { StageHeader } from "@/components/stage-header";
import { normalizePin } from "@/lib/quizmo/session";

export const metadata: Metadata = {
  title: "Host Lobby — Quizmo",
  description: "Share the 6-digit room PIN or QR code and watch players join live.",
};

interface HostPageProps {
  params: Promise<{ pin: string }>;
  searchParams: Promise<{ demo?: string }>;
}

async function HostPageContent({ params, searchParams }: HostPageProps) {
  const { pin } = await params;
  const { demo } = await searchParams;
  return <HostLobby pin={normalizePin(pin)} isDemoMode={demo === "1"} />;
}

function HostPageFallback() {
  return (
    <div className="pt-safe pb-safe flex min-h-[100dvh] flex-col bg-canvas">
      <StageHeader maxWidthClass="max-w-6xl" />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-5 py-6 sm:px-8 sm:py-8">
        <div className="h-56 animate-pulse rounded-[var(--radius-lg)] border border-hairline bg-surface" />
        <div className="h-44 animate-pulse rounded-[var(--radius-lg)] border border-hairline bg-surface" />
      </main>
    </div>
  );
}

export default function HostPage({ params, searchParams }: HostPageProps) {
  return (
    <Suspense fallback={<HostPageFallback />}>
      <HostPageContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
