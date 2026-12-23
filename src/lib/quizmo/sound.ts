export type SoundKind = "tick" | "lock" | "reveal" | "podium" | "join";

const SOUND_PREF_KEY = "quizmo:sound-enabled";

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedCtx) {
      sharedCtx = new AudioCtx();
    }
    if (sharedCtx.state === "suspended") {
      void sharedCtx.resume().catch(() => {
        // Autoplay policy may block until next gesture.
      });
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

export function isSoundEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(SOUND_PREF_KEY);
    if (raw === null) return true;
    return raw === "1";
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SOUND_PREF_KEY, enabled ? "1" : "0");
    if (enabled) {
      getAudioContext();
    }
  } catch {
    // Ignore storage errors silently.
  }
}

function playTone(
  ctx: AudioContext,
  frequency: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType = "triangle",
  gainPeak: number = 0.08
): void {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playSound(kind: SoundKind): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    switch (kind) {
      case "tick":
        playTone(ctx, 880, 0, 0.06, "square", 0.035);
        break;
      case "lock":
        playTone(ctx, 420, 0, 0.09, "triangle", 0.07);
        playTone(ctx, 320, 0.06, 0.11, "triangle", 0.06);
        break;
      case "reveal":
        playTone(ctx, 523.25, 0, 0.14, "triangle", 0.08);
        playTone(ctx, 659.25, 0.08, 0.18, "triangle", 0.08);
        break;
      case "podium":
        playTone(ctx, 523.25, 0, 0.16, "triangle", 0.08);
        playTone(ctx, 659.25, 0.11, 0.16, "triangle", 0.08);
        playTone(ctx, 783.99, 0.22, 0.18, "triangle", 0.09);
        playTone(ctx, 1046.5, 0.34, 0.32, "triangle", 0.09);
        break;
      case "join":
        playTone(ctx, 587.33, 0, 0.08, "sine", 0.055);
        playTone(ctx, 880, 0.06, 0.1, "sine", 0.05);
        break;
    }
  } catch {
    // Fail silently if audio context errors.
  }
}
