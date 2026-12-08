"use client"

import { useState, useEffect } from "react"
import { PlayerNameInput } from "@/components/player-name-input"
import { GameSetup } from "@/components/game-setup"
import { GamePlay } from "@/components/game-play"
import { GameResults } from "@/components/game-results"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { getCompletedMovies, addCompletedMovies, removeCompletedMovies } from "@/lib/storage"
import type { GameConfig, Player, RoundMovieEntry, RoundMovieOutcome } from "@/lib/types"

type GameScreen = "setup" | "playerEntry" | "playing" | "results"

export default function Home() {
  const [screen, setScreen] = useState<GameScreen>("setup")
  const [playerName, setPlayerName] = useState<string>("")
  const [gameConfig, setGameConfig] = useState<GameConfig | null>(null)
  const [gameResults, setGameResults] = useState<{
    score: number
    skipped: number
    total: number
    roundMovies: RoundMovieEntry[]
  } | null>(null)
  const [globalCompletedMovieTitles, setGlobalCompletedMovieTitles] = useState<Set<string>>(new Set())
  const [sessionPlayers, setSessionPlayers] = useState<Player[]>([])
  const [currentTeam, setCurrentTeam] = useState<"A" | "B">("A")
  const [isNewGameDialogOpen, setIsNewGameDialogOpen] = useState(false)

  useEffect(() => {
    const completed = getCompletedMovies()
    setGlobalCompletedMovieTitles(new Set(completed))
  }, [])

  const handleStartGame = (config: GameConfig) => {
    setGameConfig(config)
    setCurrentTeam("A")
    setScreen("playerEntry")
  }

  const handlePlayerNameSubmit = (name: string) => {
    setPlayerName(name)
    setScreen("playing")
  }

  const handleGameEnd = (
    score: number,
    skipped: number,
    total: number,
    completedMovieTitles: Set<string>,
    roundMovies: RoundMovieEntry[],
  ) => {
    setGameResults({ score, skipped, total, roundMovies })

    const accuracy = total > 0 ? Math.round((score / total) * 100) : 0
    const newPlayer: Player = {
      name: playerName,
      team: gameConfig?.gameMode === "team" ? currentTeam : undefined,
      score,
      skipped,
      total,
      accuracy,
    }
    setSessionPlayers((prev) => [...prev, newPlayer])

    const newCompletedTitles = Array.from(completedMovieTitles)
    addCompletedMovies(newCompletedTitles)
    setGlobalCompletedMovieTitles((prev) => new Set([...prev, ...completedMovieTitles]))
    setScreen("results")
  }

  const handleToggleRoundMovie = (index: number) => {
    if (!gameResults) return
    const target = gameResults.roundMovies[index]
    if (!target) return

    const nextResult: RoundMovieOutcome =
      target.result === "got" ? (target.originallyTimeout ? "timeout" : "skip") : "got"

    const updatedMovies = gameResults.roundMovies.map((entry, idx) =>
      idx === index ? { ...entry, result: nextResult } : entry,
    )

    const score = updatedMovies.filter((m) => m.result === "got").length
    const skipped = updatedMovies.filter((m) => m.result === "skip").length
    const total = score + skipped
    const accuracy = total > 0 ? Math.round((score / total) * 100) : 0

    setGameResults({ score, skipped, total, roundMovies: updatedMovies })

    // Keep the current turn's player row on the leaderboard in sync.
    setSessionPlayers((prev) => {
      if (prev.length === 0) return prev
      const next = [...prev]
      next[next.length - 1] = { ...next[next.length - 1], score, skipped, total, accuracy }
      return next
    })

    // Sync permanent history when a movie is promoted to or demoted from "got".
    if (nextResult === "got") {
      addCompletedMovies([target.movie])
      setGlobalCompletedMovieTitles((prev) => new Set([...prev, target.movie]))
    } else if (target.result === "got") {
      removeCompletedMovies([target.movie])
      setGlobalCompletedMovieTitles((prev) => {
        const next = new Set(prev)
        next.delete(target.movie)
        return next
      })
    }
  }

  const handleNextPlayer = () => {
    setPlayerName("")
    setGameResults(null)
    if (gameConfig?.gameMode === "team") {
      setCurrentTeam((prev) => (prev === "A" ? "B" : "A"))
    }
    setScreen("playerEntry")
  }

  const confirmNewGame = () => {
    setIsNewGameDialogOpen(false)
    setSessionPlayers([])
    setPlayerName("")
    setGameConfig(null)
    setGameResults(null)
    setCurrentTeam("A")
    setScreen("setup")
  }

  return (
    <main className="min-h-screen">
      {screen === "setup" && (
        <GameSetup
          onStartGame={handleStartGame}
          onHistoryCleared={() => setGlobalCompletedMovieTitles(new Set())}
        />
      )}
      {screen === "playerEntry" && gameConfig && (
        <PlayerNameInput
          onSubmit={handlePlayerNameSubmit}
          gameConfig={gameConfig}
          currentTeam={gameConfig.gameMode === "team" ? currentTeam : undefined}
        />
      )}
      {screen === "playing" && gameConfig && (
        <GamePlay
          config={gameConfig}
          onGameEnd={handleGameEnd}
          globalCompletedMovieTitles={globalCompletedMovieTitles}
        />
      )}
      {screen === "results" && gameResults && gameConfig && (
        <GameResults
          playerName={playerName}
          score={gameResults.score}
          skipped={gameResults.skipped}
          total={gameResults.total}
          roundMovies={gameResults.roundMovies}
          allPlayers={sessionPlayers}
          gameMode={gameConfig.gameMode}
          onToggleMovie={handleToggleRoundMovie}
          onNextPlayer={handleNextPlayer}
          onNewGame={() => setIsNewGameDialogOpen(true)}
        />
      )}

      <AlertDialog open={isNewGameDialogOpen} onOpenChange={setIsNewGameDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Start a new game?</AlertDialogTitle>
            <AlertDialogDescription>
              This will reset all current scores and return to game setup.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmNewGame}>Start New Game</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  )
}
