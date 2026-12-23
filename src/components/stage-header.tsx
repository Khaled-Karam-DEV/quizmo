import Link from "next/link";
import type { ReactNode } from "react";
import { QuizmoLogo } from "@/components/quizmo-logo";

interface StageHeaderProps {
  rightSlot?: ReactNode;
  maxWidthClass?: string;
}

export function StageHeader({
  rightSlot,
  maxWidthClass = "max-w-6xl",
}: StageHeaderProps) {
  return (
    <header className="w-full bg-transparent">
      <div
        className={`mx-auto flex w-full ${maxWidthClass} items-center justify-between gap-4 px-5 py-4 sm:px-8 sm:py-5`}
      >
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-[6px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
        >
          <QuizmoLogo size="md" />
        </Link>

        {rightSlot ? (
          <div className="flex items-center gap-4">{rightSlot}</div>
        ) : null}
      </div>
    </header>
  );
}
