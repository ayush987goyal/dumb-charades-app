"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Trophy,
  SkipForward,
  Film,
  RotateCcw,
  UserPlus,
  ChevronDown,
  ChevronUp,
  Check,
  Clock,
  Repeat,
  ArrowRight,
  Share2,
} from "lucide-react"
import type { PlayerStanding, RosterPlayer, RoundMovieEntry, TeamId } from "@/lib/types"
import { triggerHaptic } from "@/lib/haptics"
import { buildShareText, shareOrCopyText } from "@/lib/share"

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
  const [isRecapOpen, setIsRecapOpen] = useState(false)
  const [shareStatus, setShareStatus] = useState<"idle" | "copied" | "shared">("idle")
  const accuracy = total > 0 ? Math.round((score / total) * 100) : 0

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
      setTimeout(() => setShareStatus("idle"), 2500)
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
      <Card className="w-full max-w-2xl border-2">
        <CardHeader className="text-center space-y-2">
          <div className="flex justify-center mb-1">
            <div className="rounded-full bg-primary/10 p-4">
              <Trophy className="h-12 w-12 text-primary" />
            </div>
          </div>
          {(currentRound > 1 || isRoundComplete) && (
            <div className="flex justify-center">
              <span className="inline-flex items-center rounded-full bg-primary/15 px-3 py-0.5 text-xs font-semibold text-primary">
                {isRoundComplete ? `Round ${currentRound} Complete!` : `Round ${currentRound}`}
              </span>
            </div>
          )}
          <CardTitle className="text-3xl md:text-4xl font-bold text-balance">{playerName}&apos;s Results</CardTitle>
          <CardDescription className="text-lg md:text-xl">{getMessage()}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Stats Grid */}
          <div className="grid grid-cols-3 gap-3 md:gap-4">
            <div className="bg-primary/10 rounded-xl p-4 md:p-6 text-center border border-primary/20">
              <Trophy className="h-6 w-6 md:h-8 md:w-8 text-primary mx-auto mb-2" />
              <p className="text-2xl md:text-3xl font-bold text-primary">{score}</p>
              <p className="text-xs md:text-sm text-muted-foreground mt-1">Correct</p>
            </div>
            <div className="bg-card rounded-xl p-4 md:p-6 text-center border">
              <SkipForward className="h-6 w-6 md:h-8 md:w-8 text-muted-foreground mx-auto mb-2" />
              <p className="text-2xl md:text-3xl font-bold">{skipped}</p>
              <p className="text-xs md:text-sm text-muted-foreground mt-1">Skipped</p>
            </div>
            <div className="bg-secondary/10 rounded-xl p-4 md:p-6 text-center border border-secondary/20">
              <Film className="h-6 w-6 md:h-8 md:w-8 text-secondary mx-auto mb-2" />
              <p className="text-2xl md:text-3xl font-bold text-secondary">{total}</p>
              <p className="text-xs md:text-sm text-muted-foreground mt-1">Total</p>
            </div>
          </div>

          {/* Accuracy */}
          <div className="bg-card rounded-xl p-4 md:p-6 text-center border">
            <p className="text-sm text-muted-foreground mb-2">Accuracy</p>
            <p className="text-4xl md:text-5xl font-bold text-primary">{accuracy}%</p>
          </div>

          {/* Collapsible Round Movie Recap (collapsed by default) */}
          {roundMovies.length > 0 && (
            <div className="bg-card rounded-xl border overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light")
                  setIsRecapOpen((prev) => !prev)
                }}
                aria-expanded={isRecapOpen}
                className="w-full flex items-center justify-between gap-2 p-4 hover:bg-accent/15 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Film className="h-4 w-4 text-primary flex-shrink-0" />
                  <span className="font-semibold text-sm md:text-base">
                    Review This Round&apos;s Movies ({roundMovies.length})
                  </span>
                </div>
                {isRecapOpen ? (
                  <ChevronUp className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                )}
              </button>

              {isRecapOpen && (
                <div className="px-4 pb-4 space-y-2 border-t pt-3">
                  <p className="text-xs text-muted-foreground">
                    Tap any movie to fix a buzzer call between Got It and Skipped.
                  </p>
                  <div className="space-y-2">
                    {roundMovies.map((entry, idx) => (
                      <button
                        key={`${entry.movie}-${idx}`}
                        type="button"
                        onClick={() => {
                          triggerHaptic("light")
                          onToggleMovie(idx)
                        }}
                        className="w-full flex items-center justify-between gap-3 p-3 rounded-lg bg-muted/40 hover:bg-muted/70 transition-colors text-left cursor-pointer"
                      >
                        <span className="font-medium text-sm md:text-base break-words min-w-0">
                          {entry.movie}
                        </span>
                        {entry.result === "got" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-secondary/20 text-secondary px-2.5 py-1 text-xs font-semibold flex-shrink-0">
                            <Check className="h-3.5 w-3.5" />
                            Got It
                          </span>
                        ) : entry.result === "skip" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-muted text-muted-foreground px-2.5 py-1 text-xs font-semibold flex-shrink-0">
                            <SkipForward className="h-3.5 w-3.5" />
                            Skipped
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 text-primary px-2.5 py-1 text-xs font-semibold flex-shrink-0">
                            <Clock className="h-3.5 w-3.5" />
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

          {/* Team Leaderboard for team mode */}
          {gameMode === "team" && teamScores && standings.length > 0 && (
            <div className="bg-card rounded-xl p-4 md:p-6 border">
              <h3 className="text-lg font-semibold mb-4 text-center">Team Scores</h3>
              <div className="grid grid-cols-2 gap-4">
                <div
                  className={`p-4 rounded-lg text-center border-2 ${
                    teamScores.A > teamScores.B
                      ? "bg-blue-500/20 border-blue-500"
                      : teamScores.A === teamScores.B
                        ? "bg-blue-500/10 border-blue-400"
                        : "bg-blue-500/5 border-blue-300"
                  }`}
                >
                  <p className="text-sm font-medium text-blue-600 mb-1">Team A</p>
                  <p className="text-3xl font-bold text-blue-700">{teamScores.A}</p>
                  {teamScores.A > teamScores.B && <p className="text-xs text-blue-600 mt-1">🏆 Leading!</p>}
                </div>
                <div
                  className={`p-4 rounded-lg text-center border-2 ${
                    teamScores.B > teamScores.A
                      ? "bg-green-500/20 border-green-500"
                      : teamScores.B === teamScores.A
                        ? "bg-green-500/10 border-green-400"
                        : "bg-green-500/5 border-green-300"
                  }`}
                >
                  <p className="text-sm font-medium text-green-600 mb-1">Team B</p>
                  <p className="text-3xl font-bold text-green-700">{teamScores.B}</p>
                  {teamScores.B > teamScores.A && <p className="text-xs text-green-600 mt-1">🏆 Leading!</p>}
                </div>
              </div>
            </div>
          )}

          {standings.length > 0 && (
            <div className="bg-card rounded-xl p-4 md:p-6 border">
              <h3 className="text-lg font-semibold mb-4 text-center">
                {gameMode === "team" ? "Player Scores" : "Game Leaderboard"}
              </h3>
              <div className="space-y-2">
                {standings.map((player, index) => (
                  <div
                    key={player.id}
                    className={`flex items-center justify-between p-3 rounded-lg ${
                      player.id === currentPlayerId ? "bg-primary/10 border border-primary/20" : "bg-muted/50"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 ${
                          gameMode === "individual"
                            ? index === 0
                              ? "bg-yellow-500 text-yellow-950"
                              : index === 1
                                ? "bg-gray-400 text-gray-900"
                                : index === 2
                                  ? "bg-orange-600 text-orange-50"
                                  : "bg-muted text-muted-foreground"
                            : player.team === "A"
                              ? "bg-blue-500 text-white"
                              : "bg-green-500 text-white"
                        }`}
                      >
                        {gameMode === "individual" ? index + 1 : player.team}
                      </div>
                      <div>
                        <p className="font-semibold text-sm md:text-base break-words">{player.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {player.total} {player.total === 1 ? "movie" : "movies"} • {player.accuracy}% accuracy
                          {player.turnsPlayed > 1 ? ` • ${player.turnsPlayed} turns` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-xl md:text-2xl font-bold text-primary">{player.score}</p>
                      <p className="text-xs text-muted-foreground">points</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-3">
            {isDiscoveryRound ? (
              <>
                <Button size="lg" onClick={onNextPlayer} className="w-full h-12 md:h-14 text-sm md:text-base gap-2">
                  <UserPlus className="h-4 w-4 md:h-5 md:w-5" />
                  Next Player
                </Button>
                {canStartRound2 && (
                  <Button
                    size="lg"
                    variant="secondary"
                    onClick={() => {
                      triggerHaptic("start")
                      onStartNextRound()
                    }}
                    className="w-full h-12 md:h-14 text-sm md:text-base gap-2"
                  >
                    <Repeat className="h-4 w-4 md:h-5 md:w-5" />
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
                  className="w-full h-12 md:h-14 text-sm md:text-base gap-2"
                >
                  <Repeat className="h-4 w-4 md:h-5 md:w-5" />
                  Start Round {currentRound + 1}
                </Button>
                <Button
                  size="lg"
                  variant="secondary"
                  onClick={() => {
                    triggerHaptic("light")
                    onPlayAgainSamePlayers()
                  }}
                  className="w-full h-12 md:h-14 text-sm md:text-base gap-2"
                >
                  <RotateCcw className="h-4 w-4 md:h-5 md:w-5" />
                  Play Again (Same Players)
                </Button>
              </>
            ) : (
              <Button size="lg" onClick={onNextPlayer} className="w-full h-12 md:h-14 text-sm md:text-base gap-2">
                <ArrowRight className="h-4 w-4 md:h-5 md:w-5" />
                {nextScheduledPlayer
                  ? `Next: ${nextScheduledPlayer.name}${nextScheduledPlayer.team ? ` (Team ${nextScheduledPlayer.team})` : ""}`
                  : "Next Player"}
              </Button>
            )}

            <div className="grid grid-cols-2 gap-3">
              <Button
                type="button"
                size="lg"
                variant="outline"
                onClick={handleShare}
                className="w-full h-12 md:h-14 text-sm md:text-base gap-2 bg-transparent"
              >
                {shareStatus === "idle" ? (
                  <>
                    <Share2 className="h-4 w-4 md:h-5 md:w-5" />
                    Share Score
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4 md:h-5 md:w-5 text-secondary" />
                    {shareStatus === "copied" ? "Copied!" : "Shared!"}
                  </>
                )}
              </Button>

              <Button
                size="lg"
                variant="outline"
                onClick={onNewGame}
                className="w-full h-12 md:h-14 text-sm md:text-base gap-2 bg-transparent"
              >
                <RotateCcw className="h-4 w-4 md:h-5 md:w-5" />
                New Game
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
