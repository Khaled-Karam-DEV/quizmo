import { ImageResponse } from "next/og";

export const alt = "Quizmo — Live Quiz Game";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          background:
            "linear-gradient(135deg, #FAF0CA 0%, #F6D8AE 52%, #F2B8A2 100%)",
          color: "#1B1B1F",
          fontFamily: "sans-serif",
          padding: "72px 80px",
          gap: 64,
        }}
      >
        {/* Left: Wordmark & headline */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            justifyContent: "space-between",
            height: "100%",
            maxWidth: 580,
          }}
        >
          {/* Logo lockup */}
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
            }}
          >
            <svg width="56" height="56" viewBox="0 0 64 64" fill="none">
              <circle cx="32" cy="32" r="23" stroke="#1B1B1F" strokeWidth="8" />
              <circle
                cx="32"
                cy="32"
                r="23"
                stroke="#D6331C"
                strokeWidth="8"
                strokeDasharray="49 145"
                transform="rotate(-90 32 32)"
              />
              <line x1="38" y1="38" x2="56" y2="56" stroke="#1B1B1F" strokeWidth="8" />
            </svg>
            <span
              style={{
                fontSize: 52,
                fontWeight: 800,
                letterSpacing: "-0.03em",
                color: "#1B1B1F",
              }}
            >
              uizmo
            </span>
          </div>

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
                fontSize: 64,
                lineHeight: 1.04,
                fontWeight: 800,
                letterSpacing: "-0.025em",
                color: "#1B1B1F",
              }}
            >
              Got a PIN? Jump in.
            </h1>
            <p
              style={{
                margin: 0,
                fontSize: 28,
                lineHeight: 1.35,
                fontWeight: 500,
                color: "#1B1B1F",
              }}
            >
              Host a quiz on the big screen. Everyone plays on their phone.
            </p>
          </div>
        </div>

        {/* Right: White flat question card */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: 420,
            backgroundColor: "#FFFFFF",
            padding: 40,
            gap: 28,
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
            <span style={{ fontSize: 22, fontWeight: 700, color: "#1B1B1F" }}>
              Try one question
            </span>
            <svg width="56" height="56" viewBox="0 0 64 64" fill="none">
              <circle
                cx="32"
                cy="32"
                r="23"
                stroke="#1B1B1F"
                strokeOpacity="0.16"
                strokeWidth="7"
              />
              <circle
                cx="32"
                cy="32"
                r="23"
                stroke="#D6331C"
                strokeWidth="7"
                strokeDasharray="108 145"
                transform="rotate(-90 32 32)"
              />
              <line x1="32" y1="32" x2="32" y2="16" stroke="#D6331C" strokeWidth="5" />
            </svg>
          </div>

          <p
            style={{
              margin: 0,
              fontSize: 28,
              lineHeight: 1.25,
              fontWeight: 800,
              color: "#1B1B1F",
            }}
          >
            Which planet spins on its side?
          </p>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                gap: 14,
                padding: "14px 18px",
                borderRadius: 6,
                border: "2px solid #1B1B1F",
                fontSize: 22,
                fontWeight: 700,
                color: "#1B1B1F",
              }}
            >
              <span>A</span>
              <span>Mars</span>
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                gap: 14,
                padding: "14px 18px",
                borderRadius: 6,
                backgroundColor: "#1F4FD8",
                fontSize: 22,
                fontWeight: 700,
                color: "#FFFFFF",
              }}
            >
              <span>B</span>
              <span>Uranus</span>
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
