"use client"

import type React from "react"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { User, Clock, Film, SkipForward, UserPlus } from "lucide-react"
import type { GameConfig, RosterPlayer, TeamId } from "@/lib/types"
import { CATEGORY_LABELS } from "@/lib/movies"
import { triggerHaptic } from "@/lib/haptics"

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
      onSubmitNewPlayer(name.trim())
    }
  }

  const handleLateSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (lateName.trim() && onAddLatePlayer) {
      triggerHaptic("start")
      onAddLatePlayer(lateName.trim())
      setLateName("")
      setIsAddingLate(false)
    }
  }

  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60)
    return `${minutes} minute${minutes !== 1 ? "s" : ""}`
  }

  const formatSkips = (maxSkips: number | null) => {
    if (maxSkips === null) return "Unlimited"
    if (maxSkips === 0) return "No skips"
    return `${maxSkips} ${maxSkips === 1 ? "skip" : "skips"} per turn`
  }

  const effectiveTeam = scheduledPlayer?.team ?? currentTeam

  return (
    <div className="min-h-screen flex items-center justify-center p-3 sm:p-4">
      <Card className="w-full max-w-md border-2">
        <CardHeader className="text-center space-y-2 p-4 sm:p-6">
          <div className="flex justify-center mb-1">
            <div className="rounded-full bg-primary/10 p-3 sm:p-4">
              <User className="h-10 w-10 sm:h-12 sm:w-12 text-primary" />
            </div>
          </div>
          {(currentRound > 1 || (turnNumberInRound && totalTurnsInRound)) && (
            <div className="flex justify-center">
              <span className="inline-flex items-center rounded-full bg-primary/15 px-3 py-0.5 text-xs font-semibold text-primary">
                Round {currentRound}
                {turnNumberInRound && totalTurnsInRound
                  ? ` · Turn ${turnNumberInRound} of ${totalTurnsInRound}`
                  : ""}
              </span>
            </div>
          )}
          <CardTitle className="text-2xl sm:text-3xl font-bold text-balance">
            {scheduledPlayer
              ? `${scheduledPlayer.name}'s Turn!`
              : effectiveTeam
                ? `Team ${effectiveTeam}'s Turn!`
                : "Your Turn!"}
          </CardTitle>
          <CardDescription className="text-sm sm:text-base">
            {scheduledPlayer ? `Pass the device to ${scheduledPlayer.name}` : "Pass the device to the next player"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 sm:space-y-6 p-4 sm:p-6">
          {effectiveTeam && (
            <div
              className={`text-center py-3 rounded-lg font-bold text-lg ${
                effectiveTeam === "A"
                  ? "bg-blue-500/20 text-blue-600 border-2 border-blue-500"
                  : "bg-green-500/20 text-green-600 border-2 border-green-500"
              }`}
            >
              Team {effectiveTeam}
            </div>
          )}

          {/* Game Config Display */}
          <div className="bg-primary/5 rounded-lg p-3 sm:p-4 space-y-2 border border-primary/10">
            <div className="flex items-center gap-2 text-xs sm:text-sm">
              <Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-primary flex-shrink-0" />
              <span className="font-medium">Time:</span>
              <span className="text-muted-foreground">{formatTime(gameConfig.timePerRound)}</span>
            </div>
            <div className="flex items-center gap-2 text-xs sm:text-sm">
              <SkipForward className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-primary flex-shrink-0" />
              <span className="font-medium">Skips:</span>
              <span className="text-muted-foreground">{formatSkips(gameConfig.maxSkips)}</span>
            </div>
            <div className="flex items-start gap-2 text-xs sm:text-sm">
              <Film className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-secondary mt-0.5 flex-shrink-0" />
              <div className="min-w-0 flex-1">
                <span className="font-medium">Categories:</span>
                <div className="text-muted-foreground mt-1 flex flex-wrap gap-1 break-words">
                  {gameConfig.categories.map((cat, idx) => (
                    <span key={cat} className="inline">
                      {CATEGORY_LABELS[cat]}
                      {idx < gameConfig.categories.length - 1 && ","}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {scheduledPlayer && onBeginScheduledTurn ? (
            <div className="space-y-3">
              {!isAddingLate ? (
                <>
                  <Button
                    type="button"
                    size="lg"
                    onClick={() => {
                      triggerHaptic("start")
                      onBeginScheduledTurn()
                    }}
                    className="w-full text-base sm:text-lg py-5 sm:py-6"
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
                        className="text-muted-foreground gap-1.5"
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
                        className="text-muted-foreground gap-1.5"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        Add Player
                      </Button>
                    )}
                  </div>
                </>
              ) : (
                <form onSubmit={handleLateSubmit} className="space-y-3 rounded-lg border bg-muted/30 p-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="latePlayerName" className="text-sm">
                      New player{effectiveTeam ? ` (Team ${effectiveTeam})` : ""}
                    </Label>
                    <Input
                      id="latePlayerName"
                      type="text"
                      placeholder="Player name"
                      value={lateName}
                      onChange={(e) => setLateName(e.target.value)}
                      className="h-10 text-sm"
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
                      className="bg-transparent"
                    >
                      Cancel
                    </Button>
                    <Button type="submit" size="sm" disabled={!lateName.trim()}>
                      Add &amp; Begin
                    </Button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="playerName" className="text-sm sm:text-base">
                  Enter Your Name
                </Label>
                <Input
                  id="playerName"
                  type="text"
                  placeholder="Your name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-11 sm:h-12 text-sm sm:text-base"
                  autoFocus
                />
              </div>
              <Button
                type="submit"
                size="lg"
                className="w-full text-base sm:text-lg py-5 sm:py-6"
                disabled={!name.trim()}
              >
                Begin
              </Button>
            </form>
          )}

          {onEndGame && (
            <div className="flex justify-center pt-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onEndGame}
                className="text-muted-foreground"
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
