"use client"

import type React from "react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SkipForward, UserPlus } from "lucide-react"
import type { GameConfig, RosterPlayer, TeamId } from "@/lib/types"
import { CATEGORY_LABELS } from "@/lib/movies/categories"
import { triggerHaptic } from "@/lib/haptics"
import { primeGameSounds } from "@/lib/sound"

interface PlayerNameInputProps {
  onSubmitNewPlayer: (name: string) => void
  onBeginScheduledTurn?: () => void
  onSkipScheduledTurn?: () => void
  onAddLatePlayer?: (name: string) => void
  gameConfig: GameConfig
  currentTeam?: TeamId
  currentRound: number
  scheduledPlayer?: RosterPlayer | null
  turnNumberInRound?: number
  totalTurnsInRound?: number
  hasScores?: boolean
  onEndGame?: () => void
}

export function PlayerNameInput({
  onSubmitNewPlayer,
  onBeginScheduledTurn,
  onSkipScheduledTurn,
  onAddLatePlayer,
  gameConfig,
  currentTeam,
  currentRound,
  scheduledPlayer,
  turnNumberInRound,
  totalTurnsInRound,
  hasScores = false,
  onEndGame,
}: PlayerNameInputProps) {
  const [name, setName] = useState("")
  const [isAddingLate, setIsAddingLate] = useState(false)
  const [lateName, setLateName] = useState("")

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim()) {
      triggerHaptic("start")
      primeGameSounds()
      onSubmitNewPlayer(name.trim())
    }
  }

  const handleLateSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (lateName.trim() && onAddLatePlayer) {
      triggerHaptic("start")
      primeGameSounds()
      onAddLatePlayer(lateName.trim())
      setLateName("")
      setIsAddingLate(false)
    }
  }

  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60)
    return `${minutes} min`
  }

  const formatSkips = (maxSkips: number | null) => {
    if (maxSkips === null) return "Unlimited"
    if (maxSkips === 0) return "No skips"
    return `${maxSkips} ${maxSkips === 1 ? "skip" : "skips"}`
  }

  const effectiveTeam = scheduledPlayer?.team ?? currentTeam

  return (
    <div className="min-h-screen flex items-center justify-center p-4 py-8">
      <Card className="w-full max-w-md border border-border bg-card shadow-xl shadow-[#3b2a1e]/8 rounded-2xl">
        <CardHeader className="text-center space-y-2.5 px-6 pt-8 pb-4 sm:px-8 sm:pt-9">
          {(currentRound > 1 || (turnNumberInRound && totalTurnsInRound)) && (
            <div className="flex justify-center">
              <span className="inline-flex items-center rounded-full border border-primary/40 bg-primary/10 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary-soft">
                Round {currentRound}
                {turnNumberInRound && totalTurnsInRound
                  ? ` · Turn ${turnNumberInRound} of ${totalTurnsInRound}`
                  : ""}
              </span>
            </div>
          )}

          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-foreground text-balance leading-tight">
            {scheduledPlayer
              ? `${scheduledPlayer.name}'s Turn!`
              : effectiveTeam
                ? `Team ${effectiveTeam}'s Turn!`
                : "Your Turn!"}
          </h1>
          <CardDescription className="text-sm text-muted-foreground">
            {scheduledPlayer ? `Pass the device to ${scheduledPlayer.name}` : "Pass the device to the next player"}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5 px-6 pb-8 sm:px-8 sm:pb-9">
          {effectiveTeam && (
            <div
              className={`text-center py-2.5 rounded-xl text-sm font-semibold tracking-wide border ${
                effectiveTeam === "A"
                  ? "bg-sky-700/10 text-sky-900 border-sky-700/30"
                  : "bg-emerald-700/10 text-emerald-900 border-emerald-700/30"
              }`}
            >
              Team {effectiveTeam}
            </div>
          )}

          {/* Hairline Game Settings Summary */}
          <div className="rounded-xl border border-border/70 bg-surface-2 divide-y divide-border/50 text-xs sm:text-sm">
            <div className="flex items-center justify-between px-4 py-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Duration
              </span>
              <span className="font-medium tabular-nums text-foreground">{formatTime(gameConfig.timePerRound)}</span>
            </div>
            <div className="flex items-center justify-between px-4 py-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Skips
              </span>
              <span className="font-medium tabular-nums text-foreground">{formatSkips(gameConfig.maxSkips)}</span>
            </div>
            <div className="flex items-start justify-between gap-4 px-4 py-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground pt-0.5 flex-shrink-0">
                Categories
              </span>
              <span className="text-right font-medium text-foreground/90 break-words">
                {gameConfig.categories.map((cat) => CATEGORY_LABELS[cat]).join(" · ")}
              </span>
            </div>
          </div>

          {scheduledPlayer && onBeginScheduledTurn ? (
            <div className="space-y-3 pt-1">
              {!isAddingLate ? (
                <>
                  <Button
                    type="button"
                    size="lg"
                    onClick={() => {
                      triggerHaptic("start")
                      primeGameSounds()
                      onBeginScheduledTurn()
                    }}
                    className="w-full h-12 sm:h-13 rounded-xl text-base font-semibold shadow-lg shadow-primary/15"
                  >
                    Begin
                  </Button>
                  <div className="flex items-center justify-center gap-2 pt-1 flex-wrap">
                    {onSkipScheduledTurn && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          triggerHaptic("light")
                          onSkipScheduledTurn()
                        }}
                        className="h-9 text-xs text-muted-foreground hover:text-foreground gap-1.5"
                      >
                        <SkipForward className="h-3.5 w-3.5" />
                        Skip Turn
                      </Button>
                    )}
                    {onAddLatePlayer && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          triggerHaptic("light")
                          setIsAddingLate(true)
                        }}
                        className="h-9 text-xs text-muted-foreground hover:text-foreground gap-1.5"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        Add Player
                      </Button>
                    )}
                  </div>
                </>
              ) : (
                <form
                  onSubmit={handleLateSubmit}
                  className="space-y-3 rounded-xl border border-border/75 bg-surface-2 p-4"
                >
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="latePlayerName"
                      className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground"
                    >
                      New player{effectiveTeam ? ` (Team ${effectiveTeam})` : ""}
                    </Label>
                    <Input
                      id="latePlayerName"
                      type="text"
                      placeholder="Player name"
                      value={lateName}
                      onChange={(e) => setLateName(e.target.value)}
                      className="h-10 rounded-lg bg-card border-border/80 text-sm focus-visible:border-primary/70 focus-visible:ring-2 focus-visible:ring-ring/35"
                      autoFocus
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setIsAddingLate(false)
                        setLateName("")
                      }}
                      className="h-10 rounded-lg border-border/80 bg-transparent text-muted-foreground hover:text-foreground"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={!lateName.trim()}
                      className="h-10 rounded-lg font-semibold disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
                    >
                      Add &amp; Begin
                    </Button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 pt-1">
              <div className="space-y-2">
                <Label
                  htmlFor="playerName"
                  className="text-[11px] font-semibold uppercase tracking-[0.15em] text-muted-foreground"
                >
                  Enter Your Name
                </Label>
                <Input
                  id="playerName"
                  type="text"
                  placeholder="Your name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-12 rounded-xl bg-surface-2/60 border-border/80 text-base px-4 focus-visible:border-primary/70 focus-visible:ring-2 focus-visible:ring-ring/35"
                  autoFocus
                />
              </div>
              <Button
                type="submit"
                size="lg"
                className="w-full h-12 sm:h-13 rounded-xl text-base font-semibold shadow-lg shadow-primary/15 disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none disabled:opacity-100"
                disabled={!name.trim()}
              >
                Begin
              </Button>
            </form>
          )}

          {onEndGame && (
            <div className="text-center pt-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  triggerHaptic("light")
                  onEndGame()
                }}
                className="h-9 text-xs text-muted-foreground hover:text-foreground"
              >
                {hasScores ? "End Game" : "Back to Setup"}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
