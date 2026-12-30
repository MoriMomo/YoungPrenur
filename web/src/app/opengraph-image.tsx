import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "MDIP: see which tasks will run late, before it happens";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "68px 76px",
          backgroundColor: "#0b1e7a",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 44, fontWeight: 700 }}>
          <svg width="68" height="68" viewBox="0 0 64 64" fill="none" stroke="#ffffff">
            <polygon points="32,6 54.5,19 54.5,45 32,58 9.5,45 9.5,19" strokeWidth="4.6" strokeLinejoin="round" />
            <circle cx="18" cy="42" r="3.6" strokeWidth="3.2" />
            <circle cx="32" cy="32" r="3.8" strokeWidth="3.2" />
            <circle cx="46" cy="22" r="3.6" strokeWidth="3.2" />
            <path d="M21.1 39.8 26.6 35.8M35.1 29.8 40.6 25.8" strokeWidth="2.8" strokeLinecap="round" />
          </svg>
          MDIP
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <div style={{ fontSize: 78, fontWeight: 700, lineHeight: 1.12, maxWidth: 1000 }}>See which tasks will run late, before it happens</div>
          <div style={{ fontSize: 31, lineHeight: 1.45, color: "#dfe7ff", maxWidth: 960 }}>
            MDIP reads a factory&apos;s schedule, flags the tasks likely to run late and explains why. A supervisor makes the final call.
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
