"use client"

import { useState, useEffect, useCallback, useRef } from "react"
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
import {
  getCompletedMovies,
  addCompletedMovies,
  removeCompletedMovies,
  getActiveSession,
  saveActiveSession,
  clearActiveSession,
} from "@/lib/storage"
import type {
  ActiveGameSession,
  ActiveTurnSnapshot,
  GameConfig,
  GameResultsSnapshot,
  GameScreen,
  Player,
  RoundMovieEntry,
  RoundMovieOutcome,
} from "@/lib/types"

export default function Home() {
  const [screen, setScreen] = useState<GameScreen>("setup")
  const [playerName, setPlayerName] = useState<string>("")
  const [gameConfig, setGameConfig] = useState<GameConfig | null>(null)
  const [gameResults, setGameResults] = useState<GameResultsSnapshot | null>(null)
  const [activeTurn, setActiveTurn] = useState<ActiveTurnSnapshot | null>(null)
  const [resumableSession, setResumableSession] = useState<ActiveGameSession | null>(null)
  const [globalCompletedMovieTitles, setGlobalCompletedMovieTitles] = useState<Set<string>>(new Set())
  const [sessionPlayers, setSessionPlayers] = useState<Player[]>([])
  const [currentTeam, setCurrentTeam] = useState<"A" | "B">("A")
  const [isNewGameDialogOpen, setIsNewGameDialogOpen] = useState(false)
  const [isHydrated, setIsHydrated] = useState(false)
  const restoredTurnRef = useRef<ActiveTurnSnapshot | null>(null)

  useEffect(() => {
    const completed = getCompletedMovies()
    setGlobalCompletedMovieTitles(new Set(completed))

    const saved = getActiveSession()
    if (saved && (saved.sessionPlayers.length > 0 || saved.screen === "playing" || saved.screen === "results")) {
      setResumableSession(saved)
    }

    setIsHydrated(true)
  }, [])

  // Persist active session once gameplay has started (or scores exist) so refreshes offer 1-tap Resume on Setup.
  useEffect(() => {
    if (!isHydrated) return
    if (screen === "setup" || !gameConfig) return

    const hasMeaningfulProgress =
      sessionPlayers.length > 0 || screen === "results" || (screen === "playing" && activeTurn !== null)
    if (!hasMeaningfulProgress) return

    const persistScreen = screen === "playing" && !activeTurn ? "playerEntry" : screen
    saveActiveSession({
      screen: persistScreen,
      gameConfig,
      playerName,
      sessionPlayers,
      currentTeam,
      gameResults,
      activeTurn: persistScreen === "playing" ? activeTurn : null,
    })
  }, [isHydrated, screen, gameConfig, playerName, sessionPlayers, currentTeam, gameResults, activeTurn])

  const handleStartGame = (config: GameConfig) => {
    clearActiveSession()
    setResumableSession(null)
    setGameConfig(config)
    setSessionPlayers([])
    setPlayerName("")
    setGameResults(null)
    setCurrentTeam("A")
    setActiveTurn(null)
    restoredTurnRef.current = null
    setScreen("playerEntry")
  }

  const handleResumeSession = () => {
    if (!resumableSession) return
    setGameConfig(resumableSession.gameConfig)
    setPlayerName(resumableSession.playerName)
    setSessionPlayers(resumableSession.sessionPlayers)
    setCurrentTeam(resumableSession.currentTeam)
    setGameResults(resumableSession.gameResults)
    setActiveTurn(resumableSession.activeTurn)
    restoredTurnRef.current = resumableSession.activeTurn
    setScreen(resumableSession.screen)
    setResumableSession(null)
  }

  const handleDiscardSession = () => {
    clearActiveSession()
    setResumableSession(null)
  }

  const handlePlayerNameSubmit = (name: string) => {
    setPlayerName(name)
    setActiveTurn(null)
    restoredTurnRef.current = null
    setScreen("playing")
  }

  const handleTurnStateChange = useCallback((snapshot: ActiveTurnSnapshot) => {
    setActiveTurn(snapshot)
  }, [])

  const handleGameEnd = useCallback(
    (
      score: number,
      skipped: number,
      total: number,
      completedMovieTitles: Set<string>,
      roundMovies: RoundMovieEntry[],
    ) => {
      setActiveTurn(null)
      restoredTurnRef.current = null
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
    },
    [playerName, gameConfig?.gameMode, currentTeam],
  )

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
    setActiveTurn(null)
    restoredTurnRef.current = null
    if (gameConfig?.gameMode === "team") {
      setCurrentTeam((prev) => (prev === "A" ? "B" : "A"))
    }
    setScreen("playerEntry")
  }

  const resetToSetup = () => {
    setIsNewGameDialogOpen(false)
    clearActiveSession()
    setResumableSession(null)
    setSessionPlayers([])
    setPlayerName("")
    setGameConfig(null)
    setGameResults(null)
    setActiveTurn(null)
    restoredTurnRef.current = null
    setCurrentTeam("A")
    setScreen("setup")
  }

  const handleRequestEndGame = () => {
    if (sessionPlayers.length > 0) {
      setIsNewGameDialogOpen(true)
    } else {
      resetToSetup()
    }
  }

  return (
    <main className="min-h-screen">
      {screen === "setup" && (
        <GameSetup
          onStartGame={handleStartGame}
          onHistoryCleared={() => setGlobalCompletedMovieTitles(new Set())}
          resumableSession={resumableSession}
          onResumeSession={handleResumeSession}
          onDiscardSession={handleDiscardSession}
        />
      )}
      {screen === "playerEntry" && gameConfig && (
        <PlayerNameInput
          onSubmit={handlePlayerNameSubmit}
          gameConfig={gameConfig}
          currentTeam={gameConfig.gameMode === "team" ? currentTeam : undefined}
          hasScores={sessionPlayers.length > 0}
          onEndGame={handleRequestEndGame}
        />
      )}
      {screen === "playing" && gameConfig && (
        <GamePlay
          config={gameConfig}
          onGameEnd={handleGameEnd}
          globalCompletedMovieTitles={globalCompletedMovieTitles}
          initialTurn={restoredTurnRef.current}
          onTurnStateChange={handleTurnStateChange}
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
            <AlertDialogAction onClick={resetToSetup}>Start New Game</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  )
}
