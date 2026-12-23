"use client";

import { getAvatarOption, getInitials } from "@/lib/quizmo/avatars";

interface PlayerAvatarProps {
  nickname?: string | null;
  avatar?: string | null;
  size?: "sm" | "md" | "lg";
  inverted?: boolean;
  className?: string;
}

const SIZE_CLASSES = {
  sm: "h-7 w-7 text-xs",
  md: "h-9 w-9 text-sm",
  lg: "h-11 w-11 text-base",
} as const;

export function PlayerAvatar({
  nickname,
  avatar,
  size = "md",
  inverted = false,
  className = "",
}: PlayerAvatarProps) {
  const option = getAvatarOption(avatar);
  const initials = getInitials(nickname);

  const colorClasses = inverted
    ? option.id === "ink" || option.id === "ink-cream"
      ? "bg-bg-start text-ink border-2 border-bg-start"
      : `${option.bgClass} ${option.textClass} border-2 border-surface/20`
    : `${option.bgClass} ${option.textClass} border-2 ${option.borderClass}`;

  return (
    <span
      aria-hidden="true"
      className={`font-expanded inline-flex shrink-0 select-none items-center justify-center rounded-[6px] uppercase tracking-tight leading-none ${SIZE_CLASSES[size]} ${colorClasses} ${className}`}
    >
      {initials}
    </span>
  );
}
