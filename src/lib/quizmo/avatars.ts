export type AvatarId =
  | "ink"
  | "ink-cream"
  | "cream"
  | "sand"
  | "peach"
  | "paper";

export interface AvatarOption {
  id: AvatarId;
  label: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
}

export const AVATAR_OPTIONS: readonly AvatarOption[] = [
  {
    id: "ink",
    label: "Charcoal",
    bgClass: "bg-ink",
    textClass: "text-surface",
    borderClass: "border-ink",
  },
  {
    id: "ink-cream",
    label: "Espresso",
    bgClass: "bg-ink",
    textClass: "text-bg-start",
    borderClass: "border-ink",
  },
  {
    id: "cream",
    label: "Cream",
    bgClass: "bg-bg-start",
    textClass: "text-ink",
    borderClass: "border-ink",
  },
  {
    id: "sand",
    label: "Apricot",
    bgClass: "bg-bg-mid",
    textClass: "text-ink",
    borderClass: "border-ink",
  },
  {
    id: "peach",
    label: "Peach",
    bgClass: "bg-bg-end",
    textClass: "text-ink",
    borderClass: "border-ink",
  },
  {
    id: "paper",
    label: "Paper",
    bgClass: "bg-surface",
    textClass: "text-ink",
    borderClass: "border-ink",
  },
];

const VALID_AVATAR_IDS = new Set<string>(AVATAR_OPTIONS.map((a) => a.id));

const LEGACY_MAP: Record<string, AvatarId> = {
  blue: "ink-cream",
  red: "peach",
  outline: "paper",
  ring: "ink",
  diamond: "cream",
  triangle: "peach",
  square: "sand",
  star: "ink-cream",
  hex: "paper",
};

export function normalizeAvatarId(value?: string | null): AvatarId {
  if (!value) return "ink";
  if (VALID_AVATAR_IDS.has(value)) return value as AvatarId;
  return LEGACY_MAP[value] ?? "ink";
}

export function getAvatarOption(value?: string | null): AvatarOption {
  const id = normalizeAvatarId(value);
  return AVATAR_OPTIONS.find((a) => a.id === id) ?? AVATAR_OPTIONS[0];
}

export function getInitials(nickname?: string | null): string {
  const cleaned = nickname?.trim() ?? "";
  if (!cleaned) return "?";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}
