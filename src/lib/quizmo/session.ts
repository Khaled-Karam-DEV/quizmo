export interface PlayerSession {
  playerId: string;
  roomId: string;
  pin: string;
  nickname: string;
  avatar: string;
  team: string | null;
  joinedAt: string;
}

const SESSION_KEY_PREFIX = "quizmo:player:";

function getSessionKey(pin: string): string {
  return `${SESSION_KEY_PREFIX}${normalizePin(pin)}`;
}

/**
 * Strips non-digit characters and caps the PIN at 6 digits.
 */
export function normalizePin(input: string): string {
  return input.replace(/\D/g, "").slice(0, 6);
}

/**
 * Formats a numeric PIN string as "482 910" for studio display.
 */
export function formatPin(pin: string): string {
  const digits = normalizePin(pin);
  if (digits.length <= 3) return digits;
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}

export function savePlayerSession(session: PlayerSession): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      getSessionKey(session.pin),
      JSON.stringify(session)
    );
  } catch {
    // Ignore storage quota or private-mode errors silently.
  }
}

export function loadPlayerSession(pin: string): PlayerSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(getSessionKey(pin));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PlayerSession>;
    if (
      typeof parsed.playerId !== "string" ||
      typeof parsed.roomId !== "string" ||
      typeof parsed.pin !== "string" ||
      typeof parsed.nickname !== "string" ||
      typeof parsed.joinedAt !== "string"
    ) {
      return null;
    }
    return {
      playerId: parsed.playerId,
      roomId: parsed.roomId,
      pin: normalizePin(parsed.pin),
      nickname: parsed.nickname,
      avatar: typeof parsed.avatar === "string" ? parsed.avatar : "ring",
      team: typeof parsed.team === "string" ? parsed.team : null,
      joinedAt: parsed.joinedAt,
    };
  } catch {
    return null;
  }
}

export function clearPlayerSession(pin: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(getSessionKey(pin));
  } catch {
    // Ignore storage errors silently.
  }
}
