"use client"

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

interface GameConfirmDialogsProps {
  isNewGameDialogOpen: boolean
  onNewGameOpenChange: (open: boolean) => void
  onConfirmNewGame: () => void
  isPlayAgainDialogOpen: boolean
  onPlayAgainOpenChange: (open: boolean) => void
  onConfirmPlayAgain: () => void
  rosterCount: number
}

export function GameConfirmDialogs({
  isNewGameDialogOpen,
  onNewGameOpenChange,
  onConfirmNewGame,
  isPlayAgainDialogOpen,
  onPlayAgainOpenChange,
  onConfirmPlayAgain,
  rosterCount,
}: GameConfirmDialogsProps) {
  return (
    <>
      <AlertDialog open={isNewGameDialogOpen} onOpenChange={onNewGameOpenChange}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Start a new game?</AlertDialogTitle>
            <AlertDialogDescription>
              This will reset all current scores and return to game setup.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={onConfirmNewGame}>Start New Game</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={isPlayAgainDialogOpen} onOpenChange={onPlayAgainOpenChange}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Play again with the same players?</AlertDialogTitle>
            <AlertDialogDescription>
              This will reset all scores to 0 and start a fresh Round 1 with the same {rosterCount} players.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={onConfirmPlayAgain}>Play Again</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
