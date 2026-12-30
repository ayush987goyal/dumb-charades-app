import type { PlayerStanding, RosterPlayer, TeamId, TurnRecord } from "./types"

export function createId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
}

/**
 * Whether enough players have completed Round 1 to lock in the roster and start Round 2.
 * - Team mode: at least 1 player on Team A and 1 player on Team B.
 * - Individual mode: at least 2 players.
 */
export function canStartNextRound(roster: RosterPlayer[], gameMode: "individual" | "team"): boolean {
  if (gameMode === "team") {
    const hasA = roster.some((p) => p.team === "A")
    const hasB = roster.some((p) => p.team === "B")
    return hasA && hasB
  }
  return roster.length >= 2
}

/**
 * Builds the turn order for a single round from the locked roster.
 * - Individual mode: rotates through players in their Round 1 order.
 * - Team mode: alternates Team A and Team B. If teams have uneven sizes, the smaller
 *   team wraps around so both teams receive equal turns per round.
 */
export function buildRoundOrder(roster: RosterPlayer[], gameMode: "individual" | "team"): RosterPlayer[] {
  if (gameMode === "individual") {
    return [...roster]
  }

  const teamA = roster.filter((p) => p.team === "A")
  const teamB = roster.filter((p) => p.team === "B")
  if (teamA.length === 0 || teamB.length === 0) {
    return [...roster]
  }

  const turnsPerTeam = Math.max(teamA.length, teamB.length)
  const queue: RosterPlayer[] = []
  for (let i = 0; i < turnsPerTeam; i++) {
    queue.push(teamA[i % teamA.length])
    queue.push(teamB[i % teamB.length])
  }
  return queue
}

/**
 * Aggregates cumulative player standings across all completed turns.
 * One row per player (keyed by playerId), sorted by score descending then accuracy descending.
 */
export function aggregatePlayerStandings(turns: TurnRecord[]): PlayerStanding[] {
  const map = new Map<string, PlayerStanding>()

  for (const turn of turns) {
    const existing = map.get(turn.playerId)
    if (existing) {
      const score = existing.score + turn.score
      const skipped = existing.skipped + turn.skipped
      const total = score + skipped
      existing.score = score
      existing.skipped = skipped
      existing.total = total
      existing.accuracy = total > 0 ? Math.round((score / total) * 100) : 0
      existing.turnsPlayed += 1
    } else {
      map.set(turn.playerId, {
        id: turn.playerId,
        name: turn.playerName,
        team: turn.team,
        score: turn.score,
        skipped: turn.skipped,
        total: turn.total,
        accuracy: turn.accuracy,
        turnsPlayed: 1,
      })
    }
  }

  return [...map.values()].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    return b.accuracy - a.accuracy
  })
}

export function getTeamScores(turns: TurnRecord[]): Record<TeamId, number> {
  let A = 0
  let B = 0
  for (const turn of turns) {
    if (turn.team === "A") A += turn.score
    else if (turn.team === "B") B += turn.score
  }
  return { A, B }
}

/**
 * Selects the eligible pool for the next movie draw with a graceful fallback cascade:
 * 1. Exclude permanently guessed movies, movies already seen in this game session (skipped/timed-out/guessed), and movies shown in this turn.
 * 2. If exhausted (e.g. a marathon session in a small category), allow earlier-round skipped/timed-out movies back before repeating current-turn or permanently guessed movies.
 * 3. If still exhausted, allow any movie not in permanent guessed history.
 * 4. If the entire deck has been guessed, fall back to all available movies.
 */
export function selectNextMoviePool(
  availableMovies: string[],
  globalCompleted: Set<string>,
  sessionSeen: Set<string>,
  shownInThisTurn: Set<string>,
): string[] {
  const tier1 = availableMovies.filter(
    (movie) => !globalCompleted.has(movie) && !sessionSeen.has(movie) && !shownInThisTurn.has(movie),
  )
  if (tier1.length > 0) return tier1

  const tier2 = availableMovies.filter((movie) => !globalCompleted.has(movie) && !shownInThisTurn.has(movie))
  if (tier2.length > 0) return tier2

  const tier3 = availableMovies.filter((movie) => !globalCompleted.has(movie))
  if (tier3.length > 0) return tier3

  return availableMovies
}

export interface MovieDeck {
  draw: () => string
  returnToDeck: (movie: string) => void
}

function shuffleInPlace<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = items[i]
    items[i] = items[j]
    items[j] = tmp
  }
  return items
}

function insertAtRandomIndex(items: string[], movie: string): void {
  const idx = Math.floor(Math.random() * (items.length + 1))
  if (idx === items.length) {
    items.push(movie)
  } else {
    items.push(items[idx])
    items[idx] = movie
  }
}

/**
 * Pre-shuffles the eligible movies once per turn for O(1) card draws and O(1) Undo returns,
 * preserving the exact 4-tier fallback cascade of `selectNextMoviePool`:
 * 1. Unseen & uncompleted (`!globalCompleted && !sessionSeen && !shownInThisTurn`)
 * 2. Earlier-round seen & uncompleted (`!globalCompleted && sessionSeen && !shownInThisTurn`)
 * 3. Any uncompleted movie (`!globalCompleted`)
 * 4. All available movies (`availableMovies`)
 */
export function createMovieDeck(
  availableMovies: string[],
  globalCompleted: Set<string>,
  sessionSeen: Set<string>,
  shownInThisTurn: Set<string> = new Set(),
): MovieDeck {
  const tier1: string[] = []
  const tier2: string[] = []
  const allUncompleted: string[] = []
  const queued = new Set<string>()

  for (let i = 0; i < availableMovies.length; i++) {
    const movie = availableMovies[i]
    if (!globalCompleted.has(movie)) {
      allUncompleted.push(movie)
      if (!shownInThisTurn.has(movie)) {
        if (!sessionSeen.has(movie)) {
          tier1.push(movie)
        } else {
          tier2.push(movie)
        }
        queued.add(movie)
      }
    }
  }

  shuffleInPlace(tier1)
  let tier2Shuffled = false
  let tier3Deck: string[] | null = null
  let tier3Cursor = 0
  let tier4Deck: string[] | null = null
  let tier4Cursor = 0

  return {
    draw(): string {
      if (tier1.length > 0) {
        const movie = tier1.pop()!
        queued.delete(movie)
        return movie
      }

      if (tier2.length > 0) {
        if (!tier2Shuffled) {
          shuffleInPlace(tier2)
          tier2Shuffled = true
        }
        const movie = tier2.pop()!
        queued.delete(movie)
        return movie
      }

      if (allUncompleted.length > 0) {
        if (!tier3Deck) {
          tier3Deck = shuffleInPlace(allUncompleted.slice())
          tier3Cursor = 0
        } else if (tier3Cursor >= tier3Deck.length) {
          shuffleInPlace(tier3Deck)
          tier3Cursor = 0
        }
        return tier3Deck[tier3Cursor++]
      }

      if (availableMovies.length === 0) return ""
      if (!tier4Deck) {
        tier4Deck = shuffleInPlace(availableMovies.slice())
        tier4Cursor = 0
      } else if (tier4Cursor >= tier4Deck.length) {
        shuffleInPlace(tier4Deck)
        tier4Cursor = 0
      }
      return tier4Deck[tier4Cursor++]
    },

    returnToDeck(movie: string): void {
      if (!movie || globalCompleted.has(movie) || queued.has(movie)) return
      if (!sessionSeen.has(movie)) {
        insertAtRandomIndex(tier1, movie)
      } else {
        if (!tier2Shuffled && tier2.length > 1) {
          shuffleInPlace(tier2)
          tier2Shuffled = true
        }
        insertAtRandomIndex(tier2, movie)
      }
      queued.add(movie)
    },
  }
}
