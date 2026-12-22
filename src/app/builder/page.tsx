import type { Metadata } from "next";
import { QuizBuilder } from "@/components/quiz-builder";

export const metadata: Metadata = {
  title: "Build a Quiz — Quizmo",
  description: "Create timed 4-choice quiz rounds and launch a live 6-digit PIN room.",
};

export default function BuilderPage() {
  return <QuizBuilder />;
}
