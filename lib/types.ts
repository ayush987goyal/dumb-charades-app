import type { MovieCategory } from "./movies/categories"

export type TeamId = "A" | "B"

export interface RosterPlayer {
  id: string
  name: string
  team?: TeamId
}

export interface TurnRecord {
  id: string
  playerId: string
  playerName: string
  team?: TeamId
  round: number
  score: number
  skipped: number
  total: number
  accuracy: number
}

export interface PlayerStanding {
  id: string
  name: string
  team?: TeamId
  score: number
  skipped: number
  total: number
  accuracy: number
  turnsPlayed: number
}

export interface GameConfig {
  timePerRound: number
  categories: MovieCategory[]
  gameMode: "individual" | "team"
  // null = unlimited skips; 0 = no skips allowed; N = max N skips per turn
  maxSkips: number | null
}

export type GameScreen = "setup" | "playerEntry" | "playing" | "results"

export type RoundMovieOutcome = "got" | "skip" | "timeout"

export interface RoundMovieEntry {
  movie: string
  result: RoundMovieOutcome
  // Tracks whether the card was originally on-screen at time expiration so toggling restores "timeout" cleanly.
  originallyTimeout?: boolean
}

// One Got It / Skip tap during the current turn, kept so it can be undone or restored across refresh.
export interface TurnAction {
  movie: string
  result: "got" | "skip"
  // The card drawn to replace `movie`; returned to the deck on undo.
  replacedBy: string
}

export interface ActiveTurnSnapshot {
  currentMovie: string
  score: number
  skipped: number
  endTimeMs: number
  actions: TurnAction[]
  completedMovieTitles: string[]
  shownInThisTurn: string[]
}

export interface GameResultsSnapshot {
  playerId: string
  score: number
  skipped: number
  total: number
  roundMovies: RoundMovieEntry[]
}

export interface ActiveGameSession {
  version: 2
  savedAt: number
  screen: Exclude<GameScreen, "setup">
  gameConfig: GameConfig
  currentPlayerId: string | null
  playerName: string
  roster: RosterPlayer[]
  turns: TurnRecord[]
  currentTeam: TeamId
  currentRound: number
  roundQueue: RosterPlayer[]
  queueIndex: number
  gameResults: GameResultsSnapshot | null
  activeTurn: ActiveTurnSnapshot | null
  // Movies shown (guessed, skipped, or timed out) earlier in this multi-round game session;
  // kept out of the deck for the rest of this game and reset on New Game / Play Again.
  sessionSeenMovieTitles: string[]
}
