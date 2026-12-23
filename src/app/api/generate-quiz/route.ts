import { NextResponse } from "next/server";
import {
  checkAndRecordGenerationUsage,
  extractClientIp,
  hashClientIdentifier,
} from "@/lib/quizmo/rate-limit";

const GEMINI_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";

const ALLOWED_COUNTS = new Set([3, 5, 8]);
const ALLOWED_DIFFICULTIES = new Set(["easy", "medium", "hard"]);
const TIMER_PRESETS = [10, 15, 20, 30, 45, 60] as const;

interface RawGeneratedQuestion {
  prompt?: unknown;
  choices?: unknown;
  correctIndex?: unknown;
  timerSec?: unknown;
  pointsMultiplier?: unknown;
}

interface RawGeneratedQuiz {
  title?: unknown;
  description?: unknown;
  questions?: unknown;
}

function snapTimer(value: unknown): number {
  const num = typeof value === "number" && Number.isFinite(value) ? value : 15;
  let best: number = TIMER_PRESETS[1];
  let bestDiff = Math.abs(num - best);
  for (const preset of TIMER_PRESETS) {
    const diff = Math.abs(num - preset);
    if (diff < bestDiff) {
      best = preset;
      bestDiff = diff;
    }
  }
  return best;
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "Gemini API key is not set yet. Add GEMINI_API_KEY to .env.local and Vercel.",
      },
      { status: 503 }
    );
  }

  let body: {
    topic?: unknown;
    count?: unknown;
    freshSeed?: unknown;
    difficulty?: unknown;
    includeTrueFalse?: unknown;
  };
  try {
    body = (await request.json()) as {
      topic?: unknown;
      count?: unknown;
      freshSeed?: unknown;
      difficulty?: unknown;
      includeTrueFalse?: unknown;
    };
  } catch {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 }
    );
  }

  const topic = typeof body.topic === "string" ? body.topic.trim() : "";
  if (topic.length < 2 || topic.length > 120) {
    return NextResponse.json(
      { error: "Enter a topic between 2 and 120 characters." },
      { status: 400 }
    );
  }

  const clientHash = hashClientIdentifier(extractClientIp(request));
  const usage = await checkAndRecordGenerationUsage(clientHash, topic);
  if (!usage.allowed) {
    return NextResponse.json(
      { error: usage.message },
      {
        status: 429,
        headers: { "Retry-After": String(usage.retryAfterSec) },
      }
    );
  }

  const requestedCount =
    typeof body.count === "number" ? Math.round(body.count) : 5;
  const count = ALLOWED_COUNTS.has(requestedCount) ? requestedCount : 5;
  const difficulty =
    typeof body.difficulty === "string" &&
    ALLOWED_DIFFICULTIES.has(body.difficulty)
      ? body.difficulty
      : "medium";
  const includeTrueFalse = body.includeTrueFalse !== false;
  const freshSeed =
    typeof body.freshSeed === "string" && body.freshSeed.trim()
      ? body.freshSeed.trim().slice(0, 64)
      : null;

  const formatRule = includeTrueFalse
    ? '- Mix mostly 4-choice questions with 1 or 2 True/False questions (exact choices ["True", "False"]).'
    : "- Provide exactly 4 short, clear choices per question (under 90 characters each).";

  const prompt = [
    `Write a fun, accurate, general-audience trivia quiz about "${topic}".`,
    `Difficulty level: ${difficulty}.`,
    `Create exactly ${count} questions.`,
    ...(freshSeed
      ? [
          `Pick fresh, varied, less-repetitive questions for this run (run id: ${freshSeed}).`,
        ]
      : []),
    "Rules:",
    "- Every question must be factually correct with exactly one unambiguous right answer.",
    formatRule,
    "- Keep every choice under 90 characters.",
    "- Vary which choice index is correct across questions.",
    "- Set timerSec to 10 or 15 for True/False, and 15 or 20 for 4-choice questions.",
    "- Set pointsMultiplier to 2 for the final question only, and 1 for all earlier questions.",
    "- Keep the title short and catchy (under 60 characters) and the description to one short sentence.",
    "- Do not use emojis or markdown.",
  ].join("\n");

  try {
    const geminiResponse = await fetch(GEMINI_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: difficulty === "hard" ? 0.75 : 0.7,
          maxOutputTokens: 1600,
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            required: ["title", "description", "questions"],
            properties: {
              title: { type: "STRING" },
              description: { type: "STRING" },
              questions: {
                type: "ARRAY",
                items: {
                  type: "OBJECT",
                  required: [
                    "prompt",
                    "choices",
                    "correctIndex",
                    "timerSec",
                    "pointsMultiplier",
                  ],
                  properties: {
                    prompt: { type: "STRING" },
                    choices: {
                      type: "ARRAY",
                      items: { type: "STRING" },
                    },
                    correctIndex: { type: "INTEGER" },
                    timerSec: { type: "INTEGER" },
                    pointsMultiplier: { type: "INTEGER" },
                  },
                },
              },
            },
          },
        },
      }),
    });

    if (!geminiResponse.ok) {
      return NextResponse.json(
        {
          error:
            geminiResponse.status === 400 || geminiResponse.status === 403
              ? "Check your GEMINI_API_KEY configuration and try again."
              : "Could not draft a quiz right now. Try again in a moment.",
        },
        { status: 502 }
      );
    }

    const payload = (await geminiResponse.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
    };

    const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return NextResponse.json(
        { error: "No quiz came back for that topic. Try another topic." },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as RawGeneratedQuiz;
    const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions : [];

    const questions = rawQuestions
      .map((item: RawGeneratedQuestion) => {
        const qPrompt =
          typeof item.prompt === "string" ? item.prompt.trim().slice(0, 280) : "";
        const rawChoices = Array.isArray(item.choices) ? item.choices : [];
        const cleanedChoices = rawChoices
          .map((choice) =>
            typeof choice === "string" ? choice.trim().slice(0, 120) : ""
          )
          .filter(Boolean);

        let choices: string[];
        if (cleanedChoices.length === 2) {
          choices = cleanedChoices;
        } else if (cleanedChoices.length >= 4) {
          choices = cleanedChoices.slice(0, 4);
        } else {
          return null;
        }

        const correctIdx =
          typeof item.correctIndex === "number" &&
          Number.isInteger(item.correctIndex) &&
          item.correctIndex >= 0 &&
          item.correctIndex < choices.length
            ? item.correctIndex
            : 0;

        if (!qPrompt) {
          return null;
        }

        return {
          prompt: qPrompt,
          choices,
          correctIndex: correctIdx,
          timerSec: snapTimer(item.timerSec),
          pointsMultiplier: item.pointsMultiplier === 2 ? 2 : 1,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .slice(0, count);

    if (questions.length === 0) {
      return NextResponse.json(
        { error: "Could not parse questions for that topic. Try again." },
        { status: 502 }
      );
    }

    // Ensure the last question gets 2× double points for exciting finishes.
    if (questions.length >= 3 && questions.every((q) => q.pointsMultiplier === 1)) {
      questions[questions.length - 1] = {
        ...questions[questions.length - 1],
        pointsMultiplier: 2,
      };
    }

    const title =
      typeof parsed.title === "string" && parsed.title.trim()
        ? parsed.title.trim().slice(0, 140)
        : topic.slice(0, 140);
    const description =
      typeof parsed.description === "string"
        ? parsed.description.trim().slice(0, 240)
        : "";

    return NextResponse.json({ title, description, questions });
  } catch {
    return NextResponse.json(
      { error: "Could not draft a quiz right now. Try again in a moment." },
      { status: 500 }
    );
  }
}
