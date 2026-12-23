export type AvatarId =
  | "butter"
  | "apricot"
  | "coral"
  | "red"
  | "berry"
  | "ink";

export interface AvatarOption {
  id: AvatarId;
  label: string;
  bg: string;
  fg: string;
}

export const AVATAR_PALETTE: readonly AvatarOption[] = [
  { id: "butter", label: "Butter", bg: "#F9DC7A", fg: "#1B1B1F" },
  { id: "apricot", label: "Apricot", bg: "#F2A65A", fg: "#1B1B1F" },
  { id: "coral", label: "Coral", bg: "#EE7F62", fg: "#1B1B1F" },
  { id: "red", label: "Red", bg: "#D6331C", fg: "#FFFFFF" },
  { id: "berry", label: "Berry", bg: "#7A2E3A", fg: "#FAF0CA" },
  { id: "ink", label: "Ink", bg: "#1B1B1F", fg: "#FAF0CA" },
];

const VALID_AVATAR_IDS = new Set<string>(AVATAR_PALETTE.map((a) => a.id));

const LEGACY_MAP: Record<string, AvatarId> = {
  cream: "butter",
  sand: "apricot",
  peach: "coral",
  outline: "red",
  paper: "red",
  blue: "berry",
  "ink-cream": "ink",
  ring: "butter",
  diamond: "apricot",
  triangle: "coral",
  square: "red",
  star: "berry",
  hex: "ink",
};

const ARABIC_SCRIPT_RE = /\p{Script=Arabic}/u;

export function getAvatarByJoinIndex(joinIndex: number): AvatarOption {
  const safe = Number.isFinite(joinIndex) ? Math.floor(joinIndex) : 0;
  const idx = ((safe % AVATAR_PALETTE.length) + AVATAR_PALETTE.length) % AVATAR_PALETTE.length;
  return AVATAR_PALETTE[idx];
}

export function normalizeAvatarId(
  value?: string | null,
  fallbackIndex?: number
): AvatarId {
  if (value && VALID_AVATAR_IDS.has(value)) {
    return value as AvatarId;
  }
  if (typeof fallbackIndex === "number" && Number.isFinite(fallbackIndex)) {
    return getAvatarByJoinIndex(fallbackIndex).id;
  }
  if (value && value in LEGACY_MAP) {
    return LEGACY_MAP[value];
  }
  return AVATAR_PALETTE[0].id;
}

export function getAvatarOption(
  value?: string | null,
  fallbackIndex?: number
): AvatarOption {
  const id = normalizeAvatarId(value, fallbackIndex);
  return AVATAR_PALETTE.find((a) => a.id === id) ?? AVATAR_PALETTE[0];
}

export function getInitials(nickname?: string | null): string {
  const cleaned = nickname?.trim() ?? "";
  if (!cleaned) return "?";

  const parts = cleaned.split(/\s+/).filter(Boolean);
  const isArabic = ARABIC_SCRIPT_RE.test(cleaned);

  if (parts.length >= 2) {
    const first = Array.from(parts[0])[0] ?? "";
    const second = Array.from(parts[1])[0] ?? "";
    if (isArabic) {
      return `${first} ${second}`;
    }
    return `${first}${second}`.toUpperCase();
  }

  const chars = Array.from(parts[0]);
  if (chars.length === 1) {
    return isArabic ? chars[0] : chars[0].toUpperCase();
  }
  const pair = `${chars[0]}${chars[1]}`;
  return isArabic ? pair : pair.toUpperCase();
}
