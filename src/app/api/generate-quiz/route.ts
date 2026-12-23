import { NextResponse } from "next/server";

const GEMINI_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";

const ALLOWED_COUNTS = new Set([3, 5, 8]);
const TIMER_PRESETS = [10, 15, 20, 30, 45, 60] as const;

interface RawGeneratedQuestion {
  prompt?: unknown;
  choices?: unknown;
  correctIndex?: unknown;
  timerSec?: unknown;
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

  let body: { topic?: unknown; count?: unknown; freshSeed?: unknown };
  try {
    body = (await request.json()) as {
      topic?: unknown;
      count?: unknown;
      freshSeed?: unknown;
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

  const requestedCount =
    typeof body.count === "number" ? Math.round(body.count) : 5;
  const count = ALLOWED_COUNTS.has(requestedCount) ? requestedCount : 5;
  const freshSeed =
    typeof body.freshSeed === "string" && body.freshSeed.trim()
      ? body.freshSeed.trim().slice(0, 64)
      : null;

  const prompt = [
    `Write a fun, accurate, general-audience trivia quiz about "${topic}".`,
    `Create exactly ${count} multiple-choice questions.`,
    ...(freshSeed
      ? [
          `Pick fresh, varied, less-repetitive questions for this run (run id: ${freshSeed}).`,
        ]
      : []),
    "Rules:",
    "- Every question must be factually correct with exactly one unambiguous right answer.",
    "- Provide exactly 4 short, clear choices per question (under 90 characters each).",
    "- Vary which choice index (0 to 3) is correct across questions.",
    "- Set timerSec to 15 or 20 depending on reading length.",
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
          temperature: 0.7,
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
                  required: ["prompt", "choices", "correctIndex", "timerSec"],
                  properties: {
                    prompt: { type: "STRING" },
                    choices: {
                      type: "ARRAY",
                      items: { type: "STRING" },
                    },
                    correctIndex: { type: "INTEGER" },
                    timerSec: { type: "INTEGER" },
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
        const choices = rawChoices
          .slice(0, 4)
          .map((choice) =>
            typeof choice === "string" ? choice.trim().slice(0, 120) : ""
          );
        const correctIdx =
          typeof item.correctIndex === "number" &&
          Number.isInteger(item.correctIndex) &&
          item.correctIndex >= 0 &&
          item.correctIndex <= 3
            ? item.correctIndex
            : 0;

        if (!qPrompt || choices.length !== 4 || choices.some((c) => !c)) {
          return null;
        }

        return {
          prompt: qPrompt,
          choices: choices as [string, string, string, string],
          correctIndex: correctIdx,
          timerSec: snapTimer(item.timerSec),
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
