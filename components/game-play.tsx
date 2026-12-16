"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { SkipForward, Check, Trophy, Undo2 } from "lucide-react"
import type { ActiveTurnSnapshot, GameConfig, RoundMovieEntry, TurnAction } from "@/lib/types"
import { getMoviesByCategories, getRandomMovie } from "@/lib/movies"
import { selectNextMoviePool } from "@/lib/rounds"
import { triggerHaptic, requestScreenWakeLock } from "@/lib/haptics"
import { countWords } from "@/lib/word-count"
import useSound from "use-sound"

interface GamePlayProps {
  config: GameConfig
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
  onGameEnd,
  globalCompletedMovieTitles,
  sessionSeenMovieTitles,
  initialTurn,
  onTurnStateChange,
}: GamePlayProps) {
  const initialEndTime = initialTurn ? initialTurn.endTimeMs : Date.now() + config.timePerRound * 1000
  const initialRemaining = Math.max(0, Math.ceil((initialEndTime - Date.now()) / 1000))
  const restoredExpiredRef = useRef(Boolean(initialTurn && initialRemaining === 0))

  const [availableMovies, setAvailableMovies] = useState<string[]>([])
  const [currentMovie, setCurrentMovie] = useState<string>(() => initialTurn?.currentMovie ?? "")
  const [completedMovieTitles, setCompletedMovieTitles] = useState<Set<string>>(
    () => new Set(initialTurn?.completedMovieTitles ?? []),
  )
  const [shownInThisTurn, setShownInThisTurn] = useState<Set<string>>(
    () => new Set(initialTurn?.shownInThisTurn ?? (initialTurn?.currentMovie ? [initialTurn.currentMovie] : [])),
  )
  const [score, setScore] = useState(() => initialTurn?.score ?? 0)
  const [skipped, setSkipped] = useState(() => initialTurn?.skipped ?? 0)
  const [timeRemaining, setTimeRemaining] = useState(initialRemaining)
  const [isActive, setIsActive] = useState(initialRemaining > 0)
  const [actions, setActions] = useState<TurnAction[]>(() => initialTurn?.actions ?? [])
  const endTimeRef = useRef<number>(initialEndTime)
  const initializedMovieRef = useRef<boolean>(Boolean(initialTurn?.currentMovie))
  const lastWarningSecondRef = useRef<number | null>(null)
  const warningPlayedRef = useRef(initialRemaining < 10)
  const finalPlayedRef = useRef(false)

  const [playWarning] = useSound("/warning.mp3")
  const [playFinish] = useSound("/finish.mp3")
  const playWarningRef = useRef(playWarning)
  playWarningRef.current = playWarning
  const onTurnStateChangeRef = useRef(onTurnStateChange)
  onTurnStateChangeRef.current = onTurnStateChange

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

  useEffect(() => {
    const movies = getMoviesByCategories(config.categories)
    setAvailableMovies(movies)
    if (movies.length > 0 && !initializedMovieRef.current) {
      initializedMovieRef.current = true
      const pool = selectNextMoviePool(movies, globalCompletedMovieTitles, sessionSeenMovieTitles, new Set())
      const firstMovie = getRandomMovie(pool)
      setCurrentMovie(firstMovie)
      setShownInThisTurn(new Set([firstMovie]))
    }
  }, [config.categories, globalCompletedMovieTitles, sessionSeenMovieTitles])

  // Persist live turn state so an accidental mobile refresh resumes mid-round cleanly.
  useEffect(() => {
    if (!currentMovie || !onTurnStateChangeRef.current) return
    onTurnStateChangeRef.current({
      currentMovie,
      score,
      skipped,
      endTimeMs: endTimeRef.current,
      actions,
      completedMovieTitles: Array.from(completedMovieTitles),
      shownInThisTurn: Array.from(shownInThisTurn),
    })
  }, [currentMovie, score, skipped, actions, completedMovieTitles, shownInThisTurn])

  // Wall-clock countdown so timer stays accurate across sleeps/backgrounding without recreating intervals every second.
  useEffect(() => {
    if (!isActive) return

    const syncRemaining = () => {
      const remaining = Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000))
      setTimeRemaining(remaining)

      if (remaining > 0 && remaining <= 10 && lastWarningSecondRef.current !== remaining) {
        lastWarningSecondRef.current = remaining
        triggerHaptic("warning")
        if (remaining === 10 && !warningPlayedRef.current) {
          playWarningRef.current()
          warningPlayedRef.current = true
        }
      }

      if (remaining <= 0) {
        setIsActive(false)
      }
    }

    syncRemaining()
    const interval = setInterval(syncRemaining, 200)
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        syncRemaining()
      }
    }
    document.addEventListener("visibilitychange", handleVisibilityChange)

    return () => {
      clearInterval(interval)
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [isActive])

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

      triggerHaptic("finish")
      playFinish()

      setTimeout(() => {
        onGameEnd(score, skipped, score + skipped, completedMovieTitles, roundMovies)
      }, 600)
    }
  }, [isActive, timeRemaining, score, skipped, completedMovieTitles, actions, currentMovie, onGameEnd, playFinish])

  const getNextMovie = useCallback((): string => {
    const pool = selectNextMoviePool(
      availableMovies,
      globalCompletedMovieTitles,
      sessionSeenMovieTitles,
      shownInThisTurn,
    )
    const newMovie = getRandomMovie(pool)
    setCurrentMovie(newMovie)
    setShownInThisTurn((prev) => new Set([...prev, newMovie]))
    return newMovie
  }, [availableMovies, globalCompletedMovieTitles, sessionSeenMovieTitles, shownInThisTurn])

  const recordAndAdvance = useCallback(
    (result: TurnAction["result"]) => {
      if (!currentMovie) return
      const movie = currentMovie
      // Only guessed movies go into permanent history; skipped movies stay out of this turn via shownInThisTurn.
      if (result === "got") {
        setCompletedMovieTitles((prev) => new Set([...prev, movie]))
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
      setShownInThisTurn((prev) => {
        const next = new Set(prev)
        next.delete(last.replacedBy)
        return next
      })
    }
    setCurrentMovie(last.movie)
  }, [actions, timeRemaining])

  const lastAction = actions[actions.length - 1]

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, "0")}`
  }

  const progressPercentage = ((config.timePerRound - timeRemaining) / config.timePerRound) * 100
  const wordCount = currentMovie ? countWords(currentMovie) : 0

  if (!currentMovie) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-xl">Loading movies...</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-3 sm:p-4">
      <Card className="w-full max-w-3xl border-2">
        <CardContent className="p-4 sm:p-6 md:p-8 space-y-4 sm:space-y-6 md:space-y-8">
          {/* Timer Section */}
          <div className="space-y-2 sm:space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs sm:text-sm font-medium text-muted-foreground">Time Remaining</span>
              <span
                className={`text-2xl sm:text-3xl font-bold tabular-nums ${
                  timeRemaining <= 10 ? "text-destructive animate-pulse" : "text-foreground"
                }`}
              >
                {formatTime(timeRemaining)}
              </span>
            </div>
            <Progress value={progressPercentage} className="h-2 sm:h-3" />
          </div>

          {/* Score Display */}
          <div className="flex justify-center gap-6 sm:gap-8">
            <div className="flex items-center gap-2">
              <SkipForward className="h-5 w-5 sm:h-6 sm:w-6 text-muted-foreground flex-shrink-0" />
              <div className="text-left">
                <p className="text-xs sm:text-sm text-muted-foreground">
                  {config.maxSkips === null ? "Skipped" : "Skips Left"}
                </p>
                <p className="text-2xl sm:text-3xl font-bold tabular-nums">
                  {config.maxSkips === null ? (
                    skipped
                  ) : (
                    <>
                      <span className={skipsRemaining === 0 ? "text-muted-foreground" : ""}>{skipsRemaining}</span>
                      <span className="text-base sm:text-lg font-medium text-muted-foreground">
                        {" "}
                        / {config.maxSkips}
                      </span>
                    </>
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 sm:h-6 sm:w-6 text-primary flex-shrink-0" />
              <div className="text-left">
                <p className="text-xs sm:text-sm text-muted-foreground">Score</p>
                <p className="text-2xl sm:text-3xl font-bold text-primary tabular-nums">{score}</p>
              </div>
            </div>
          </div>

          {/* Movie Display */}
          <div className="bg-primary/10 rounded-xl p-6 sm:p-8 md:p-12 text-center border-2 border-primary/20 space-y-3 sm:space-y-4">
            <div className="inline-flex items-center rounded-full bg-primary/15 px-3 py-1 text-xs sm:text-sm font-semibold text-primary tracking-wide uppercase">
              {wordCount} {wordCount === 1 ? "Word" : "Words"}
            </div>
            <p className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold text-primary text-balance leading-tight break-words">
              {currentMovie}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <Button
              size="lg"
              variant="outline"
              onClick={handleSkip}
              disabled={!canSkip}
              className="h-16 sm:h-20 text-base sm:text-xl gap-2 border-2 bg-transparent"
            >
              <SkipForward className="h-5 w-5 sm:h-6 sm:w-6" />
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
              className="h-16 sm:h-20 text-base sm:text-xl gap-2"
            >
              <Check className="h-5 w-5 sm:h-6 sm:w-6" />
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
              className="gap-1.5 text-muted-foreground max-w-full"
            >
              <Undo2 className="h-4 w-4 flex-shrink-0" />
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
