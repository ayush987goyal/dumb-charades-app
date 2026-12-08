import type { MovieCategory } from "./movies"

export interface Player {
  name: string
  team?: "A" | "B"
  score: number
  skipped: number
  total: number
  accuracy: number
}

export interface GameConfig {
  timePerRound: number
  categories: MovieCategory[]
  gameMode: "individual" | "team"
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
  score: number
  skipped: number
  total: number
  roundMovies: RoundMovieEntry[]
}

export interface ActiveGameSession {
  version: 1
  savedAt: number
  screen: Exclude<GameScreen, "setup">
  gameConfig: GameConfig
  playerName: string
  sessionPlayers: Player[]
  currentTeam: "A" | "B"
  gameResults: GameResultsSnapshot | null
  activeTurn: ActiveTurnSnapshot | null
}

export interface GameState {
  config: GameConfig
  currentMovieIndex: number
  score: number
  skipped: number
  timeRemaining: number
  isPlaying: boolean
  availableMovies: string[] // Now stores movie titles instead of IDs
  usedMovies: string[] // Now stores movie titles instead of IDs
}
