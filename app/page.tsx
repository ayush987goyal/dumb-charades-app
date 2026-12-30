"use client"

import { useState, useEffect, useCallback, useMemo, useRef } from "react"
import dynamic from "next/dynamic"
import { GameSetup } from "@/components/game-setup"
import {
  getCompletedMovies,
  saveCompletedMovies,
  getActiveSession,
  saveActiveSession,
  clearActiveSession,
  clearActiveTurn,
} from "@/lib/storage"
import {
  aggregatePlayerStandings,
  buildRoundOrder,
  canStartNextRound,
  createId,
  getTeamScores,
} from "@/lib/rounds"
import { primeGameSounds } from "@/lib/sound"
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

const RESULTS_PERSIST_DEBOUNCE_MS = 250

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
  const [resumableSession, setResumableSession] = useState<ActiveGameSession | null>(null)
  const [globalCompletedMovieTitles, setGlobalCompletedMovieTitles] = useState<Set<string>>(() => new Set())
  const [sessionSeenMovieTitles, setSessionSeenMovieTitles] = useState<Set<string>>(() => new Set())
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
  const globalCompletedRef = useRef<Set<string>>(globalCompletedMovieTitles)
  const latestSessionPayloadRef = useRef<Omit<ActiveGameSession, "version" | "savedAt"> | null>(null)
  const skipNextSessionSaveRef = useRef(false)
  const deferSessionSaveRef = useRef(false)
  const pendingHistorySaveRef = useRef(false)
  const pendingSessionSaveRef = useRef(false)
  const persistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const cancelPendingPersistTimer = useCallback(() => {
    if (persistTimerRef.current !== null) {
      clearTimeout(persistTimerRef.current)
      persistTimerRef.current = null
    }
  }, [])

  const flushPendingHistory = useCallback((syncReactState = true) => {
    if (pendingHistorySaveRef.current) {
      pendingHistorySaveRef.current = false
      const latest = globalCompletedRef.current
      saveCompletedMovies(Array.from(latest))
      if (syncReactState) {
        setGlobalCompletedMovieTitles(latest)
      }
    }
  }, [])

  const flushPendingPersistence = useCallback(
    (syncReactState = true) => {
      cancelPendingPersistTimer()
      flushPendingHistory(syncReactState)
      if (pendingSessionSaveRef.current) {
        pendingSessionSaveRef.current = false
        const payload = latestSessionPayloadRef.current
        if (payload) {
          saveActiveSession(payload)
        }
      }
    },
    [cancelPendingPersistTimer, flushPendingHistory],
  )

  const scheduleDebouncedFlush = useCallback(() => {
    cancelPendingPersistTimer()
    persistTimerRef.current = setTimeout(() => {
      persistTimerRef.current = null
      flushPendingPersistence(true)
    }, RESULTS_PERSIST_DEBOUNCE_MS)
  }, [cancelPendingPersistTimer, flushPendingPersistence])

  useEffect(() => {
    const completed = getCompletedMovies()
    const completedSet = new Set(completed)
    globalCompletedRef.current = completedSet
    setGlobalCompletedMovieTitles(completedSet)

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

  // Flush any debounced Results persistence synchronously if the user reloads, navigates away, or backgrounds the tab.
  useEffect(() => {
    const handlePageHide = () => {
      flushPendingPersistence(false)
    }
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushPendingPersistence(true)
      }
    }

    window.addEventListener("pagehide", handlePageHide)
    document.addEventListener("visibilitychange", handleVisibilityChange)
    return () => {
      window.removeEventListener("pagehide", handlePageHide)
      document.removeEventListener("visibilitychange", handleVisibilityChange)
      flushPendingPersistence(false)
    }
  }, [flushPendingPersistence])

  const sessionSeenArray = useMemo(() => Array.from(sessionSeenMovieTitles), [sessionSeenMovieTitles])

  // Persist active session once gameplay has started (or turns exist) so refreshes offer 1-tap Resume on Setup.
  useEffect(() => {
    if (!isHydrated) return
    if (screen === "setup" || !gameConfig) {
      latestSessionPayloadRef.current = null
      return
    }

    const hasMeaningfulProgress = turns.length > 0 || screen === "results" || screen === "playing"
    if (!hasMeaningfulProgress) {
      latestSessionPayloadRef.current = null
      return
    }

    const payload: Omit<ActiveGameSession, "version" | "savedAt"> = {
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
      activeTurn: null,
      sessionSeenMovieTitles: sessionSeenArray,
    }
    latestSessionPayloadRef.current = payload

    if (skipNextSessionSaveRef.current) {
      skipNextSessionSaveRef.current = false
      return
    }

    if (deferSessionSaveRef.current) {
      deferSessionSaveRef.current = false
      pendingSessionSaveRef.current = true
      scheduleDebouncedFlush()
      return
    }

    pendingSessionSaveRef.current = false
    saveActiveSession(payload)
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
    sessionSeenArray,
    scheduleDebouncedFlush,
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

  const handleHistoryCleared = useCallback(() => {
    const empty = new Set<string>()
    globalCompletedRef.current = empty
    pendingHistorySaveRef.current = false
    setGlobalCompletedMovieTitles(empty)
  }, [])
  const handleStartGame = (config: GameConfig) => {
    cancelPendingPersistTimer()
    pendingSessionSaveRef.current = false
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
    restoredTurnRef.current = null
    setScreen("playerEntry")
  }

  const handleResumeSession = () => {
    if (!resumableSession) return
    // Session is already persisted in storage; skip an immediate redundant full-session rewrite.
    skipNextSessionSaveRef.current = true
    if (resumableSession.screen === "playing") {
      primeGameSounds()
    }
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
    restoredTurnRef.current = null
    setScreen("playing")
  }

  const handleGameEnd = useCallback(
    (
      score: number,
      skipped: number,
      total: number,
      completedMovieTitles: Set<string>,
      roundMovies: RoundMovieEntry[],
    ) => {
      const playerId = currentPlayerId ?? createId("p")
      clearActiveTurn()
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

      if (completedMovieTitles.size > 0) {
        const nextCompleted = new Set(globalCompletedRef.current)
        let changed = false
        for (const title of completedMovieTitles) {
          if (!nextCompleted.has(title)) {
            nextCompleted.add(title)
            changed = true
          }
        }
        if (changed) {
          globalCompletedRef.current = nextCompleted
          setGlobalCompletedMovieTitles(nextCompleted)
          pendingHistorySaveRef.current = false
          saveCompletedMovies(Array.from(nextCompleted))
        }
      }

      if (roundMovies.length > 0) {
        setSessionSeenMovieTitles((prev) => {
          const next = new Set(prev)
          for (let i = 0; i < roundMovies.length; i++) {
            next.add(roundMovies[i].movie)
          }
          return next
        })
      }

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

    let score = 0
    let skipped = 0
    for (let i = 0; i < updatedMovies.length; i++) {
      const outcome = updatedMovies[i].result
      if (outcome === "got") score += 1
      else if (outcome === "skip") skipped += 1
    }
    const total = score + skipped
    const accuracy = total > 0 ? Math.round((score / total) * 100) : 0

    const nextGameResults: GameResultsSnapshot = {
      ...gameResults,
      score,
      skipped,
      total,
      roundMovies: updatedMovies,
    }

    // Defer session & history writes via debounce so rapid toggles stay instant with zero storage RMW.
    deferSessionSaveRef.current = true
    pendingSessionSaveRef.current = true

    if (latestSessionPayloadRef.current) {
      const prevTurns = latestSessionPayloadRef.current.turns
      let nextTurns = prevTurns
      if (prevTurns.length > 0) {
        nextTurns = prevTurns.slice()
        nextTurns[nextTurns.length - 1] = {
          ...nextTurns[nextTurns.length - 1],
          score,
          skipped,
          total,
          accuracy,
        }
      }
      latestSessionPayloadRef.current = {
        ...latestSessionPayloadRef.current,
        gameResults: nextGameResults,
        turns: nextTurns,
      }
    }

    setGameResults(nextGameResults)

    // Keep the current turn's record in sync so cumulative player & team standings update immediately.
    setTurns((prev) => {
      if (prev.length === 0) return prev
      const next = prev.slice()
      next[next.length - 1] = { ...next[next.length - 1], score, skipped, total, accuracy }
      return next
    })

    // Batch permanent history updates into a single detached Set per toggle burst; debounced/exit flush syncs state & storage once.
    if (nextResult === "got") {
      if (!globalCompletedRef.current.has(target.movie)) {
        if (!pendingHistorySaveRef.current) {
          globalCompletedRef.current = new Set(globalCompletedRef.current)
        }
        globalCompletedRef.current.add(target.movie)
        pendingHistorySaveRef.current = true
      }
    } else if (target.result === "got") {
      if (globalCompletedRef.current.has(target.movie)) {
        if (!pendingHistorySaveRef.current) {
          globalCompletedRef.current = new Set(globalCompletedRef.current)
        }
        globalCompletedRef.current.delete(target.movie)
        pendingHistorySaveRef.current = true
      }
    }

    scheduleDebouncedFlush()
  }

  const handleNextPlayer = () => {
    cancelPendingPersistTimer()
    flushPendingHistory()
    pendingSessionSaveRef.current = false
    clearActiveTurn()

    setPlayerName("")
    setCurrentPlayerId(null)
    setGameResults(null)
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

    cancelPendingPersistTimer()
    flushPendingHistory()
    pendingSessionSaveRef.current = false
    clearActiveTurn()

    setCurrentRound((prev) => prev + 1)
    setRoundQueue(nextQueue)
    setQueueIndex(0)
    setCurrentPlayerId(null)
    setPlayerName("")
    setGameResults(null)
    restoredTurnRef.current = null
    if (nextQueue[0]?.team) {
      setCurrentTeam(nextQueue[0].team)
    }
    setScreen("playerEntry")
  }

  const confirmPlayAgainSamePlayers = () => {
    if (!gameConfig) return
    const freshQueue = buildRoundOrder(roster, gameConfig.gameMode)
    cancelPendingPersistTimer()
    flushPendingHistory()
    pendingSessionSaveRef.current = false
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
    restoredTurnRef.current = null
    if (freshQueue[0]?.team) {
      setCurrentTeam(freshQueue[0].team)
    }
    setScreen("playerEntry")
  }

  const resetToSetup = () => {
    cancelPendingPersistTimer()
    flushPendingHistory()
    pendingSessionSaveRef.current = false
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
          completedCount={globalCompletedMovieTitles.size}
          onHistoryCleared={handleHistoryCleared}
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
