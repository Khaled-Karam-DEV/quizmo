export type AvatarId =
  | "ring"
  | "diamond"
  | "triangle"
  | "square"
  | "star"
  | "hex";

export interface AvatarOption {
  id: AvatarId;
  label: string;
}

export const AVATAR_OPTIONS: readonly AvatarOption[] = [
  { id: "ring", label: "Ring" },
  { id: "diamond", label: "Diamond" },
  { id: "triangle", label: "Triangle" },
  { id: "square", label: "Square" },
  { id: "star", label: "Star" },
  { id: "hex", label: "Hexagon" },
];

const VALID_AVATAR_IDS = new Set<string>(AVATAR_OPTIONS.map((a) => a.id));

export function normalizeAvatarId(value?: string | null): AvatarId {
  if (value && VALID_AVATAR_IDS.has(value)) {
    return value as AvatarId;
  }
  return "ring";
}
