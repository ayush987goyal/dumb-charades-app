"use client"

import { useState, useEffect, useCallback, useMemo, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Undo2 } from "lucide-react"
import type { ActiveTurnSnapshot, GameConfig, RoundMovieEntry, TurnAction } from "@/lib/types"
import { getMoviesByCategories } from "@/lib/movies"
import { createMovieDeck, type MovieDeck } from "@/lib/rounds"
import { saveActiveTurn } from "@/lib/storage"
import { triggerHaptic, requestScreenWakeLock } from "@/lib/haptics"
import { countWords } from "@/lib/word-count"
import { primeGameSounds, playWarningSound, playFinishSound } from "@/lib/sound"

interface GamePlayProps {
  config: GameConfig
  availableMovies?: string[]
  onGameEnd: (
    score: number,
    skipped: number,
    total: number,
    completedMovieTitles: Set<string>,
    roundMovies: RoundMovieEntry[],
  ) => void
  globalCompletedMovieTitles: Set<string>
  sessionSeenMovieTitles: Set<string>
  initialTurn?: ActiveTurnSnapshot | null
  onTurnStateChange?: (snapshot: ActiveTurnSnapshot) => void
}

export function GamePlay({
  config,
  availableMovies: availableMoviesProp,
  onGameEnd,
  globalCompletedMovieTitles,
  sessionSeenMovieTitles,
  initialTurn,
  onTurnStateChange,
}: GamePlayProps) {
  const initialEndTime = initialTurn ? initialTurn.endTimeMs : Date.now() + config.timePerRound * 1000
  const initialRemaining = Math.max(0, Math.ceil((initialEndTime - Date.now()) / 1000))
  const restoredExpiredRef = useRef(Boolean(initialTurn && initialRemaining === 0))

  const availableMovies = useMemo(
    () => availableMoviesProp ?? getMoviesByCategories(config.categories),
    [availableMoviesProp, config.categories],
  )

  // Synchronously initialize the pre-shuffled deck and first card to avoid a "Loading movies..." flash.
  const [initialDeckState] = useState(() => {
    const initialShown = new Set<string>(
      initialTurn?.shownInThisTurn ?? (initialTurn?.currentMovie ? [initialTurn.currentMovie] : []),
    )
    const deck = createMovieDeck(availableMovies, globalCompletedMovieTitles, sessionSeenMovieTitles, initialShown)
    if (initialTurn?.currentMovie) {
      return { deck, firstMovie: initialTurn.currentMovie, initialShown }
    }
    const firstMovie = deck.draw()
    if (firstMovie) {
      initialShown.add(firstMovie)
    }
    return { deck, firstMovie, initialShown }
  })

  const deckRef = useRef<MovieDeck>(initialDeckState.deck)
  const shownInThisTurnRef = useRef<Set<string>>(initialDeckState.initialShown)
  const [currentMovie, setCurrentMovie] = useState<string>(initialDeckState.firstMovie)
  const [completedMovieTitles, setCompletedMovieTitles] = useState<Set<string>>(
    () => new Set(initialTurn?.completedMovieTitles ?? []),
  )
  const [score, setScore] = useState(() => initialTurn?.score ?? 0)
  const [skipped, setSkipped] = useState(() => initialTurn?.skipped ?? 0)
  const [timeRemaining, setTimeRemaining] = useState(initialRemaining)
  const [isActive, setIsActive] = useState(initialRemaining > 0)
  const [actions, setActions] = useState<TurnAction[]>(() => initialTurn?.actions ?? [])
  const endTimeRef = useRef<number>(initialEndTime)
  const lastWarningSecondRef = useRef<number | null>(null)
  const warningPlayedRef = useRef(initialRemaining < 10)
  const finalPlayedRef = useRef(false)
  const finishTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const onTurnStateChangeRef = useRef(onTurnStateChange)
  onTurnStateChangeRef.current = onTurnStateChange

  // Ensure sound effects are fetched and decoded once per session (idempotent).
  useEffect(() => {
    primeGameSounds()
  }, [])

  // Acquire Screen Wake Lock and re-acquire it if the tab returns from background.
  useEffect(() => {
    let wakeLock: WakeLockSentinel | null = null
    let disposed = false

    const acquire = () => {
      if (disposed || document.visibilityState !== "visible") return
      requestScreenWakeLock().then((sentinel) => {
        if (disposed) {
          sentinel?.release().catch(() => {})
          return
        }
        wakeLock = sentinel
      })
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        acquire()
      }
    }

    acquire()
    document.addEventListener("visibilitychange", handleVisibilityChange)

    return () => {
      disposed = true
      document.removeEventListener("visibilitychange", handleVisibilityChange)
      wakeLock?.release().catch(() => {})
    }
  }, [])

  // Persist only the small active-turn snapshot directly to its dedicated storage key so taps never rewrite the full session or re-render Home.
  useEffect(() => {
    if (!currentMovie) return
    const snapshot: ActiveTurnSnapshot = {
      currentMovie,
      score,
      skipped,
      endTimeMs: endTimeRef.current,
      actions,
      completedMovieTitles: Array.from(completedMovieTitles),
      shownInThisTurn: Array.from(shownInThisTurnRef.current),
    }
    saveActiveTurn(snapshot)
    onTurnStateChangeRef.current?.(snapshot)
  }, [currentMovie, score, skipped, actions, completedMovieTitles])

  // Wall-clock countdown scheduled right after each whole-second boundary (1Hz) so timer stays drift-free across sleeps/backgrounding.
  useEffect(() => {
    if (!isActive) return

    let timeoutId: ReturnType<typeof setTimeout> | null = null
    let disposed = false

    const syncRemaining = () => {
      if (disposed) return
      if (timeoutId !== null) {
        clearTimeout(timeoutId)
        timeoutId = null
      }

      const msLeft = endTimeRef.current - Date.now()
      const remaining = Math.max(0, Math.ceil(msLeft / 1000))
      setTimeRemaining(remaining)

      if (remaining > 0 && remaining <= 10 && lastWarningSecondRef.current !== remaining) {
        lastWarningSecondRef.current = remaining
        triggerHaptic("warning", { userGesture: false })
        if (remaining === 10 && !warningPlayedRef.current) {
          playWarningSound()
          warningPlayedRef.current = true
        }
      }

      if (remaining <= 0) {
        setIsActive(false)
        return
      }

      const clampedMsLeft = Math.max(1, Math.ceil(msLeft))
      const delay = ((clampedMsLeft - 1) % 1000) + 16
      timeoutId = setTimeout(syncRemaining, delay)
    }

    syncRemaining()
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        syncRemaining()
      }
    }
    document.addEventListener("visibilitychange", handleVisibilityChange)

    return () => {
      disposed = true
      if (timeoutId !== null) {
        clearTimeout(timeoutId)
      }
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [isActive])

  useEffect(() => {
    return () => {
      if (finishTimeoutRef.current !== null) {
        clearTimeout(finishTimeoutRef.current)
        finishTimeoutRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (!isActive && timeRemaining === 0 && !finalPlayedRef.current) {
      finalPlayedRef.current = true

      const roundMovies: RoundMovieEntry[] = actions.map(({ movie, result }) => ({ movie, result }))
      if (currentMovie) {
        roundMovies.push({ movie: currentMovie, result: "timeout", originallyTimeout: true })
      }

      if (restoredExpiredRef.current) {
        // Timer already expired while away; transition straight to results without a surprise buzzer.
        onGameEnd(score, skipped, score + skipped, completedMovieTitles, roundMovies)
        return
      }

      triggerHaptic("finish", { userGesture: false })
      playFinishSound()

      finishTimeoutRef.current = setTimeout(() => {
        finishTimeoutRef.current = null
        onGameEnd(score, skipped, score + skipped, completedMovieTitles, roundMovies)
      }, 600)
    }
  }, [isActive, timeRemaining, score, skipped, completedMovieTitles, actions, currentMovie, onGameEnd])

  const getNextMovie = useCallback((): string => {
    const newMovie = deckRef.current.draw()
    setCurrentMovie(newMovie)
    if (newMovie) {
      shownInThisTurnRef.current.add(newMovie)
    }
    return newMovie
  }, [])

  const recordAndAdvance = useCallback(
    (result: TurnAction["result"]) => {
      if (!currentMovie) return
      const movie = currentMovie
      // Only guessed movies go into permanent history; skipped movies stay out of this turn via shownInThisTurnRef.
      if (result === "got") {
        setCompletedMovieTitles((prev) => {
          const next = new Set(prev)
          next.add(movie)
          return next
        })
      }
      const replacedBy = getNextMovie()
      setActions((prev) => [...prev, { movie, result, replacedBy }])
    },
    [currentMovie, getNextMovie],
  )

  const handleNext = useCallback(() => {
    triggerHaptic("success")
    setScore((prev) => prev + 1)
    recordAndAdvance("got")
  }, [recordAndAdvance])

  const skipsRemaining = config.maxSkips === null ? null : Math.max(0, config.maxSkips - skipped)
  const canSkip = timeRemaining > 0 && (skipsRemaining === null || skipsRemaining > 0)

  const handleSkip = useCallback(() => {
    if (!canSkip) return
    triggerHaptic("skip")
    setSkipped((prev) => prev + 1)
    recordAndAdvance("skip")
  }, [canSkip, recordAndAdvance])

  const handleUndo = useCallback(() => {
    const last = actions[actions.length - 1]
    if (!last || timeRemaining === 0) return
    triggerHaptic("light")
    setActions((prev) => prev.slice(0, -1))
    if (last.result === "got") {
      setScore((prev) => Math.max(0, prev - 1))
      setCompletedMovieTitles((prev) => {
        const next = new Set(prev)
        next.delete(last.movie)
        return next
      })
    } else {
      setSkipped((prev) => Math.max(0, prev - 1))
    }
    // Return the card that replaced it to the deck so it can be drawn again later
    if (last.replacedBy !== last.movie) {
      shownInThisTurnRef.current.delete(last.replacedBy)
      deckRef.current.returnToDeck(last.replacedBy)
    }
    setCurrentMovie(last.movie)
  }, [actions, timeRemaining])

  const lastAction = actions[actions.length - 1]

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, "0")}`
  }

  const remainingPercentage = config.timePerRound > 0 ? (timeRemaining / config.timePerRound) * 100 : 0
  const wordCount = currentMovie ? countWords(currentMovie) : 0
  const titleWords = currentMovie ? currentMovie.trim().split(/\s+/) : []
  const twoToneSplit = titleWords.length >= 4 ? titleWords.length - 2 : titleWords.length - 1
  const titleLead = titleWords.length > 1 ? titleWords.slice(0, twoToneSplit).join(" ") : currentMovie
  const titleAccent = titleWords.length > 1 ? titleWords.slice(twoToneSplit).join(" ") : null

  if (!currentMovie) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-base text-muted-foreground">Loading movies...</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-3 sm:p-4 py-6 sm:py-8">
      <Card className="w-full max-w-xl border border-border bg-card shadow-xl shadow-[#3b2a1e]/8 rounded-2xl">
        <CardContent className="p-5 sm:p-8 space-y-5 sm:space-y-6">
          {/* Top Progress Bar & Centered Monospace Timer */}
          <div className="space-y-3 sm:space-y-4">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full w-full origin-left rounded-full will-change-transform transition-transform duration-1000 ease-linear ${
                  timeRemaining <= 10 ? "bg-destructive" : "bg-timer-bar"
                }`}
                style={{ transform: `scaleX(${Math.max(0, Math.min(1, remainingPercentage / 100))})` }}
              />
            </div>

            <div className="text-center">
              <span
                className={`inline-block font-mono text-5xl sm:text-6xl font-bold tracking-tight tabular-nums leading-none ${
                  timeRemaining <= 10 ? "text-destructive animate-pulse will-change-opacity" : "text-foreground"
                }`}
              >
                {formatTime(timeRemaining)}
              </span>
            </div>
          </div>

          {/* Split Stats Row */}
          <div className="flex items-center justify-between text-sm border-t border-border/70 pt-4">
            <div className="flex items-baseline gap-2">
              <span className="text-muted-foreground">
                {config.maxSkips === null ? "Skipped" : "Skips Left"}
              </span>
              <span className="font-mono font-semibold text-xl sm:text-2xl tabular-nums text-foreground">
                {config.maxSkips === null ? (
                  skipped
                ) : (
                  <>
                    <span className={skipsRemaining === 0 ? "text-muted-foreground" : "text-foreground"}>
                      {skipsRemaining}
                    </span>
                    <span className="text-base text-muted-foreground">/{config.maxSkips}</span>
                  </>
                )}
              </span>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="text-muted-foreground">Score</span>
              <span className="font-mono font-semibold text-xl sm:text-2xl tabular-nums text-primary-soft">
                {score}
              </span>
            </div>
          </div>

          {/* Two-Tone Cinema Poster Movie Stage */}
          <div className="rounded-2xl border border-border/90 bg-surface-2 px-4 py-9 sm:px-8 sm:py-14 text-center space-y-3 sm:space-y-4">
            <p className="text-[11px] sm:text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">
              {wordCount} {wordCount === 1 ? "Word" : "Words"}
            </p>
            <p className="font-display text-3xl sm:text-5xl font-bold text-balance leading-[1.12] tracking-tight break-words">
              <span className="text-marquee-title">{titleLead}</span>
              {titleAccent && (
                <>
                  {" "}
                  <span className="text-primary">{titleAccent}</span>
                </>
              )}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-3">
            <Button
              size="lg"
              variant="outline"
              onClick={handleSkip}
              disabled={!canSkip}
              className="h-14 sm:h-15 rounded-xl text-base font-semibold border border-border/70 bg-muted/70 text-foreground hover:bg-muted disabled:opacity-45"
            >
              <span>
                {config.maxSkips === null
                  ? "Skip"
                  : skipsRemaining === 0
                    ? "No Skips Left"
                    : `Skip (${skipsRemaining})`}
              </span>
            </Button>
            <Button
              size="lg"
              onClick={handleNext}
              disabled={timeRemaining === 0}
              className="h-14 sm:h-15 rounded-xl text-base font-semibold shadow-lg shadow-primary/20 disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none disabled:opacity-100"
            >
              Got It!
            </Button>
          </div>

          {/* Undo last action (this turn only) */}
          <div className="flex justify-center">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleUndo}
              disabled={!lastAction || timeRemaining === 0}
              aria-label="Undo last action"
              className="h-9 gap-1.5 text-xs text-muted-foreground hover:text-foreground max-w-full"
            >
              <Undo2 className="h-3.5 w-3.5 flex-shrink-0" />
              <span className="truncate">
                {lastAction && timeRemaining > 0
                  ? `Undo "${lastAction.result === "got" ? "Got It" : "Skip"}" · ${lastAction.movie}`
                  : "Undo"}
              </span>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
