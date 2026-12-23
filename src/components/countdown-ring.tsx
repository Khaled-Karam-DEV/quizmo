interface CountdownRingProps {
  /** Fraction of time remaining, between 0 and 1. */
  progress: number;
  /** Rendered width and height in px. */
  size?: number;
  /** Ring stroke width in SVG viewBox units (64x64). */
  strokeWidth?: number;
  /** Optional centered tabular readout (e.g. seconds left). */
  label?: string;
  /** "timer" renders in red countdown mode; "logo" renders the Quizmo Q mark. */
  variant?: "timer" | "logo";
  className?: string;
}

const VIEWBOX = 64;
const CENTER = 32;
const RADIUS = 23;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function CountdownRing({
  progress,
  size = 56,
  strokeWidth = 7,
  label,
  variant = "timer",
  className = "",
}: CountdownRingProps) {
  const clamped = Math.max(0, Math.min(1, progress));
  const dashOffset = CIRCUMFERENCE * (1 - clamped);

  if (variant === "logo") {
    return (
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`}
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          stroke="var(--color-ink)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          stroke="var(--color-red)"
          strokeWidth={strokeWidth}
          strokeDasharray={`${CIRCUMFERENCE * 0.34} ${CIRCUMFERENCE}`}
          strokeLinecap="butt"
          transform={`rotate(-90 ${CENTER} ${CENTER})`}
        />
        {/* Clock-hand Q tail at ~4:30 extending cleanly past the ring */}
        <line
          x1={38}
          y1={38}
          x2={56}
          y2={56}
          stroke="var(--color-ink)"
          strokeWidth={strokeWidth}
          strokeLinecap="butt"
        />
      </svg>
    );
  }

  // Elapsed angle moves clockwise from 12 o'clock (-90deg in SVG coordinates).
  const elapsed = 1 - clamped;
  const angleRad = (elapsed * 360 - 90) * (Math.PI / 180);
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);

  const handStart = label ? RADIUS - 2 : 0;
  const handEnd = label ? RADIUS + 7 : RADIUS - 6;

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`}
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          stroke="var(--color-ink)"
          strokeOpacity={0.16}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          stroke="var(--color-red)"
          strokeWidth={strokeWidth}
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={dashOffset}
          strokeLinecap="butt"
          transform={`rotate(-90 ${CENTER} ${CENTER})`}
          className="transition-[stroke-dashoffset] duration-100 ease-linear"
        />
        <line
          x1={CENTER + cos * handStart}
          y1={CENTER + sin * handStart}
          x2={CENTER + cos * handEnd}
          y2={CENTER + sin * handEnd}
          stroke="var(--color-red)"
          strokeWidth={Math.max(4, strokeWidth - 2)}
          strokeLinecap="butt"
        />
        {!label ? (
          <circle cx={CENTER} cy={CENTER} r={4} fill="var(--color-ink)" />
        ) : null}
      </svg>
      {label !== undefined ? (
        <span className="font-expanded absolute inset-0 flex items-center justify-center tabular-nums leading-none text-ink" style={{ fontSize: Math.max(14, Math.round(size * 0.34)) }}>
          {label}
        </span>
      ) : null}
    </div>
  );
}
