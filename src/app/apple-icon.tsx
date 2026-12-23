import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#FAF0CA",
          border: "10px solid #1B1B1F",
          borderRadius: 34,
        }}
      >
        <svg
          width="136"
          height="136"
          viewBox="0 0 64 64"
          fill="none"
        >
          <circle cx="32" cy="32" r="17" stroke="#1B1B1F" strokeWidth="7" />
          <circle
            cx="32"
            cy="32"
            r="17"
            stroke="#D6331C"
            strokeWidth="7"
            strokeDasharray="36.32 106.81"
            strokeLinecap="butt"
            transform="rotate(-90 32 32)"
          />
          <line
            x1="37"
            y1="37"
            x2="50"
            y2="50"
            stroke="#1B1B1F"
            strokeWidth="7"
            strokeLinecap="butt"
          />
        </svg>
      </div>
    ),
    {
      ...size,
    }
  );
}
