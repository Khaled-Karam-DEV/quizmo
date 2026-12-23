import { Suspense } from "react";
import type { Metadata } from "next";
import { HostStage } from "@/components/host-stage";
import { StageHeader } from "@/components/stage-header";
import { normalizePin } from "@/lib/quizmo/session";

export const metadata: Metadata = {
  title: "Host game — Quizmo",
  description: "Show the PIN, run each question, and share final scores.",
};

interface HostPageProps {
  params: Promise<{ pin: string }>;
  searchParams: Promise<{ demo?: string }>;
}

async function HostPageContent({ params, searchParams }: HostPageProps) {
  const { pin } = await params;
  const { demo } = await searchParams;
  return <HostStage pin={normalizePin(pin)} isDemoMode={demo === "1"} />;
}

function HostPageFallback() {
  return (
    <div className="pt-safe pb-safe flex min-h-[100dvh] flex-col bg-transparent text-ink">
      <StageHeader maxWidthClass="max-w-6xl" />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-5 py-6 sm:px-8">
        <div className="h-56 bg-surface" />
        <div className="h-44 bg-surface" />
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
