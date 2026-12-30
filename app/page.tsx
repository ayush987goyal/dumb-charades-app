"use client"

import { useState, useEffect, useCallback, useMemo, useRef } from "react"
import dynamic from "next/dynamic"
import { GameSetup } from "@/components/game-setup"
import {
  getCompletedMovies,
  addCompletedMovies,
  removeCompletedMovies,
  getActiveSession,
  saveActiveSession,
  clearActiveSession,
} from "@/lib/storage"
import {
  aggregatePlayerStandings,
  buildRoundOrder,
  canStartNextRound,
  createId,
  getTeamScores,
} from "@/lib/rounds"
import type {
  ActiveGameSession,
  ActiveTurnSnapshot,
  GameConfig,
  GameResultsSnapshot,
  GameScreen,
  RosterPlayer,
  RoundMovieEntry,
  RoundMovieOutcome,
  TeamId,
  TurnRecord,
} from "@/lib/types"

function ScreenFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <p className="text-base text-muted-foreground">Loading...</p>
    </div>
  )
}

const PlayerNameInput = dynamic(
  () => import("@/components/player-name-input").then((m) => m.PlayerNameInput),
  { ssr: false, loading: () => <ScreenFallback /> },
)
const GamePlay = dynamic(
  () => import("@/components/game-play").then((m) => m.GamePlay),
  { ssr: false, loading: () => <ScreenFallback /> },
)
const GameResults = dynamic(
  () => import("@/components/game-results").then((m) => m.GameResults),
  { ssr: false, loading: () => <ScreenFallback /> },
)
const GameConfirmDialogs = dynamic(
  () => import("@/components/game-confirm-dialogs").then((m) => m.GameConfirmDialogs),
  { ssr: false },
)

const preloadPlayerNameInput = () => {
  void import("@/components/player-name-input")
}
const preloadGamePlay = () => {
  void import("@/components/game-play")
}
const preloadGameResults = () => {
  void import("@/components/game-results")
}

export default function Home() {
  const [screen, setScreen] = useState<GameScreen>("setup")
  const [currentPlayerId, setCurrentPlayerId] = useState<string | null>(null)
  const [playerName, setPlayerName] = useState<string>("")
  const [gameConfig, setGameConfig] = useState<GameConfig | null>(null)
  const [gameResults, setGameResults] = useState<GameResultsSnapshot | null>(null)
  const [activeTurn, setActiveTurn] = useState<ActiveTurnSnapshot | null>(null)
  const [resumableSession, setResumableSession] = useState<ActiveGameSession | null>(null)
  const [globalCompletedMovieTitles, setGlobalCompletedMovieTitles] = useState<Set<string>>(new Set())
  const [sessionSeenMovieTitles, setSessionSeenMovieTitles] = useState<Set<string>>(new Set())
  const [roster, setRoster] = useState<RosterPlayer[]>([])
  const [turns, setTurns] = useState<TurnRecord[]>([])
  const [currentTeam, setCurrentTeam] = useState<TeamId>("A")
  const [currentRound, setCurrentRound] = useState<number>(1)
  const [roundQueue, setRoundQueue] = useState<RosterPlayer[]>([])
  const [queueIndex, setQueueIndex] = useState<number>(0)
  const [isNewGameDialogOpen, setIsNewGameDialogOpen] = useState(false)
  const [isPlayAgainDialogOpen, setIsPlayAgainDialogOpen] = useState(false)
  const [confirmDialogsMounted, setConfirmDialogsMounted] = useState(false)
  const [isHydrated, setIsHydrated] = useState(false)
  const restoredTurnRef = useRef<ActiveTurnSnapshot | null>(null)

  useEffect(() => {
    const completed = getCompletedMovies()
    setGlobalCompletedMovieTitles(new Set(completed))

    const saved = getActiveSession()
    if (saved && (saved.turns.length > 0 || saved.screen === "playing" || saved.screen === "results")) {
      setResumableSession(saved)
    }

    setIsHydrated(true)
  }, [])

  // Preload the next screen's chunk after leaving Setup so transitions feel instant even on slow networks.
  useEffect(() => {
    if (screen === "playerEntry") {
      preloadGamePlay()
    } else if (screen === "playing") {
      preloadGameResults()
    }
  }, [screen])

  // Persist active session once gameplay has started (or turns exist) so refreshes offer 1-tap Resume on Setup.
  useEffect(() => {
    if (!isHydrated) return
    if (screen === "setup" || !gameConfig) return

    const hasMeaningfulProgress =
      turns.length > 0 || screen === "results" || (screen === "playing" && activeTurn !== null)
    if (!hasMeaningfulProgress) return

    const persistScreen = screen === "playing" && !activeTurn ? "playerEntry" : screen
    saveActiveSession({
      screen: persistScreen,
      gameConfig,
      currentPlayerId,
      playerName,
      roster,
      turns,
      currentTeam,
      currentRound,
      roundQueue,
      queueIndex,
      gameResults,
      activeTurn: persistScreen === "playing" ? activeTurn : null,
      sessionSeenMovieTitles: Array.from(sessionSeenMovieTitles),
    })
  }, [
    isHydrated,
    screen,
    gameConfig,
    currentPlayerId,
    playerName,
    roster,
    turns,
    currentTeam,
    currentRound,
    roundQueue,
    queueIndex,
    gameResults,
    activeTurn,
    sessionSeenMovieTitles,
  ])

  const standings = useMemo(() => aggregatePlayerStandings(turns), [turns])
  const teamScores = useMemo(
    () => (gameConfig?.gameMode === "team" ? getTeamScores(turns) : null),
    [gameConfig?.gameMode, turns],
  )

  const isDiscoveryRound = roundQueue.length === 0
  const scheduledPlayer = roundQueue.length > 0 ? (roundQueue[queueIndex] ?? null) : null
  const isRoundComplete = !isDiscoveryRound && queueIndex + 1 >= roundQueue.length
  const nextScheduledPlayer =
    !isDiscoveryRound && !isRoundComplete ? (roundQueue[queueIndex + 1] ?? null) : null

  const handlePreloadNext = useCallback(() => {
    preloadPlayerNameInput()
  }, [])

  const handlePreloadResume = useCallback(() => {
    if (!resumableSession) return
    if (resumableSession.screen === "playerEntry") {
      preloadPlayerNameInput()
    } else if (resumableSession.screen === "playing") {
      preloadGamePlay()
    } else if (resumableSession.screen === "results") {
      preloadGameResults()
    }
  }, [resumableSession])

  const handleStartGame = (config: GameConfig) => {
    clearActiveSession()
    setResumableSession(null)
    setGameConfig(config)
    setSessionSeenMovieTitles(new Set())
    setRoster([])
    setTurns([])
    setCurrentPlayerId(null)
    setPlayerName("")
    setGameResults(null)
    setCurrentTeam("A")
    setCurrentRound(1)
    setRoundQueue([])
    setQueueIndex(0)
    setActiveTurn(null)
    restoredTurnRef.current = null
    setScreen("playerEntry")
  }

  const handleResumeSession = () => {
    if (!resumableSession) return
    setGameConfig(resumableSession.gameConfig)
    setSessionSeenMovieTitles(new Set(resumableSession.sessionSeenMovieTitles))
    setCurrentPlayerId(resumableSession.currentPlayerId)
    setPlayerName(resumableSession.playerName)
    setRoster(resumableSession.roster)
    setTurns(resumableSession.turns)
    setCurrentTeam(resumableSession.currentTeam)
    setCurrentRound(resumableSession.currentRound)
    setRoundQueue(resumableSession.roundQueue)
    setQueueIndex(resumableSession.queueIndex)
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

  const handleNewPlayerSubmit = (name: string) => {
    const newPlayer: RosterPlayer = {
      id: createId("p"),
      name,
      team: gameConfig?.gameMode === "team" ? currentTeam : undefined,
    }
    setRoster((prev) => [...prev, newPlayer])
    setCurrentPlayerId(newPlayer.id)
    setPlayerName(newPlayer.name)
    setActiveTurn(null)
    restoredTurnRef.current = null
    setScreen("playing")
  }

  const handleBeginScheduledTurn = () => {
    if (!scheduledPlayer) return
    setCurrentPlayerId(scheduledPlayer.id)
    setPlayerName(scheduledPlayer.name)
    if (scheduledPlayer.team) {
      setCurrentTeam(scheduledPlayer.team)
    }
    setActiveTurn(null)
    restoredTurnRef.current = null
    setScreen("playing")
  }

  const handleSkipScheduledTurn = () => {
    if (!gameConfig || roundQueue.length === 0) return
    if (queueIndex + 1 < roundQueue.length) {
      const nextIdx = queueIndex + 1
      setQueueIndex(nextIdx)
      const nextPlayer = roundQueue[nextIdx]
      if (nextPlayer?.team) {
        setCurrentTeam(nextPlayer.team)
      }
    } else {
      const nextQueue = buildRoundOrder(roster, gameConfig.gameMode)
      setCurrentRound((prev) => prev + 1)
      setRoundQueue(nextQueue)
      setQueueIndex(0)
      if (nextQueue[0]?.team) {
        setCurrentTeam(nextQueue[0].team)
      }
    }
  }

  const handleAddLatePlayer = (name: string) => {
    if (!gameConfig) return
    const effectiveTeam = gameConfig.gameMode === "team" ? (scheduledPlayer?.team ?? currentTeam) : undefined
    const newPlayer: RosterPlayer = {
      id: createId("p"),
      name,
      team: effectiveTeam,
    }
    setRoster((prev) => [...prev, newPlayer])
    // Insert at the current queue position so the latecomer plays immediately without skipping the scheduled player.
    setRoundQueue((prev) => [...prev.slice(0, queueIndex), newPlayer, ...prev.slice(queueIndex)])
    setCurrentPlayerId(newPlayer.id)
    setPlayerName(newPlayer.name)
    if (effectiveTeam) {
      setCurrentTeam(effectiveTeam)
    }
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
      const playerId = currentPlayerId ?? createId("p")
      setActiveTurn(null)
      restoredTurnRef.current = null
      setGameResults({ playerId, score, skipped, total, roundMovies })

      const accuracy = total > 0 ? Math.round((score / total) * 100) : 0
      const newTurn: TurnRecord = {
        id: createId("t"),
        playerId,
        playerName,
        team: gameConfig?.gameMode === "team" ? currentTeam : undefined,
        round: currentRound,
        score,
        skipped,
        total,
        accuracy,
      }
      setTurns((prev) => [...prev, newTurn])

      const newCompletedTitles = Array.from(completedMovieTitles)
      addCompletedMovies(newCompletedTitles)
      setGlobalCompletedMovieTitles((prev) => new Set([...prev, ...completedMovieTitles]))
      setSessionSeenMovieTitles((prev) => new Set([...prev, ...roundMovies.map((entry) => entry.movie)]))
      setScreen("results")
    },
    [currentPlayerId, playerName, gameConfig?.gameMode, currentTeam, currentRound],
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

    setGameResults({ ...gameResults, score, skipped, total, roundMovies: updatedMovies })

    // Keep the current turn's record in sync so cumulative player & team standings update immediately.
    setTurns((prev) => {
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
    setCurrentPlayerId(null)
    setGameResults(null)
    setActiveTurn(null)
    restoredTurnRef.current = null

    if (isDiscoveryRound) {
      if (gameConfig?.gameMode === "team") {
        setCurrentTeam((prev) => (prev === "A" ? "B" : "A"))
      }
    } else if (queueIndex + 1 < roundQueue.length) {
      const nextIdx = queueIndex + 1
      setQueueIndex(nextIdx)
      const nextPlayer = roundQueue[nextIdx]
      if (nextPlayer?.team) {
        setCurrentTeam(nextPlayer.team)
      }
    }
    setScreen("playerEntry")
  }

  const handleStartNextRound = () => {
    if (!gameConfig) return
    const nextQueue = buildRoundOrder(roster, gameConfig.gameMode)
    if (nextQueue.length === 0) return

    setCurrentRound((prev) => prev + 1)
    setRoundQueue(nextQueue)
    setQueueIndex(0)
    setCurrentPlayerId(null)
    setPlayerName("")
    setGameResults(null)
    setActiveTurn(null)
    restoredTurnRef.current = null
    if (nextQueue[0]?.team) {
      setCurrentTeam(nextQueue[0].team)
    }
    setScreen("playerEntry")
  }

  const confirmPlayAgainSamePlayers = () => {
    if (!gameConfig) return
    const freshQueue = buildRoundOrder(roster, gameConfig.gameMode)
    setIsPlayAgainDialogOpen(false)
    clearActiveSession()
    setSessionSeenMovieTitles(new Set())
    setTurns([])
    setCurrentRound(1)
    setRoundQueue(freshQueue)
    setQueueIndex(0)
    setCurrentPlayerId(null)
    setPlayerName("")
    setGameResults(null)
    setActiveTurn(null)
    restoredTurnRef.current = null
    if (freshQueue[0]?.team) {
      setCurrentTeam(freshQueue[0].team)
    }
    setScreen("playerEntry")
  }

  const resetToSetup = () => {
    setIsNewGameDialogOpen(false)
    clearActiveSession()
    setResumableSession(null)
    setSessionSeenMovieTitles(new Set())
    setRoster([])
    setTurns([])
    setCurrentPlayerId(null)
    setPlayerName("")
    setGameConfig(null)
    setGameResults(null)
    setActiveTurn(null)
    restoredTurnRef.current = null
    setCurrentTeam("A")
    setCurrentRound(1)
    setRoundQueue([])
    setQueueIndex(0)
    setScreen("setup")
  }

  const openNewGameDialog = () => {
    setConfirmDialogsMounted(true)
    setIsNewGameDialogOpen(true)
  }

  const openPlayAgainDialog = () => {
    setConfirmDialogsMounted(true)
    setIsPlayAgainDialogOpen(true)
  }

  const handleRequestEndGame = () => {
    if (turns.length > 0) {
      openNewGameDialog()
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
          onPreloadNext={handlePreloadNext}
          onPreloadResume={handlePreloadResume}
        />
      )}
      {screen === "playerEntry" && gameConfig && (
        <PlayerNameInput
          onSubmitNewPlayer={handleNewPlayerSubmit}
          onBeginScheduledTurn={scheduledPlayer ? handleBeginScheduledTurn : undefined}
          onSkipScheduledTurn={scheduledPlayer && roundQueue.length > 1 ? handleSkipScheduledTurn : undefined}
          onAddLatePlayer={scheduledPlayer ? handleAddLatePlayer : undefined}
          gameConfig={gameConfig}
          currentTeam={gameConfig.gameMode === "team" ? currentTeam : undefined}
          currentRound={currentRound}
          scheduledPlayer={scheduledPlayer}
          turnNumberInRound={scheduledPlayer ? queueIndex + 1 : undefined}
          totalTurnsInRound={scheduledPlayer ? roundQueue.length : undefined}
          hasScores={turns.length > 0}
          onEndGame={handleRequestEndGame}
        />
      )}
      {screen === "playing" && gameConfig && (
        <GamePlay
          config={gameConfig}
          onGameEnd={handleGameEnd}
          globalCompletedMovieTitles={globalCompletedMovieTitles}
          sessionSeenMovieTitles={sessionSeenMovieTitles}
          initialTurn={restoredTurnRef.current}
          onTurnStateChange={handleTurnStateChange}
        />
      )}
      {screen === "results" && gameResults && gameConfig && (
        <GameResults
          currentPlayerId={gameResults.playerId}
          playerName={playerName}
          score={gameResults.score}
          skipped={gameResults.skipped}
          total={gameResults.total}
          roundMovies={gameResults.roundMovies}
          standings={standings}
          teamScores={teamScores}
          gameMode={gameConfig.gameMode}
          currentRound={currentRound}
          rosterCount={roster.length}
          isDiscoveryRound={isDiscoveryRound}
          canStartRound2={canStartNextRound(roster, gameConfig.gameMode)}
          isRoundComplete={isRoundComplete}
          nextScheduledPlayer={nextScheduledPlayer}
          onToggleMovie={handleToggleRoundMovie}
          onNextPlayer={handleNextPlayer}
          onStartNextRound={handleStartNextRound}
          onPlayAgainSamePlayers={openPlayAgainDialog}
          onNewGame={openNewGameDialog}
        />
      )}

      {confirmDialogsMounted && (
        <GameConfirmDialogs
          isNewGameDialogOpen={isNewGameDialogOpen}
          onNewGameOpenChange={setIsNewGameDialogOpen}
          onConfirmNewGame={resetToSetup}
          isPlayAgainDialogOpen={isPlayAgainDialogOpen}
          onPlayAgainOpenChange={setIsPlayAgainDialogOpen}
          onConfirmPlayAgain={confirmPlayAgainSamePlayers}
          rosterCount={roster.length}
        />
      )}
    </main>
  )
}
