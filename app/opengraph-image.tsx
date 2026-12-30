import { ImageResponse } from "next/og"
import { getTotalMovieCount } from "@/lib/movies"
import { SITE_URL } from "@/lib/site"

export const alt = "Dumb Charades Movie Generator — Bollywood, Hollywood, South Indian & World Cinema"
export const size = {
  width: 1200,
  height: 630,
}
export const contentType = "image/png"

export default function OpenGraphImage() {
  const roundedCount = `${Math.floor(getTotalMovieCount() / 100) * 100}+ Curated Movies`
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
          background: "linear-gradient(135deg, #f6efe4 0%, #f1e8da 60%, #e9dcc9 100%)",
          color: "#1e1714",
          fontFamily: "Georgia, serif",
        }}
      >
        {/* Top brand row */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <div
              style={{
                width: "64px",
                height: "64px",
                borderRadius: "16px",
                background: "#b82038",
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
                stroke="#fcf9f3"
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
                fontSize: "22px",
                fontWeight: 700,
                color: "#b82038",
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                fontFamily: "system-ui, -apple-system, sans-serif",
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
              background: "rgba(184, 32, 56, 0.1)",
              border: "1px solid rgba(184, 32, 56, 0.45)",
              color: "#b82038",
              fontSize: "20px",
              fontWeight: 700,
              fontFamily: "system-ui, -apple-system, sans-serif",
            }}
          >
            {roundedCount}
          </div>
        </div>

        {/* Center hero copy with two-tone Bollywood Crimson highlight */}
        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              display: "flex",
              gap: "22px",
              fontSize: "82px",
              fontWeight: 800,
              lineHeight: 1.05,
              letterSpacing: "-0.02em",
            }}
          >
            <span style={{ color: "#1e1714" }}>Dumb</span>
            <span style={{ color: "#b82038" }}>Charades</span>
          </div>
          <div
            style={{
              display: "flex",
              fontSize: "30px",
              lineHeight: 1.38,
              color: "#574c45",
              maxWidth: "960px",
              fontFamily: "system-ui, -apple-system, sans-serif",
            }}
          >
            Bollywood (Hindi), South Indian, Hollywood &amp; World Cinema — with word counts, multi-round play, and team scores.
          </div>
        </div>

        {/* Bottom pills & host */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontFamily: "system-ui, -apple-system, sans-serif",
          }}
        >
          <div style={{ display: "flex", gap: "12px" }}>
            {["No Repeats", "Multi-Round", "Skip Limits", "Works Offline"].map((pill) => (
              <div
                key={pill}
                style={{
                  display: "flex",
                  padding: "10px 18px",
                  borderRadius: "999px",
                  background: "#fcf9f3",
                  border: "1px solid #d6c9b5",
                  fontSize: "20px",
                  fontWeight: 600,
                  color: "#3d332d",
                }}
              >
                {pill}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", fontSize: "22px", fontWeight: 700, color: "#b82038" }}>{displayHost}</div>
        </div>
      </div>
    ),
    { ...size },
  )
}
