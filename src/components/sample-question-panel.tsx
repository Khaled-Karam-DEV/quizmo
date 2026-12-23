"use client";

import { useEffect, useState } from "react";
import { Check, Clock, X } from "lucide-react";
import { CountdownRing } from "@/components/countdown-ring";

const SAMPLE_DURATION_SEC = 15;
const CHOICE_LETTERS = ["A", "B", "C", "D"] as const;

interface SampleQuestion {
  prompt: string;
  choices: readonly [string, string, string, string];
  correctIndex: number;
  rightText: string;
}

const SAMPLE_QUESTIONS: readonly SampleQuestion[] = [
  {
    prompt:
      "Which planet spins on its side compared to every other planet in our solar system?",
    choices: ["Mars", "Uranus", "Neptune", "Saturn"],
    correctIndex: 1,
    rightText: "Right. Uranus tilts nearly sideways.",
  },
  {
    prompt: "Which country has the longest coastline in the world?",
    choices: ["Australia", "Russia", "Canada", "Indonesia"],
    correctIndex: 2,
    rightText: "Right. Canada has over 200,000 km of coastline.",
  },
  {
    prompt: "How many hearts does an octopus have?",
    choices: ["One", "Two", "Three", "Four"],
    correctIndex: 2,
    rightText: "Right. Two pump blood to the gills and one to the body.",
  },
  {
    prompt: "Which spice gives traditional Spanish paella its yellow color?",
    choices: ["Cumin", "Saffron", "Paprika", "Cardamom"],
    correctIndex: 1,
    rightText: "Right. Saffron threads give paella its color and aroma.",
  },
  {
    prompt: "What is the chemical symbol for gold?",
    choices: ["Gd", "Go", "Ag", "Au"],
    correctIndex: 3,
    rightText: "Right. Au comes from the Latin word aurum.",
  },
  {
    prompt: "In which city was the ancient Library of Alexandria located?",
    choices: ["Athens", "Rome", "Alexandria", "Babylon"],
    correctIndex: 2,
    rightText: "Right. It stood in Alexandria, Egypt.",
  },
  {
    prompt: "Which animated Studio Ghibli film features a bathhouse for spirits?",
    choices: [
      "My Neighbor Totoro",
      "Spirited Away",
      "Princess Mononoke",
      "Ponyo",
    ],
    correctIndex: 1,
    rightText: "Right. Spirited Away won the Oscar for Best Animated Feature.",
  },
  {
    prompt: "How many keys are on a standard full-size piano?",
    choices: ["76", "84", "88", "92"],
    correctIndex: 2,
    rightText: "Right. 52 white keys and 36 black keys.",
  },
  {
    prompt: "What is the hardest naturally occurring mineral on Earth?",
    choices: ["Quartz", "Topaz", "Corundum", "Diamond"],
    correctIndex: 3,
    rightText: "Right. Diamond sits at 10 on the Mohs scale.",
  },
  {
    prompt: "Which desert is the largest hot desert in the world?",
    choices: ["Gobi", "Sahara", "Kalahari", "Arabian"],
    correctIndex: 1,
    rightText: "Right. The Sahara stretches across North Africa.",
  },
  {
    prompt: "How many players from one team are on a soccer pitch at kickoff?",
    choices: ["9", "10", "11", "12"],
    correctIndex: 2,
    rightText: "Right. Eleven players including the goalkeeper.",
  },
  {
    prompt: "Who is credited with inventing the World Wide Web in 1989?",
    choices: ["Alan Turing", "Tim Berners-Lee", "Grace Hopper", "Vint Cerf"],
    correctIndex: 1,
    rightText: "Right. Tim Berners-Lee created it at CERN.",
  },
  {
    prompt: "What is the main ingredient in traditional guacamole?",
    choices: ["Green peas", "Avocado", "Tomatillo", "Zucchini"],
    correctIndex: 1,
    rightText: "Right. Mashed ripe avocado is the base.",
  },
  {
    prompt: "Which bird is the fastest animal in a dive?",
    choices: ["Golden eagle", "Peregrine falcon", "Albatross", "Ostrich"],
    correctIndex: 1,
    rightText: "Right. Peregrine falcons dive at over 300 km/h.",
  },
  {
    prompt: "Which planet in our solar system is closest to the Sun?",
    choices: ["Venus", "Mercury", "Mars", "Jupiter"],
    correctIndex: 1,
    rightText: "Right. Mercury orbits closest to the Sun.",
  },
];

export function SampleQuestionPanel() {
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(SAMPLE_DURATION_SEC);

  const currentQuestion = SAMPLE_QUESTIONS[questionIndex];
  const rightAnswerLabel = currentQuestion.choices[currentQuestion.correctIndex];

  const isAnswered = selectedIndex !== null;
  const isTimeUp = !isAnswered && secondsLeft <= 0;
  const isLocked = isAnswered || isTimeUp;
  const isCorrect = selectedIndex === currentQuestion.correctIndex;

  useEffect(() => {
    if (isLocked) return;

    const timerId = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timerId);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      window.clearInterval(timerId);
    };
  }, [isLocked, questionIndex]);

  function handleSelect(index: number) {
    if (isLocked) return;
    setSelectedIndex(index);
  }

  function handleNext() {
    setQuestionIndex((prev) => (prev + 1) % SAMPLE_QUESTIONS.length);
    setSelectedIndex(null);
    setSecondsLeft(SAMPLE_DURATION_SEC);
  }

  const progress = Math.max(0, Math.min(1, secondsLeft / SAMPLE_DURATION_SEC));

  return (
    <section
      aria-label="Try a sample question"
      className="bg-surface p-6 sm:p-8"
    >
      <div className="flex items-center justify-between gap-4 border-b-2 border-ink/10 pb-5">
        <div>
          <h2 className="font-expanded text-lg leading-tight text-ink sm:text-xl">
            Try one question
          </h2>
          <p className="mt-1 text-base text-ink/75 tabular-nums">
            Question {questionIndex + 1} of {SAMPLE_QUESTIONS.length} · Tap an
            answer before the ring runs out.
          </p>
        </div>

        <CountdownRing
          progress={progress}
          size={60}
          strokeWidth={6}
          label={String(secondsLeft)}
          aria-hidden="true"
        />
      </div>

      <p className="mt-5 font-expanded text-xl leading-snug text-ink sm:text-2xl">
        {currentQuestion.prompt}
      </p>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {currentQuestion.choices.map((choice, index) => {
          const isPicked = selectedIndex === index;
          const isAnswer = index === currentQuestion.correctIndex;
          const showCorrectOutline = isLocked && isAnswer && !isPicked;

          let styleClasses =
            "bg-surface text-ink border-2 border-ink/20 hover:border-ink hover:bg-bg/25 cursor-pointer";

          if (isPicked && isCorrect) {
            styleClasses =
              "bg-ink text-surface border-2 border-ink cursor-default";
          } else if (isPicked && !isCorrect) {
            styleClasses =
              "bg-red text-surface border-2 border-red cursor-default";
          } else if (showCorrectOutline) {
            styleClasses =
              "bg-bg/50 text-ink border-2 border-ink cursor-default";
          } else if (isLocked) {
            styleClasses =
              "bg-surface text-ink/55 border-2 border-ink/10 cursor-default";
          }

          return (
            <button
              key={choice}
              type="button"
              disabled={isLocked}
              onClick={() => handleSelect(index)}
              aria-pressed={isPicked}
              className={`flex min-h-[56px] w-full items-center justify-between gap-3 rounded-[6px] px-4 py-3 text-left text-base font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue ${styleClasses}`}
            >
              <span className="flex min-w-0 items-center gap-3">
                <span
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] font-bold ${
                    isPicked && isCorrect
                      ? "bg-bg-start text-ink"
                      : isPicked && !isCorrect
                        ? "bg-surface text-red"
                        : showCorrectOutline
                          ? "bg-ink text-surface"
                          : "bg-bg text-ink"
                  }`}
                >
                  {CHOICE_LETTERS[index]}
                </span>
                <span className="leading-snug">{choice}</span>
              </span>

              {isLocked && isAnswer ? (
                <Check
                  className="h-5 w-5 shrink-0"
                  strokeWidth={2.5}
                  aria-label="Right answer"
                />
              ) : isPicked && !isCorrect ? (
                <X
                  className="h-5 w-5 shrink-0"
                  strokeWidth={2.5}
                  aria-label="Wrong answer"
                />
              ) : null}
            </button>
          );
        })}
      </div>

      {isLocked ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-5 flex flex-col justify-between gap-4 border-t-2 border-ink/10 pt-5 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2.5 text-base font-medium text-ink">
            {isAnswered && isCorrect ? (
              <Check
                className="mt-0.5 h-5 w-5 shrink-0 text-ink"
                strokeWidth={2.5}
              />
            ) : isTimeUp ? (
              <Clock
                className="mt-0.5 h-5 w-5 shrink-0 text-red"
                strokeWidth={2.5}
              />
            ) : (
              <X
                className="mt-0.5 h-5 w-5 shrink-0 text-ink"
                strokeWidth={2.5}
              />
            )}
            <span>
              {isAnswered && isCorrect
                ? currentQuestion.rightText
                : isTimeUp
                  ? `Time's up. The right answer is ${rightAnswerLabel}.`
                  : `Not quite. The right answer is ${rightAnswerLabel}.`}
            </span>
          </div>

          <button
            type="button"
            onClick={handleNext}
            className="min-h-11 shrink-0 cursor-pointer rounded-[6px] border-2 border-ink bg-surface px-4 text-base font-bold text-ink transition-colors hover:bg-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
          >
            Next question
          </button>
        </div>
      ) : null}
    </section>
  );
}
