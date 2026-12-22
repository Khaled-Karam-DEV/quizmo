import Link from "next/link";
import type { ReactNode } from "react";

interface StageHeaderProps {
  rightSlot?: ReactNode;
  maxWidthClass?: string;
}

export function StageHeader({
  rightSlot,
  maxWidthClass = "max-w-5xl",
}: StageHeaderProps) {
  return (
    <>
      <div className="h-[3px] w-full shrink-0 bg-lime" aria-hidden="true" />
      <header className="w-full border-b border-hairline">
        <div
          className={`mx-auto flex w-full ${maxWidthClass} items-center justify-between gap-4 px-5 py-4 sm:px-8 sm:py-5`}
        >
          <Link
            href="/"
            className="inline-flex min-h-10 items-center gap-2.5 rounded-[var(--radius-sm)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
          >
            <span
              className="inline-block h-2.5 w-2.5 rounded-full bg-lime"
              aria-hidden="true"
            />
            <span className="font-display text-lg font-semibold tracking-tight text-ink-primary">
              Quizmo
            </span>
          </Link>

          {rightSlot ? <div className="flex items-center gap-2">{rightSlot}</div> : null}
        </div>
      </header>
    </>
  );
}
