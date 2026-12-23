"use client";

import { normalizeAvatarId } from "@/lib/quizmo/avatars";

interface PlayerAvatarProps {
  avatar?: string | null;
  size?: "sm" | "md" | "lg";
  inverted?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 24,
  md: 32,
  lg: 40,
} as const;

export function PlayerAvatar({
  avatar,
  size = "md",
  inverted = false,
  className = "",
}: PlayerAvatarProps) {
  const id = normalizeAvatarId(avatar);
  const px = SIZE_MAP[size];
  const fg = inverted ? "#FAF0CA" : "#1B1B1F";
  const accent = inverted ? "#1B1B1F" : "#FFFFFF";

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-[6px] ${
        inverted ? "bg-surface/15" : "bg-bg"
      } ${className}`}
      style={{ width: px, height: px }}
    >
      <svg
        width={Math.round(px * 0.68)}
        height={Math.round(px * 0.68)}
        viewBox="0 0 24 24"
        fill="none"
      >
        {id === "ring" ? (
          <>
            <circle cx="12" cy="12" r="8" stroke={fg} strokeWidth="3.2" />
            <circle cx="12" cy="12" r="2.6" fill={fg} />
          </>
        ) : id === "diamond" ? (
          <polygon
            points="12,3 21,12 12,21 3,12"
            fill={fg}
            stroke={fg}
            strokeWidth="1.5"
          />
        ) : id === "triangle" ? (
          <polygon
            points="12,4 21,19 3,19"
            fill={fg}
            stroke={fg}
            strokeWidth="1.5"
          />
        ) : id === "square" ? (
          <>
            <rect x="4" y="4" width="16" height="16" rx="2" fill={fg} />
            <rect x="9" y="9" width="6" height="6" fill={accent} />
          </>
        ) : id === "star" ? (
          <polygon
            points="12,2.8 14.9,8.7 21.4,9.6 16.7,14.2 17.8,20.7 12,17.6 6.2,20.7 7.3,14.2 2.6,9.6 9.1,8.7"
            fill={fg}
          />
        ) : (
          <polygon
            points="12,2.8 20,7.4 20,16.6 12,21.2 4,16.6 4,7.4"
            fill="none"
            stroke={fg}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
        )}
      </svg>
    </span>
  );
}
