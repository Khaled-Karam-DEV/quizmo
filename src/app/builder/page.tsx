import type { Metadata } from "next";
import { QuizBuilder } from "@/components/quiz-builder";

export const metadata: Metadata = {
  title: "Create a quiz — Quizmo",
  description: "Write your questions, set the timer, and host a live quiz game.",
};

export default function BuilderPage() {
  return <QuizBuilder />;
}
