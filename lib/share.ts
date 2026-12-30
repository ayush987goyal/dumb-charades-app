import type { PlayerStanding, TeamId } from "./types"
import { getTotalMovieCount } from "./movies"
import { SITE_URL } from "./site"

export interface ShareScoreboardInput {
  gameMode: "individual" | "team"
  currentRound: number
  teamScores: Record<TeamId, number> | null
  standings: PlayerStanding[]
  playerName: string
  score: number
  accuracy: number
  siteUrl?: string
}

/**
 * Formats a compact, WhatsApp-friendly Wordle-style scoreboard message for sharing after a turn or round.
 */
export function buildShareText({
  gameMode,
  currentRound,
  teamScores,
  standings,
  playerName,
  score,
  accuracy,
  siteUrl = SITE_URL,
}: ShareScoreboardInput): string {
  const movieLabel = `${Math.floor(getTotalMovieCount() / 100) * 100}+`
  const footer = `Play free (${movieLabel} movies): ${siteUrl}`

  if (standings.length <= 1) {
    const pts = score === 1 ? "1 pt" : `${score} pts`
    return `🎬 Dumb Charades — ${playerName} scored ${pts} (${accuracy}% accuracy)!\n\n${footer}`
  }

  const header =
    currentRound > 1 ? `🎬 Dumb Charades Night (Round ${currentRound})` : "🎬 Dumb Charades Night"

  if (gameMode === "team" && teamScores) {
    const { A, B } = teamScores
    const scoreLine =
      A === B
        ? `🤝 Team A: ${A} · Team B: ${B} (Tie!)`
        : A > B
          ? `🏆 Team A: ${A} · Team B: ${B}`
          : `Team A: ${A} · 🏆 Team B: ${B}`

    const top = standings[0]
    const topLine = top
      ? `⭐ Top Player: ${top.name} (${top.score} ${top.score === 1 ? "pt" : "pts"})`
      : null

    return [header, scoreLine, topLine, "", footer].filter((line) => line !== null).join("\n")
  }

  const medals = ["🥇", "🥈", "🥉"]
  const topRows = standings.slice(0, 3).map((p, idx) => {
    const pts = p.score === 1 ? "1 pt" : `${p.score} pts`
    return `${medals[idx]} ${p.name} — ${pts}`
  })

  return [header, ...topRows, "", footer].join("\n")
}

export async function shareOrCopyText(text: string): Promise<"shared" | "copied" | "cancelled" | "failed"> {
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({
        title: "Dumb Charades Scoreboard",
        text,
      })
      return "shared"
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return "cancelled"
      }
      // Fall through to clipboard if native share is unavailable or rejected in this context.
    }
  }

  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return "copied"
    } catch {
      // Fall through to legacy textarea fallback
    }
  }

  if (typeof document !== "undefined") {
    try {
      const textarea = document.createElement("textarea")
      textarea.value = text
      textarea.setAttribute("readonly", "")
      textarea.style.position = "fixed"
      textarea.style.opacity = "0"
      document.body.appendChild(textarea)
      textarea.select()
      const ok = document.execCommand("copy")
      document.body.removeChild(textarea)
      return ok ? "copied" : "failed"
    } catch {
      return "failed"
    }
  }

  return "failed"
}
