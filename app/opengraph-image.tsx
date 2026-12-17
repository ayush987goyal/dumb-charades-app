import { ImageResponse } from "next/og"
import { TOTAL_MOVIE_COUNT } from "@/lib/movies"
import { SITE_URL } from "@/lib/site"

export const alt = "Dumb Charades Movie Generator — Bollywood, Hollywood, South Indian & World Cinema"
export const size = {
  width: 1200,
  height: 630,
}
export const contentType = "image/png"

export default function OpenGraphImage() {
  const roundedCount = `${Math.floor(TOTAL_MOVIE_COUNT / 100) * 100}+ Curated Movies`
  const displayHost = SITE_URL.replace(/^https?:\/\//, "")

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          background: "linear-gradient(135deg, #0b0e14 0%, #151923 55%, #23160c 100%)",
          color: "#f8fafc",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        {/* Top brand row */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <div
              style={{
                width: "64px",
                height: "64px",
                borderRadius: "18px",
                background: "rgba(249, 115, 22, 0.16)",
                border: "2px solid rgba(249, 115, 22, 0.5)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg
                width="34"
                height="34"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#f97316"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect width="18" height="18" x="3" y="3" rx="2" />
                <path d="M7 3v18" />
                <path d="M3 7.5h4" />
                <path d="M3 12h18" />
                <path d="M3 16.5h4" />
                <path d="M17 3v18" />
                <path d="M17 7.5h4" />
                <path d="M17 16.5h4" />
              </svg>
            </div>
            <div
              style={{
                display: "flex",
                fontSize: "24px",
                fontWeight: 700,
                color: "#fb923c",
                letterSpacing: "0.06em",
                textTransform: "uppercase",
              }}
            >
              Free Party Game &amp; Timer
            </div>
          </div>
          <div
            style={{
              display: "flex",
              padding: "10px 20px",
              borderRadius: "999px",
              background: "rgba(249, 115, 22, 0.18)",
              border: "1px solid rgba(249, 115, 22, 0.45)",
              color: "#fdba74",
              fontSize: "22px",
              fontWeight: 700,
            }}
          >
            {roundedCount}
          </div>
        </div>

        {/* Center hero copy */}
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div
            style={{
              display: "flex",
              fontSize: "76px",
              fontWeight: 800,
              lineHeight: 1.05,
              letterSpacing: "-0.03em",
              color: "#ffffff",
            }}
          >
            Dumb Charades
          </div>
          <div
            style={{
              display: "flex",
              fontSize: "32px",
              lineHeight: 1.35,
              color: "#cbd5e1",
              maxWidth: "960px",
            }}
          >
            Bollywood (Hindi), South Indian, Hollywood &amp; World Cinema — with word counts, multi-round play, and team scores.
          </div>
        </div>

        {/* Bottom pills & host */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: "14px" }}>
            {["No Repeats", "Multi-Round", "Skip Limits", "Works Offline"].map((pill) => (
              <div
                key={pill}
                style={{
                  display: "flex",
                  padding: "10px 18px",
                  borderRadius: "12px",
                  background: "rgba(255, 255, 255, 0.06)",
                  border: "1px solid rgba(255, 255, 255, 0.14)",
                  fontSize: "21px",
                  fontWeight: 600,
                  color: "#e2e8f0",
                }}
              >
                {pill}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", fontSize: "22px", fontWeight: 600, color: "#fb923c" }}>{displayHost}</div>
        </div>
      </div>
    ),
    { ...size },
  )
}
