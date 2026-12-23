"use client";

import { getAvatarOption } from "@/lib/quizmo/avatars";
import { getInitials } from "@/lib/quizmo/avatars";

interface PlayerAvatarProps {
  nickname?: string | null;
  avatar?: string | null;
  joinIndex?: number;
  inverted?: boolean;
  className?: string;
}

export function PlayerAvatar({
  nickname,
  avatar,
  joinIndex,
  inverted = false,
  className = "",
}: PlayerAvatarProps) {
  const option = getAvatarOption(avatar, joinIndex);
  const initials = getInitials(nickname);
  const borderClass =
    inverted && option.id === "ink" ? "border-[#FAF0CA]" : "border-ink";

  return (
    <span
      aria-hidden="true"
      dir="auto"
      style={{
        backgroundColor: option.bg,
        color: option.fg,
      }}
      className={`font-expanded inline-flex h-9 w-9 shrink-0 select-none items-center justify-center overflow-hidden rounded-[8px] border-2 px-1 text-[14px] leading-none uppercase tracking-tight sm:h-11 sm:w-11 ${borderClass} ${className}`}
    >
      {initials}
    </span>
  );
}
