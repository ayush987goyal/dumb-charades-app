"use client"

import { useEffect, useState } from "react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import {
  Trash2,
  ChevronDown,
  Play,
  X,
  Minus,
  Plus,
  Settings,
  UserCircle,
  Clapperboard,
  Trophy,
  History,
  Download,
} from "lucide-react"
import {
  type MovieCategory,
  MOVIE_CATEGORIES,
  MOVIE_CATEGORY_LINKS,
  CATEGORY_LABELS,
  VALID_CATEGORIES,
} from "@/lib/movies/categories"
import type { ActiveGameSession, GameConfig } from "@/lib/types"
import { getTeamScores } from "@/lib/rounds"
import { clearMovieHistory, getCompletedMovies } from "@/lib/storage"
import { triggerHaptic } from "@/lib/haptics"
import { usePwaInstall } from "@/components/pwa-install-provider"

const ClearHistoryDialog = dynamic(
  () => import("@/components/clear-history-dialog").then((m) => m.ClearHistoryDialog),
  { ssr: false },
)

interface GameSetupProps {
  onStartGame: (config: GameConfig) => void
  onHistoryCleared?: () => void
  resumableSession?: ActiveGameSession | null
  onResumeSession?: () => void
  onDiscardSession?: () => void
  onPreloadNext?: () => void
  onPreloadResume?: () => void
}

function summarizeSession(session: ActiveGameSession): string {
  const parts: string[] = []
  if (session.currentRound > 1) {
    parts.push(`Round ${session.currentRound}`)
  }
  if (session.turns.length > 0) {
    if (session.gameConfig.gameMode === "team") {
      const scores = getTeamScores(session.turns)
      parts.push(`Team A: ${scores.A} · Team B: ${scores.B}`)
    } else {
      const count = session.turns.length
      parts.push(`${count} ${count === 1 ? "turn" : "turns"} played`)
    }
  }
  if (session.screen === "playing" && session.playerName) {
    parts.push(`${session.playerName}'s turn in progress`)
  } else if (session.screen === "playerEntry") {
    const nextScheduled = session.roundQueue[session.queueIndex]
    if (nextScheduled) {
      parts.push(`${nextScheduled.name} up next`)
    } else if (session.gameConfig.gameMode === "team") {
      parts.push(`Team ${session.currentTeam} up next`)
    }
  } else if (session.screen === "results" && session.playerName) {
    parts.push(`${session.playerName}'s results`)
  }
  return parts.join(" • ") || "Saved game ready to continue"
}

const TIME_OPTIONS = [
  { label: "1m", ariaLabel: "1 minute", value: 60 },
  { label: "2m", ariaLabel: "2 minutes", value: 120 },
  { label: "3m", ariaLabel: "3 minutes", value: 180 },
  { label: "5m", ariaLabel: "5 minutes", value: 300 },
]

export function GameSetup({
  onStartGame,
  onHistoryCleared,
  resumableSession,
  onResumeSession,
  onDiscardSession,
  onPreloadNext,
  onPreloadResume,
}: GameSetupProps) {
  const { canInstall, isPrompting, triggerInstall } = usePwaInstall()
  const [timePerRound, setTimePerRound] = useState(120)
  const [maxSkips, setMaxSkips] = useState<number | null>(null)
  const [selectedCategories, setSelectedCategories] = useState<MovieCategory[]>(["bollywood"])
  const [gameMode, setGameMode] = useState<"individual" | "team">("team")
  // Start at 0 and read localStorage after mount, so the server and first client render match.
  const [completedCount, setCompletedCount] = useState(0)
  const [isClearDialogOpen, setIsClearDialogOpen] = useState(false)
  const [clearDialogMounted, setClearDialogMounted] = useState(false)

  useEffect(() => {
    setCompletedCount(getCompletedMovies().length)
    const params = new URLSearchParams(window.location.search)
    const requestedCategory = params.get("category")
    if (requestedCategory && VALID_CATEGORIES.has(requestedCategory)) {
      setSelectedCategories([requestedCategory as MovieCategory])
    }
  }, [])

  const handleCategoryToggle = (category: MovieCategory) => {
    triggerHaptic("light")
    setSelectedCategories((prev) =>
      prev.includes(category) ? prev.filter((c) => c !== category) : [...prev, category],
    )
  }

  const handleStart = () => {
    if (selectedCategories.length === 0) return
    triggerHaptic("start")
    onStartGame({ timePerRound, categories: selectedCategories, gameMode, maxSkips })
  }

  const handleClearHistory = () => {
    clearMovieHistory()
    setCompletedCount(0)
    setIsClearDialogOpen(false)
    onHistoryCleared?.()
  }

  const hasResumableBanner = Boolean(resumableSession && onResumeSession && onDiscardSession)

  return (
    <div
      className={`min-h-screen flex items-start justify-center p-4 py-8 sm:py-12 ${
        hasResumableBanner ? "pb-32 sm:pb-28" : ""
      }`}
    >
      <Card className="w-full max-w-xl border border-border bg-card shadow-xl shadow-[#3b2a1e]/8 rounded-2xl">
        <CardHeader className="text-center space-y-2.5 px-6 pt-8 pb-5 sm:px-8 sm:pt-10 sm:pb-6">
          <h1 className="font-display text-4xl sm:text-[2.75rem] font-bold tracking-tight leading-none text-balance">
            <span className="text-foreground">Dumb</span>{" "}
            <span className="text-primary">Charades</span>
          </h1>
          <p className="text-[11px] sm:text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            Setup New Game
          </p>
        </CardHeader>

        <CardContent className="space-y-6 px-6 pb-8 sm:px-8 sm:pb-9">
          {/* Game Mode — Unified Segmented Pill */}
          <div className="space-y-2.5">
            <div
              role="radiogroup"
              aria-label="Game Mode"
              className="grid grid-cols-2 rounded-full bg-muted/70 p-1 border border-border/60"
            >
              <button
                type="button"
                role="radio"
                aria-checked={gameMode === "team"}
                onClick={() => {
                  triggerHaptic("light")
                  setGameMode("team")
                }}
                className={`rounded-full py-2.5 text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card ${
                  gameMode === "team"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Team Mode
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={gameMode === "individual"}
                onClick={() => {
                  triggerHaptic("light")
                  setGameMode("individual")
                }}
                className={`rounded-full py-2.5 text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card ${
                  gameMode === "individual"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Individual
              </button>
            </div>
            <p className="text-center text-xs text-muted-foreground">
              {gameMode === "team"
                ? "Players alternate between Team A and Team B"
                : "Each player competes individually"}
            </p>
          </div>

          {/* Round Duration */}
          <div className="space-y-3 pt-5 border-t border-border/60">
            <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">
              Round Duration
            </p>
            <div className="grid grid-cols-4 gap-2.5">
              {TIME_OPTIONS.map((option) => {
                const isSelected = timePerRound === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-label={option.ariaLabel}
                    aria-pressed={isSelected}
                    onClick={() => {
                      triggerHaptic("light")
                      setTimePerRound(option.value)
                    }}
                    className={`h-11 sm:h-12 rounded-xl border text-sm font-medium tabular-nums transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card ${
                      isSelected
                        ? "border-primary/85 bg-primary/14 text-foreground font-semibold"
                        : "border-border/80 bg-transparent text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                    }`}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Allowed Skips Per Turn */}
          <div className="space-y-3 pt-5 border-t border-border/60">
            <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">
              Allowed Skips
            </p>
            <div
              className={`grid gap-2.5 ${maxSkips !== null ? "grid-cols-[1fr_1.35fr] sm:grid-cols-2" : "grid-cols-2"}`}
            >
              <button
                type="button"
                aria-pressed={maxSkips === null}
                onClick={() => {
                  triggerHaptic("light")
                  setMaxSkips(null)
                }}
                className={`h-12 rounded-xl border text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card ${
                  maxSkips === null
                    ? "border-primary/85 bg-primary/14 text-foreground font-semibold"
                    : "border-border/80 bg-transparent text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                }`}
              >
                Unlimited
              </button>

              {maxSkips === null ? (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light")
                    setMaxSkips(3)
                  }}
                  className="h-12 rounded-xl border border-border/80 bg-transparent text-sm font-medium text-muted-foreground hover:bg-accent/60 hover:text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                >
                  Set Limit
                </button>
              ) : (
                <div className="flex h-12 items-center justify-between rounded-xl border border-primary/85 bg-primary/14 px-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Decrease allowed skips"
                    disabled={maxSkips <= 0}
                    onClick={() => {
                      triggerHaptic("light")
                      setMaxSkips((prev) => Math.max(0, (prev ?? 3) - 1))
                    }}
                    className="h-10 w-10 flex-shrink-0 rounded-lg text-foreground hover:bg-primary/20"
                  >
                    <Minus className="h-4 w-4" />
                  </Button>
                  <span className="text-sm font-semibold tabular-nums whitespace-nowrap px-1 text-center text-foreground">
                    {maxSkips === 0 ? "No skips" : `${maxSkips} ${maxSkips === 1 ? "skip" : "skips"}`}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Increase allowed skips"
                    disabled={maxSkips >= 99}
                    onClick={() => {
                      triggerHaptic("light")
                      setMaxSkips((prev) => Math.min(99, (prev ?? 3) + 1))
                    }}
                    className="h-10 w-10 rounded-lg text-foreground hover:bg-primary/20"
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {maxSkips === null
                ? "Players can skip as many movies as they want"
                : maxSkips === 0
                  ? "Skipping is disabled during turns"
                  : `Each player can skip up to ${maxSkips} ${maxSkips === 1 ? "movie" : "movies"} per turn`}
            </p>
          </div>

          {/* Movie Categories — Warm Hairline Pills */}
          <div className="space-y-3 pt-5 border-t border-border/60">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">
                Categories
              </p>
              <span className="text-xs text-muted-foreground">
                Selected: {selectedCategories.length} {selectedCategories.length === 1 ? "category" : "categories"}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {MOVIE_CATEGORIES.map((category) => {
                const isChecked = selectedCategories.includes(category)
                return (
                  <button
                    key={category}
                    type="button"
                    aria-pressed={isChecked}
                    onClick={() => handleCategoryToggle(category)}
                    className={`rounded-full px-4 py-2.5 text-sm font-medium border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card ${
                      isChecked
                        ? "border-primary/85 bg-primary/14 text-foreground"
                        : "border-border/80 bg-transparent text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                    }`}
                  >
                    {CATEGORY_LABELS[category]}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Primary CTA */}
          <div className="pt-1">
            <Button
              size="lg"
              className="w-full h-12 sm:h-13 rounded-xl text-base font-semibold shadow-lg shadow-primary/15 disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none disabled:opacity-100"
              onClick={handleStart}
              onPointerEnter={onPreloadNext}
              onFocus={onPreloadNext}
              disabled={selectedCategories.length === 0}
            >
              Continue to Player Entry
            </Button>
          </div>

          {/* Instructions section (native <details> keeps copy in initial HTML for crawlers while collapsed by default) */}
          <details className="group pt-5 border-t border-border/60">
            <summary className="w-full flex items-center justify-between gap-2 py-1.5 px-2 -mx-2 rounded-lg hover:bg-accent/50 transition-colors cursor-pointer list-none [&::-webkit-details-marker]:hidden">
              <h2 className="font-display text-lg font-semibold text-foreground">How to Play</h2>
              <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
            </summary>

            <div className="grid gap-3.5 pt-4">
              <div className="flex gap-3">
                <div className="flex-shrink-0 pt-0.5">
                  <div className="rounded-full bg-primary/12 p-2">
                    <Settings className="h-3.5 w-3.5 text-primary" />
                  </div>
                </div>
                <div className="space-y-0.5">
                  <h3 className="font-semibold text-sm text-foreground">Game Setup (One Time)</h3>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                    Configure the game mode, time per round, allowed skips, and movie categories. These settings apply
                    to all players.
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                <div className="flex-shrink-0 pt-0.5">
                  <div className="rounded-full bg-secondary/12 p-2">
                    <UserCircle className="h-3.5 w-3.5 text-secondary" />
                  </div>
                </div>
                <div className="space-y-0.5">
                  <h3 className="font-semibold text-sm text-foreground">Player Turns &amp; Multi-Round</h3>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                    Players enter their name once in Round 1, then rotate automatically in Round 2+. The timer starts
                    immediately after clicking Begin, with audio cues at 10 seconds and time&apos;s up.
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                <div className="flex-shrink-0 pt-0.5">
                  <div className="rounded-full bg-primary/12 p-2">
                    <Clapperboard className="h-3.5 w-3.5 text-primary" />
                  </div>
                </div>
                <div className="space-y-0.5">
                  <h3 className="font-semibold text-sm text-foreground">Acting Out Movies</h3>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                    Act out the movie shown without speaking. Tap <strong className="text-foreground">Got It!</strong>{" "}
                    when guessed correctly (1 point) or <strong className="text-foreground">Skip</strong> to pass.
                    Guessed movies won&apos;t repeat.
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                <div className="flex-shrink-0 pt-0.5">
                  <div className="rounded-full bg-secondary/12 p-2">
                    <Trophy className="h-3.5 w-3.5 text-secondary" />
                  </div>
                </div>
                <div className="space-y-0.5">
                  <h3 className="font-semibold text-sm text-foreground">Scoring &amp; Results</h3>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                    After time runs out, review your round&apos;s movies, check cumulative standings, or share the
                    scoreboard to your group.
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                <div className="flex-shrink-0 pt-0.5">
                  <div className="rounded-full bg-primary/12 p-2">
                    <History className="h-3.5 w-3.5 text-primary" />
                  </div>
                </div>
                <div className="space-y-0.5">
                  <h3 className="font-semibold text-sm text-foreground">Movie History</h3>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                    Guessed movies are remembered across games. Use{" "}
                    <strong className="text-foreground">Clear History</strong> whenever you want to reset the deck.
                  </p>
                </div>
              </div>
            </div>
          </details>

          {/* Movie History — rendered below the fold after How to Play so post-hydration reveal causes zero CLS */}
          {completedCount > 0 && (
            <div className="pt-5 border-t border-border/60 flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">
                  Movie History
                </p>
                <p className="text-xs text-muted-foreground">
                  {completedCount} {completedCount === 1 ? "movie" : "movies"} completed across all games
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setClearDialogMounted(true)
                  setIsClearDialogOpen(true)
                }}
                className="gap-1.5 h-9 rounded-lg border-border/80 bg-transparent text-muted-foreground hover:text-foreground"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear History
              </Button>
            </div>
          )}

          {/* Quiet PWA Install Row — shown only when installable and not already in standalone mode */}
          {canInstall && (
            <div className="pt-5 border-t border-border/60">
              <div className="rounded-xl border border-border/75 bg-surface-2 px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary">
                    <Download className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground leading-tight">Install App</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Play fullscreen &amp; offline anytime</p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isPrompting}
                  onClick={triggerInstall}
                  className="h-9 flex-shrink-0 rounded-lg border-primary/45 bg-primary/10 px-3.5 text-xs font-semibold text-primary hover:bg-primary/18 hover:text-primary"
                >
                  Install
                </Button>
              </div>
            </div>
          )}

          {/* Footer credit with GitHub link and crawlable category list links */}
          <div className="text-center pt-5 border-t border-border/50 space-y-2.5">
            <p className="text-xs text-muted-foreground leading-relaxed">
              Free online Dumb Charades (Damsharas) movie generator featuring 1,100+ actable Bollywood (Hindi),
              Hollywood, South Indian (Telugu, Tamil, Malayalam, Kannada), and World Cinema movies with word counts and
              team timer.
            </p>
            <nav
              aria-label="Movie lists"
              className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-muted-foreground"
            >
              <span>Browse lists:</span>
              {MOVIE_CATEGORY_LINKS.map((page, idx) => (
                <span key={page.slug} className="inline-flex items-center gap-2">
                  {idx > 0 && <span aria-hidden="true">·</span>}
                  <Link
                    href={`/movies/${page.slug}`}
                    className="font-medium text-primary-soft hover:text-primary hover:underline transition-colors"
                  >
                    {page.shortLabel}
                  </Link>
                </span>
              ))}
            </nav>
            <p className="text-xs text-muted-foreground">
              Made with <span className="text-red-500 inline-block">♥</span> by{" "}
              <a
                href="https://github.com/ayush987goyal"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary hover:underline transition-colors"
              >
                Ayush Goyal
              </a>
              {" · "}
              <a
                href="https://github.com/ayush987goyal/dumb-charades-app/issues/new?template=movie-update.yml"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary hover:underline transition-colors"
              >
                Suggest or report a movie
              </a>
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Fixed bottom-anchored Resume bar: 1-tap visible above the fold with zero layout shift */}
      {resumableSession && onResumeSession && onDiscardSession && (
        <div
          role="region"
          aria-label="Resume saved game"
          className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-xl"
        >
          <div className="rounded-2xl bg-card/95 backdrop-blur-md border border-primary/40 p-3.5 sm:p-4 shadow-2xl shadow-[#3b2a1e]/18 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-sm font-semibold text-foreground">Game in progress</p>
              <p className="text-xs text-muted-foreground break-words">{summarizeSession(resumableSession)}</p>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <Button
                size="sm"
                onClick={() => {
                  triggerHaptic("start")
                  onResumeSession()
                }}
                onPointerEnter={onPreloadResume}
                onFocus={onPreloadResume}
                className="gap-1.5 rounded-lg"
              >
                <Play className="h-3.5 w-3.5" />
                Resume
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  triggerHaptic("light")
                  onDiscardSession()
                }}
                aria-label="Discard saved game"
                className="gap-1 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
                Discard
              </Button>
            </div>
          </div>
        </div>
      )}

      {clearDialogMounted && (
        <ClearHistoryDialog
          open={isClearDialogOpen}
          onOpenChange={setIsClearDialogOpen}
          onConfirm={handleClearHistory}
        />
      )}
    </div>
  )
}
