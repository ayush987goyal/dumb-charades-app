import { MOVIES_BY_CATEGORY, type MovieCategory } from "./movies"
import type { ActiveGameSession, ActiveTurnSnapshot, TurnRecord } from "./types"

const MOVIES_HISTORY_KEY = "charades_completed_movies"
const ACTIVE_SESSION_KEY = "charades_active_session_v2"
const ACTIVE_TURN_KEY = "charades_active_turn_v2"
const SESSION_TTL_MS = 12 * 60 * 60 * 1000 // Expire abandoned sessions after 12 hours
const QUOTA_BACKOFF_MS = 10_000

const VALID_CATEGORIES = new Set<string>(Object.keys(MOVIES_BY_CATEGORY))
const VALID_SCREENS = new Set<string>(["playerEntry", "playing", "results"])

interface QuotaGuard {
  failedAt: number
  storageLength: number
  sizeHint: number
}

let historyQuotaGuard: QuotaGuard | null = null
let sessionQuotaGuard: QuotaGuard | null = null
let activeTurnQuotaGuard: QuotaGuard | null = null
let preferCompactedSession = false
let compactedSessionStorageLength = 0

function safeLocalStorageLength(): number {
  try {
    return localStorage.length
  } catch {
    return 0
  }
}

function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false
  const e = err as { name?: string; code?: number }
  return (
    e.name === "QuotaExceededError" ||
    e.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    e.code === 22 ||
    e.code === 1014
  )
}

function shouldSkipForQuota(guard: QuotaGuard | null, sizeHint: number): boolean {
  if (!guard) return false
  if (Date.now() - guard.failedAt >= QUOTA_BACKOFF_MS) return false
  if (safeLocalStorageLength() < guard.storageLength) return false
  return sizeHint >= guard.sizeHint
}

function recordQuotaFailure(sizeHint: number): QuotaGuard {
  return {
    failedAt: Date.now(),
    storageLength: safeLocalStorageLength(),
    sizeHint,
  }
}

function compactTurnsForStorage(turns: TurnRecord[]): TurnRecord[] {
  if (turns.length <= 2) return turns
  const lastTurn = turns[turns.length - 1]
  const aggregated = new Map<string, TurnRecord>()

  for (let i = 0; i < turns.length - 1; i++) {
    const turn = turns[i]
    const existing = aggregated.get(turn.playerId)
    if (existing) {
      const score = existing.score + turn.score
      const skipped = existing.skipped + turn.skipped
      const total = score + skipped
      existing.score = score
      existing.skipped = skipped
      existing.total = total
      existing.accuracy = total > 0 ? Math.round((score / total) * 100) : 0
      if (turn.round > existing.round) existing.round = turn.round
    } else {
      aggregated.set(turn.playerId, { ...turn })
    }
  }

  return [...aggregated.values(), lastTurn]
}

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

export function saveCompletedMovies(movieTitles: string[]): boolean {
  if (typeof window === "undefined") return false
  if (shouldSkipForQuota(historyQuotaGuard, movieTitles.length)) return false
  try {
    localStorage.setItem(MOVIES_HISTORY_KEY, JSON.stringify(movieTitles))
    historyQuotaGuard = null
    return true
  } catch (err) {
    if (isQuotaExceededError(err)) {
      historyQuotaGuard = recordQuotaFailure(movieTitles.length)
    }
    return false
  }
}

export function addCompletedMovies(movieTitles: string[]): void {
  if (movieTitles.length === 0) return
  const existing = getCompletedMovies()
  const updated = new Set(existing)
  for (const title of movieTitles) {
    updated.add(title)
  }
  saveCompletedMovies(Array.from(updated))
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
  historyQuotaGuard = null
  sessionQuotaGuard = null
  activeTurnQuotaGuard = null
  preferCompactedSession = false
}

function isValidActiveTurn(raw: unknown): raw is ActiveTurnSnapshot {
  if (!raw || typeof raw !== "object") return false
  const t = raw as Partial<ActiveTurnSnapshot>
  if (typeof t.currentMovie !== "string" || t.currentMovie.length === 0) return false
  if (typeof t.score !== "number" || !Number.isFinite(t.score) || t.score < 0) return false
  if (typeof t.skipped !== "number" || !Number.isFinite(t.skipped) || t.skipped < 0) return false
  if (typeof t.endTimeMs !== "number" || !Number.isFinite(t.endTimeMs)) return false
  if (!Array.isArray(t.actions)) return false
  for (let i = 0; i < t.actions.length; i++) {
    const a = t.actions[i] as Partial<ActiveTurnSnapshot["actions"][number]> | null | undefined
    if (
      !a ||
      typeof a !== "object" ||
      typeof a.movie !== "string" ||
      (a.result !== "got" && a.result !== "skip") ||
      typeof a.replacedBy !== "string"
    ) {
      return false
    }
  }
  if (!Array.isArray(t.completedMovieTitles) || !t.completedMovieTitles.every((m) => typeof m === "string")) {
    return false
  }
  if (!Array.isArray(t.shownInThisTurn) || !t.shownInThisTurn.every((m) => typeof m === "string")) {
    return false
  }
  return true
}

export function getActiveTurn(): ActiveTurnSnapshot | null {
  if (typeof window === "undefined") return null
  try {
    const raw = localStorage.getItem(ACTIVE_TURN_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!isValidActiveTurn(parsed)) {
      localStorage.removeItem(ACTIVE_TURN_KEY)
      return null
    }
    return parsed
  } catch {
    try {
      localStorage.removeItem(ACTIVE_TURN_KEY)
    } catch {
      // Ignore storage errors
    }
    return null
  }
}

export function saveActiveTurn(turn: ActiveTurnSnapshot): boolean {
  if (typeof window === "undefined") return false
  const sizeHint = turn.actions.length + turn.shownInThisTurn.length + turn.completedMovieTitles.length
  if (shouldSkipForQuota(activeTurnQuotaGuard, sizeHint)) return false

  try {
    localStorage.setItem(ACTIVE_TURN_KEY, JSON.stringify(turn))
    activeTurnQuotaGuard = null
    return true
  } catch (err) {
    if (isQuotaExceededError(err)) {
      if (turn.shownInThisTurn.length > 1) {
        try {
          const minimal: ActiveTurnSnapshot = {
            ...turn,
            shownInThisTurn: turn.currentMovie ? [turn.currentMovie] : [],
          }
          localStorage.setItem(ACTIVE_TURN_KEY, JSON.stringify(minimal))
          activeTurnQuotaGuard = null
          return true
        } catch {
          // Fall through to quota guard
        }
      }
      activeTurnQuotaGuard = recordQuotaFailure(sizeHint)
    }
    return false
  }
}

export function clearActiveTurn(): void {
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(ACTIVE_TURN_KEY)
    } catch {
      // Ignore storage errors
    }
  }
  activeTurnQuotaGuard = null
}

function isValidSessionBase(raw: unknown): raw is ActiveGameSession {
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
    if (!isValidSessionBase(parsed)) {
      localStorage.removeItem(ACTIVE_SESSION_KEY)
      localStorage.removeItem(ACTIVE_TURN_KEY)
      return null
    }
    if (parsed.screen === "playing") {
      // Prefer the dedicated active-turn key; fall back to legacy embedded activeTurn if present.
      const separateTurn = getActiveTurn()
      if (separateTurn) {
        parsed.activeTurn = separateTurn
      } else if (!isValidActiveTurn(parsed.activeTurn)) {
        // Demote cleanly to playerEntry instead of discarding the entire saved session.
        parsed.screen = "playerEntry"
        parsed.activeTurn = null
      }
    } else {
      parsed.activeTurn = null
    }
    return parsed
  } catch {
    try {
      localStorage.removeItem(ACTIVE_SESSION_KEY)
      localStorage.removeItem(ACTIVE_TURN_KEY)
    } catch {
      // Ignore storage errors
    }
    return null
  }
}

export function saveActiveSession(session: Omit<ActiveGameSession, "version" | "savedAt">): boolean {
  if (typeof window === "undefined") return false
  const sizeHint =
    session.turns.length + session.sessionSeenMovieTitles.length + (session.gameResults?.roundMovies.length ?? 0)
  if (shouldSkipForQuota(sessionQuotaGuard, sizeHint)) return false

  const basePayload: ActiveGameSession = {
    ...session,
    // Active turn is persisted separately in ACTIVE_TURN_KEY to avoid rewriting the full session per tap.
    activeTurn: null,
    version: 2,
    savedAt: Date.now(),
  }

  const tryCompactedFallbacks = (): boolean => {
    const compactedTurns = compactTurnsForStorage(session.turns)
    if (compactedTurns.length < session.turns.length) {
      try {
        localStorage.setItem(
          ACTIVE_SESSION_KEY,
          JSON.stringify({ ...basePayload, turns: compactedTurns }),
        )
        preferCompactedSession = true
        compactedSessionStorageLength = safeLocalStorageLength()
        sessionQuotaGuard = null
        return true
      } catch {
        // Try dropping sessionSeenMovieTitles as well
      }
    }

    if (session.sessionSeenMovieTitles.length > 0 || compactedTurns.length < session.turns.length) {
      try {
        localStorage.setItem(
          ACTIVE_SESSION_KEY,
          JSON.stringify({ ...basePayload, turns: compactedTurns, sessionSeenMovieTitles: [] }),
        )
        preferCompactedSession = true
        compactedSessionStorageLength = safeLocalStorageLength()
        sessionQuotaGuard = null
        return true
      } catch {
        // Fall through to quota guard
      }
    }

    sessionQuotaGuard = recordQuotaFailure(sizeHint)
    return false
  }

  if (preferCompactedSession && safeLocalStorageLength() >= compactedSessionStorageLength && session.turns.length > 2) {
    return tryCompactedFallbacks()
  }

  try {
    localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(basePayload))
    sessionQuotaGuard = null
    preferCompactedSession = false
    return true
  } catch (err) {
    if (!isQuotaExceededError(err)) return false
    return tryCompactedFallbacks()
  }
}

export function clearActiveSession(): void {
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(ACTIVE_SESSION_KEY)
      localStorage.removeItem(ACTIVE_TURN_KEY)
    } catch {
      // Ignore storage errors
    }
  }
  sessionQuotaGuard = null
  activeTurnQuotaGuard = null
  preferCompactedSession = false
}
