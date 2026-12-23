import { ImageResponse } from "next/og";

export const alt = "Quizmo — Live Stage Quiz";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

const bars = [
  { letter: "A", pct: 12, correct: false },
  { letter: "B", pct: 68, correct: true },
  { letter: "C", pct: 14, correct: false },
  { letter: "D", pct: 6, correct: false },
];

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          height: "100%",
          backgroundColor: "#0E0F11",
          color: "#F4F4F5",
          fontFamily: "sans-serif",
        }}
      >
        {/* Top Signal Lime cue bar */}
        <div
          style={{
            display: "flex",
            width: "100%",
            height: 6,
            backgroundColor: "#C8F550",
          }}
        />

        {/* Main stage layout */}
        <div
          style={{
            display: "flex",
            flex: 1,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "64px 72px",
            gap: 56,
          }}
        >
          {/* Left column */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              flex: 1,
              justifyContent: "space-between",
              height: "100%",
              maxWidth: 600,
            }}
          >
            {/* Brand mark */}
            <div
              style={{
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                gap: 14,
              }}
            >
              <div
                style={{
                  display: "flex",
                  width: 14,
                  height: 14,
                  borderRadius: 999,
                  backgroundColor: "#C8F550",
                }}
              />
              <span
                style={{
                  fontSize: 30,
                  fontWeight: 600,
                  letterSpacing: "-0.02em",
                  color: "#F4F4F5",
                }}
              >
                Quizmo
              </span>
            </div>

            {/* Headline & subtitle */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 20,
              }}
            >
              <h1
                style={{
                  margin: 0,
                  fontSize: 58,
                  lineHeight: 1.08,
                  fontWeight: 600,
                  letterSpacing: "-0.03em",
                  color: "#F4F4F5",
                }}
              >
                Live rounds for the room, built to read in a palm
              </h1>
              <p
                style={{
                  margin: 0,
                  fontSize: 24,
                  lineHeight: 1.4,
                  color: "#A1A6B3",
                }}
              >
                Real-time trivia · 6-digit PIN · Mobile-first stage
              </p>
            </div>

            {/* Stack readout */}
            <div
              style={{
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                fontSize: 18,
                fontFamily: "monospace",
                color: "#6F7583",
              }}
            >
              <span>Next.js · Supabase Realtime · Tailwind</span>
            </div>
          </div>

          {/* Right column: Studio preview card */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              width: 400,
              backgroundColor: "#17191D",
              border: "1px solid #262930",
              borderRadius: 16,
              padding: 32,
              gap: 28,
            }}
          >
            {/* Room PIN readout */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 8,
                borderBottom: "1px solid #262930",
                paddingBottom: 24,
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <span
                  style={{
                    fontSize: 16,
                    color: "#A1A6B3",
                  }}
                >
                  Room PIN
                </span>
                <span
                  style={{
                    fontSize: 14,
                    fontFamily: "monospace",
                    color: "#C8F550",
                    backgroundColor: "#1E2514",
                    padding: "4px 12px",
                    borderRadius: 999,
                  }}
                >
                  Live
                </span>
              </div>
              <span
                style={{
                  fontSize: 56,
                  fontWeight: 600,
                  fontFamily: "monospace",
                  letterSpacing: "0.14em",
                  color: "#F4F4F5",
                }}
              >
                482 910
              </span>
            </div>

            {/* Compact 4-bar response distribution preview */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 14,
              }}
            >
              {bars.map((bar) => (
                <div
                  key={bar.letter}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <span
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        width: 28,
                        height: 28,
                        borderRadius: 6,
                        fontSize: 15,
                        fontWeight: 600,
                        fontFamily: "monospace",
                        backgroundColor: bar.correct ? "#C8F550" : "#131518",
                        color: bar.correct ? "#0E0F11" : "#A1A6B3",
                        border: bar.correct ? "none" : "1px solid #363B45",
                      }}
                    >
                      {bar.letter}
                    </span>
                    <span
                      style={{
                        fontSize: 16,
                        fontWeight: 600,
                        fontFamily: "monospace",
                        color: bar.correct ? "#C8F550" : "#A1A6B3",
                      }}
                    >
                      {bar.pct}%
                    </span>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      width: "100%",
                      height: 8,
                      borderRadius: 999,
                      backgroundColor: "#131518",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        width: `${bar.pct}%`,
                        height: "100%",
                        borderRadius: 999,
                        backgroundColor: bar.correct ? "#C8F550" : "#363B45",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
