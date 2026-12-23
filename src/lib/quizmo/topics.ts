export const TOPIC_RUN_PREFIX = "[topic-run] ";

export type QuizDifficulty = "easy" | "medium" | "hard";

export interface DifficultyOption {
  id: QuizDifficulty;
  label: string;
}

export const DIFFICULTY_OPTIONS: readonly DifficultyOption[] = [
  { id: "easy", label: "Easy" },
  { id: "medium", label: "Medium" },
  { id: "hard", label: "Hard" },
];

export function normalizeDifficulty(value?: string | null): QuizDifficulty {
  if (value === "easy" || value === "medium" || value === "hard") {
    return value;
  }
  return "medium";
}

export function encodeTopicRunDescription(
  topic: string,
  difficulty: QuizDifficulty,
  description: string = ""
): string {
  const safeTopic = topic.trim().replace(/\|/g, " ").slice(0, 120);
  const safeDesc = description.trim().slice(0, 140);
  return `${TOPIC_RUN_PREFIX}${difficulty}|${safeTopic}${safeDesc ? `|${safeDesc}` : ""}`;
}

export function parseTopicRunDescription(
  description: string | null | undefined
): { topic: string; difficulty: QuizDifficulty } | null {
  if (!description || !description.startsWith(TOPIC_RUN_PREFIX)) {
    return null;
  }
  const rest = description.slice(TOPIC_RUN_PREFIX.length);
  const parts = rest.split("|");
  if (parts.length < 2) {
    return null;
  }
  const difficulty = normalizeDifficulty(parts[0]);
  const topic = parts[1].trim();
  if (!topic) return null;
  return { topic, difficulty };
}

export interface FeaturedQuizCard {
  id: string;
  title: string;
  subtitle: string;
  coverSrc: string;
  coverAlt: string;
  mode: "fixed-demo" | "live-topic";
  fixedQuizId?: string;
  fallbackQuizId?: string;
  topicPrompt?: string;
  questionCount: number;
}

export const FEATURED_QUIZ_CARDS: readonly FeaturedQuizCard[] = [
  {
    id: "hire-khaled",
    title: "Why hire Khaled?",
    subtitle: "A quick look at how Khaled scopes, builds, and ships real products.",
    coverSrc: "/covers/hire-khaled.jpg",
    coverAlt: "Flat editorial illustration of a designer laptop, phone, mug, and stopwatch ring",
    mode: "fixed-demo",
    fixedQuizId: "11111111-1111-4111-8111-111111111111",
    questionCount: 5,
  },
  {
    id: "general-knowledge",
    title: "General Knowledge",
    subtitle: "Fresh mix of geography, animals, history, and culture every game.",
    coverSrc: "/covers/general-knowledge.jpg",
    coverAlt: "Flat editorial illustration of a globe, open book, and compass",
    mode: "live-topic",
    fallbackQuizId: "22222222-2222-4222-8222-222222222222",
    topicPrompt:
      "General knowledge trivia mixing geography, nature, animals, history, and everyday culture",
    questionCount: 5,
  },
  {
    id: "movie-night",
    title: "Movie Night",
    subtitle: "New cinema trivia on directors, classics, and iconic scenes.",
    coverSrc: "/covers/movie-night.jpg",
    coverAlt: "Flat editorial illustration of a film clapperboard, reel, and popcorn box",
    mode: "live-topic",
    fallbackQuizId: "33333333-3333-4333-8333-333333333333",
    topicPrompt:
      "Movies and cinema trivia covering classic films, animated favorites, directors, and famous scenes",
    questionCount: 5,
  },
  {
    id: "world-food",
    title: "World Food Tour",
    subtitle: "Fresh questions on global dishes, spices, and street food.",
    coverSrc: "/covers/world-food.jpg",
    coverAlt: "Flat editorial illustration of a ceramic noodle bowl, spices, and citrus wedge",
    mode: "live-topic",
    fallbackQuizId: "44444444-4444-4444-8444-444444444444",
    topicPrompt:
      "World food trivia covering famous dishes, spices, desserts, and street food from around the globe",
    questionCount: 5,
  },
  {
    id: "space-science",
    title: "Space & Science",
    subtitle: "New questions on planets, physics, and discoveries every time.",
    coverSrc: "/covers/space-science.jpg",
    coverAlt: "Flat editorial illustration of a ringed planet, retro rocket, and crescent moon",
    mode: "live-topic",
    topicPrompt:
      "Space and science trivia covering planets, astronomy, inventions, and fun physics facts",
    questionCount: 5,
  },
];
