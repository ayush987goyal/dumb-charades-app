"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card"
import {
  RotateCcw,
  UserPlus,
  ChevronDown,
  ChevronUp,
  Check,
  Clock,
  Repeat,
  ArrowRight,
  Share2,
  SkipForward,
  Download,
  X,
} from "lucide-react"
import type { PlayerStanding, RosterPlayer, RoundMovieEntry, TeamId } from "@/lib/types"
import { triggerHaptic } from "@/lib/haptics"
import { buildShareText, shareOrCopyText } from "@/lib/share"
import { usePwaInstall } from "@/components/pwa-install-provider"

interface GameResultsProps {
  currentPlayerId: string | null
  playerName: string
  score: number
  skipped: number
  total: number
  roundMovies: RoundMovieEntry[]
  standings: PlayerStanding[]
  teamScores: Record<TeamId, number> | null
  gameMode: "individual" | "team"
  currentRound: number
  rosterCount: number
  isDiscoveryRound: boolean
  canStartRound2: boolean
  isRoundComplete: boolean
  nextScheduledPlayer?: RosterPlayer | null
  onToggleMovie: (index: number) => void
  onNextPlayer: () => void
  onStartNextRound: () => void
  onPlayAgainSamePlayers: () => void
  onNewGame: () => void
}

export function GameResults({
  currentPlayerId,
  playerName,
  score,
  skipped,
  total,
  roundMovies,
  standings,
  teamScores,
  gameMode,
  currentRound,
  rosterCount,
  isDiscoveryRound,
  canStartRound2,
  isRoundComplete,
  nextScheduledPlayer,
  onToggleMovie,
  onNextPlayer,
  onStartNextRound,
  onPlayAgainSamePlayers,
  onNewGame,
}: GameResultsProps) {
  const { canInstall, isPrompting, resultsDismissed, triggerInstall, dismissResultsPrompt } = usePwaInstall()
  const [isRecapOpen, setIsRecapOpen] = useState(false)
  const [shareStatus, setShareStatus] = useState<"idle" | "copied" | "shared">("idle")
  const shareResetTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const accuracy = total > 0 ? Math.round((score / total) * 100) : 0

  useEffect(() => {
    return () => {
      if (shareResetTimeoutRef.current !== null) {
        clearTimeout(shareResetTimeoutRef.current)
      }
    }
  }, [])

  const handleShare = async () => {
    triggerHaptic("light")
    const shareText = buildShareText({
      gameMode,
      currentRound,
      teamScores,
      standings,
      playerName,
      score,
      accuracy,
    })
    const outcome = await shareOrCopyText(shareText)
    if (outcome === "copied" || outcome === "shared") {
      setShareStatus(outcome)
      if (shareResetTimeoutRef.current !== null) {
        clearTimeout(shareResetTimeoutRef.current)
      }
      shareResetTimeoutRef.current = setTimeout(() => {
        shareResetTimeoutRef.current = null
        setShareStatus("idle")
      }, 2500)
    }
  }

  const getMessage = () => {
    if (accuracy >= 80) return "Outstanding Performance!"
    if (accuracy >= 60) return "Great Job!"
    if (accuracy >= 40) return "Good Effort!"
    return "Keep Practicing!"
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 py-8">
      <Card className="w-full max-w-xl border border-border bg-card shadow-xl shadow-[#3b2a1e]/8 rounded-2xl">
        <CardHeader className="text-center space-y-2 px-6 pt-8 pb-4 sm:px-8 sm:pt-9">
          {(currentRound > 1 || isRoundComplete) && (
            <div className="flex justify-center">
              <span className="inline-flex items-center rounded-full border border-primary/40 bg-primary/10 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary-soft">
                {isRoundComplete ? `Round ${currentRound} Complete!` : `Round ${currentRound}`}
              </span>
            </div>
          )}
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-foreground text-balance leading-tight">
            {playerName}&apos;s Results
          </h1>
          <CardDescription className="text-sm sm:text-base text-muted-foreground">{getMessage()}</CardDescription>
        </CardHeader>

        <CardContent className="space-y-6 px-5 pb-8 sm:px-8 sm:pb-9">
          {/* Responsive Hairline Stats Strip: 2x2 on narrow phones, 4-col bar on sm+ */}
          <div className="rounded-xl border border-border/90 bg-surface-2 grid grid-cols-2 sm:grid-cols-4 text-center overflow-hidden">
            <div className="py-3.5 px-2 border-b border-r border-border/70 sm:border-b-0">
              <p className="font-mono text-2xl sm:text-3xl font-bold text-primary-soft tabular-nums">{score}</p>
              <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground mt-1">Correct</p>
            </div>
            <div className="py-3.5 px-2 border-b border-border/70 sm:border-b-0 sm:border-r">
              <p className="font-mono text-2xl sm:text-3xl font-bold text-foreground tabular-nums">{skipped}</p>
              <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground mt-1">Skipped</p>
            </div>
            <div className="py-3.5 px-2 border-r border-border/70">
              <p className="font-mono text-2xl sm:text-3xl font-bold text-foreground tabular-nums">{total}</p>
              <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground mt-1">Total</p>
            </div>
            <div className="py-3.5 px-2">
              <p className="font-mono text-2xl sm:text-3xl font-bold text-secondary tabular-nums">{accuracy}%</p>
              <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground mt-1">Accuracy</p>
            </div>
          </div>

          {/* Collapsible Round Movie Recap (collapsed by default) */}
          {roundMovies.length > 0 && (
            <div className="rounded-xl border border-border/90 bg-surface-2 overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light")
                  setIsRecapOpen((prev) => !prev)
                }}
                aria-expanded={isRecapOpen}
                className="w-full flex items-center justify-between gap-2 px-4 py-3.5 hover:bg-accent/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <span className="font-semibold text-sm text-foreground">
                  Review This Round&apos;s Movies ({roundMovies.length})
                </span>
                {isRecapOpen ? (
                  <ChevronUp className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                )}
              </button>

              {isRecapOpen && (
                <div className="px-4 pb-4 space-y-2 border-t border-border/70 pt-3">
                  <p className="text-xs text-muted-foreground">
                    Tap any movie to fix a buzzer call between Got It and Skipped.
                  </p>
                  <div className="space-y-1.5">
                    {roundMovies.map((entry, idx) => (
                      <button
                        key={`${entry.movie}-${idx}`}
                        type="button"
                        onClick={() => {
                          triggerHaptic("light")
                          onToggleMovie(idx)
                        }}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-card/80 hover:bg-accent/70 border border-border/50 transition-colors text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="font-medium text-sm break-words min-w-0 text-foreground">{entry.movie}</span>
                        {entry.result === "got" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-secondary/15 text-secondary px-2.5 py-0.5 text-xs font-semibold flex-shrink-0">
                            <Check className="h-3 w-3" />
                            Got It
                          </span>
                        ) : entry.result === "skip" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-muted text-muted-foreground px-2.5 py-0.5 text-xs font-semibold flex-shrink-0">
                            <SkipForward className="h-3 w-3" />
                            Skipped
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-primary/12 text-primary-soft px-2.5 py-0.5 text-xs font-semibold flex-shrink-0">
                            <Clock className="h-3 w-3" />
                            Time&apos;s Up
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Team Scores */}
          {gameMode === "team" && teamScores && standings.length > 0 && (
            <div className="space-y-3 pt-4 border-t border-border/70">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">
                Team Scores
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <div
                  className={`p-4 rounded-xl text-center border transition-colors ${
                    teamScores.A > teamScores.B
                      ? "bg-sky-700/10 border-sky-700/45"
                      : "bg-surface-2 border-border/90"
                  }`}
                >
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-sky-900 mb-1">Team A</p>
                  <p className="font-mono text-3xl font-bold text-sky-900 tabular-nums">{teamScores.A}</p>
                  {teamScores.A > teamScores.B && (
                    <p className="text-[11px] font-medium text-sky-800 mt-1">Leading</p>
                  )}
                </div>
                <div
                  className={`p-4 rounded-xl text-center border transition-colors ${
                    teamScores.B > teamScores.A
                      ? "bg-emerald-700/10 border-emerald-700/45"
                      : "bg-surface-2 border-border/90"
                  }`}
                >
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-900 mb-1">Team B</p>
                  <p className="font-mono text-3xl font-bold text-emerald-900 tabular-nums">{teamScores.B}</p>
                  {teamScores.B > teamScores.A && (
                    <p className="text-[11px] font-medium text-emerald-800 mt-1">Leading</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Player Standings */}
          {standings.length > 0 && (
            <div className="space-y-3 pt-4 border-t border-border/70">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">
                {gameMode === "team" ? "Player Scores" : "Game Leaderboard"}
              </h2>
              <div className="rounded-xl border border-border/90 bg-surface-2 divide-y divide-border/70 overflow-hidden">
                {standings.map((player, index) => (
                  <div
                    key={player.id}
                    className={`flex items-center justify-between px-4 py-3 ${
                      player.id === currentPlayerId ? "bg-primary/8" : ""
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center font-mono font-semibold text-xs flex-shrink-0 ${
                          gameMode === "individual"
                            ? index === 0
                              ? "bg-amber-600/15 text-amber-900 border border-amber-700/35"
                              : index === 1
                                ? "bg-stone-500/15 text-stone-800 border border-stone-600/30"
                                : index === 2
                                  ? "bg-primary/12 text-primary border border-primary/35"
                                  : "bg-muted text-muted-foreground"
                            : player.team === "A"
                              ? "bg-sky-700/15 text-sky-900 border border-sky-700/35"
                              : "bg-emerald-700/15 text-emerald-900 border border-emerald-700/35"
                        }`}
                      >
                        {gameMode === "individual" ? index + 1 : player.team}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-foreground break-words">{player.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {player.total} {player.total === 1 ? "movie" : "movies"} • {player.accuracy}% accuracy
                          {player.turnsPlayed > 1 ? ` • ${player.turnsPlayed} turns` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0 pl-3">
                      <p className="font-mono text-xl font-bold text-primary-soft tabular-nums leading-none">
                        {player.score}
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">pts</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-2.5 pt-2">
            {isDiscoveryRound ? (
              <>
                <Button
                  size="lg"
                  onClick={onNextPlayer}
                  className="w-full h-12 sm:h-13 rounded-xl text-base font-semibold gap-2 shadow-lg shadow-primary/15"
                >
                  <UserPlus className="h-4 w-4" />
                  Next Player
                </Button>
                {canStartRound2 && (
                  <Button
                    size="lg"
                    variant="outline"
                    onClick={() => {
                      triggerHaptic("start")
                      onStartNextRound()
                    }}
                    className="w-full h-12 sm:h-13 rounded-xl text-base font-semibold gap-2 border-secondary/50 bg-secondary/12 text-secondary hover:bg-secondary/20 hover:text-secondary"
                  >
                    <Repeat className="h-4 w-4" />
                    Start Round 2 ({rosterCount} players)
                  </Button>
                )}
              </>
            ) : isRoundComplete ? (
              <>
                <Button
                  size="lg"
                  onClick={() => {
                    triggerHaptic("start")
                    onStartNextRound()
                  }}
                  className="w-full h-12 sm:h-13 rounded-xl text-base font-semibold gap-2 shadow-lg shadow-primary/15"
                >
                  <Repeat className="h-4 w-4" />
                  Start Round {currentRound + 1}
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  onClick={() => {
                    triggerHaptic("light")
                    onPlayAgainSamePlayers()
                  }}
                  className="w-full h-12 sm:h-13 rounded-xl text-sm sm:text-base font-semibold gap-2 border-border/80 bg-muted/50 text-foreground hover:bg-muted"
                >
                  <RotateCcw className="h-4 w-4" />
                  Play Again (Same Players)
                </Button>
              </>
            ) : (
              <Button
                size="lg"
                onClick={onNextPlayer}
                className="w-full h-12 sm:h-13 rounded-xl text-base font-semibold gap-2 shadow-lg shadow-primary/15"
              >
                <ArrowRight className="h-4 w-4" />
                {nextScheduledPlayer
                  ? `Next: ${nextScheduledPlayer.name}${nextScheduledPlayer.team ? ` (Team ${nextScheduledPlayer.team})` : ""}`
                  : "Next Player"}
              </Button>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <Button
                type="button"
                size="lg"
                variant="outline"
                onClick={handleShare}
                className="w-full h-11 sm:h-12 rounded-xl text-sm font-medium gap-2 border-border/80 bg-transparent text-muted-foreground hover:text-foreground"
              >
                {shareStatus === "idle" ? (
                  <>
                    <Share2 className="h-4 w-4" />
                    Share Score
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4 text-secondary" />
                    {shareStatus === "copied" ? "Copied!" : "Shared!"}
                  </>
                )}
              </Button>

              <Button
                size="lg"
                variant="outline"
                onClick={onNewGame}
                className="w-full h-11 sm:h-12 rounded-xl text-sm font-medium gap-2 border-border/80 bg-transparent text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="h-4 w-4" />
                New Game
              </Button>
            </div>

            {canInstall && !resultsDismissed && (
              <div className="pt-2">
                <div className="rounded-xl border border-border/75 bg-surface-2/90 px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Download className="h-4 w-4 flex-shrink-0 text-primary" />
                    <p className="text-xs text-muted-foreground leading-snug">
                      Install for instant offline play
                    </p>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      disabled={isPrompting}
                      onClick={triggerInstall}
                      className="h-8 rounded-lg px-3 text-xs font-semibold"
                    >
                      Install
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Dismiss install prompt"
                      onClick={dismissResultsPrompt}
                      className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
