import { MOVIES_BY_CATEGORY, type MovieCategory } from "./movies"
import type { ActiveGameSession } from "./types"

const MOVIES_HISTORY_KEY = "charades_completed_movies"
const ACTIVE_SESSION_KEY = "charades_active_session_v2"
const SESSION_TTL_MS = 12 * 60 * 60 * 1000 // Expire abandoned sessions after 12 hours

const VALID_CATEGORIES = new Set<string>(Object.keys(MOVIES_BY_CATEGORY))
const VALID_SCREENS = new Set<string>(["playerEntry", "playing", "results"])

export function getCompletedMovies(): string[] {
  if (typeof window === "undefined") return []
  try {
    const data = localStorage.getItem(MOVIES_HISTORY_KEY)
    const parsed = data ? JSON.parse(data) : []
    return Array.isArray(parsed) ? parsed.filter((t): t is string => typeof t === "string") : []
  } catch {
    return []
  }
}

export function saveCompletedMovies(movieTitles: string[]): void {
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(MOVIES_HISTORY_KEY, JSON.stringify(movieTitles))
    } catch {
      // Ignore storage quota / private-browsing errors
    }
  }
}

export function addCompletedMovies(movieTitles: string[]): void {
  if (movieTitles.length === 0) return
  const existing = getCompletedMovies()
  const updated = [...new Set([...existing, ...movieTitles])]
  saveCompletedMovies(updated)
}

export function removeCompletedMovies(movieTitles: string[]): void {
  if (movieTitles.length === 0) return
  const toRemove = new Set(movieTitles)
  const updated = getCompletedMovies().filter((title) => !toRemove.has(title))
  saveCompletedMovies(updated)
}

export function clearMovieHistory(): void {
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(MOVIES_HISTORY_KEY)
    } catch {
      // Ignore storage errors
    }
  }
}

function isValidSession(raw: unknown): raw is ActiveGameSession {
  if (!raw || typeof raw !== "object") return false
  const s = raw as Partial<ActiveGameSession>
  if (s.version !== 2) return false
  if (typeof s.savedAt !== "number" || Date.now() - s.savedAt > SESSION_TTL_MS) return false
  if (typeof s.screen !== "string" || !VALID_SCREENS.has(s.screen)) return false
  if (!s.gameConfig || typeof s.gameConfig !== "object") return false
  if (typeof s.gameConfig.timePerRound !== "number" || s.gameConfig.timePerRound <= 0) return false
  if (s.gameConfig.gameMode !== "team" && s.gameConfig.gameMode !== "individual") return false
  if (s.gameConfig.maxSkips !== null && (typeof s.gameConfig.maxSkips !== "number" || s.gameConfig.maxSkips < 0)) {
    return false
  }
  if (!Array.isArray(s.gameConfig.categories) || s.gameConfig.categories.length === 0) return false
  if (!s.gameConfig.categories.every((c): c is MovieCategory => typeof c === "string" && VALID_CATEGORIES.has(c))) {
    return false
  }
  if (typeof s.playerName !== "string") return false
  if (s.currentPlayerId !== null && typeof s.currentPlayerId !== "string") return false
  if (!Array.isArray(s.roster) || !Array.isArray(s.turns) || !Array.isArray(s.roundQueue)) return false
  if (typeof s.currentRound !== "number" || s.currentRound < 1) return false
  if (typeof s.queueIndex !== "number" || s.queueIndex < 0) return false
  if (s.currentTeam !== "A" && s.currentTeam !== "B") return false
  if (s.screen === "results" && !s.gameResults) return false
  if (s.screen === "playing" && (!s.activeTurn || typeof s.activeTurn.endTimeMs !== "number")) return false
  if (
    !Array.isArray(s.sessionSeenMovieTitles) ||
    !s.sessionSeenMovieTitles.every((t): t is string => typeof t === "string")
  ) {
    return false
  }
  return true
}

export function getActiveSession(): ActiveGameSession | null {
  if (typeof window === "undefined") return null
  try {
    const raw = localStorage.getItem(ACTIVE_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!isValidSession(parsed)) {
      localStorage.removeItem(ACTIVE_SESSION_KEY)
      return null
    }
    return parsed
  } catch {
    try {
      localStorage.removeItem(ACTIVE_SESSION_KEY)
    } catch {
      // Ignore storage errors
    }
    return null
  }
}

export function saveActiveSession(session: Omit<ActiveGameSession, "version" | "savedAt">): void {
  if (typeof window === "undefined") return
  try {
    const payload: ActiveGameSession = {
      ...session,
      version: 2,
      savedAt: Date.now(),
    }
    localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(payload))
  } catch {
    // Ignore storage quota / private-browsing errors
  }
}

export function clearActiveSession(): void {
  if (typeof window === "undefined") return
  try {
    localStorage.removeItem(ACTIVE_SESSION_KEY)
  } catch {
    // Ignore storage errors
  }
}
