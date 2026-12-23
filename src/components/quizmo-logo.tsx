import { CountdownRing } from "@/components/countdown-ring";

interface QuizmoLogoProps {
  /** Height scale of the wordmark. */
  size?: "sm" | "md" | "lg";
}

const sizeMap = {
  sm: { ring: 28, stroke: 8, text: "text-2xl" },
  md: { ring: 34, stroke: 8, text: "text-3xl" },
  lg: { ring: 44, stroke: 8, text: "text-4xl" },
} as const;

export function QuizmoLogo({ size = "md" }: QuizmoLogoProps) {
  const { ring, stroke, text } = sizeMap[size];

  return (
    <span className="inline-flex items-center select-none" aria-label="Quizmo">
      <CountdownRing
        variant="logo"
        progress={0.66}
        size={ring}
        strokeWidth={stroke}
        className="-mr-0.5 shrink-0"
      />
      <span
        className={`font-expanded ${text} leading-none tracking-[-0.03em] text-ink`}
      >
        uizmo
      </span>
    </span>
  );
}
