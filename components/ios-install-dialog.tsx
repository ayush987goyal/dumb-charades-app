"use client"

import { PlusSquare, Share } from "lucide-react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

interface IosInstallDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function IosInstallDialog({ open, onOpenChange }: IosInstallDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Install Dumb Charades</AlertDialogTitle>
          <AlertDialogDescription>
            Add to your Home Screen to play fullscreen and offline anytime.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <ol className="rounded-xl border border-border/80 bg-surface-2 divide-y divide-border/60 text-sm text-foreground">
          <li className="flex items-center gap-3 px-4 py-3">
            <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary font-mono text-xs font-semibold">
              1
            </span>
            <span className="leading-snug">
              Tap the{" "}
              <span className="inline-flex items-center gap-1 font-semibold text-foreground align-baseline">
                <Share className="inline h-3.5 w-3.5 text-primary" />
                Share
              </span>{" "}
              icon in your browser toolbar.
            </span>
          </li>
          <li className="flex items-center gap-3 px-4 py-3">
            <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary font-mono text-xs font-semibold">
              2
            </span>
            <span className="leading-snug">
              Scroll down and tap{" "}
              <span className="inline-flex items-center gap-1 font-semibold text-foreground align-baseline">
                <PlusSquare className="inline h-3.5 w-3.5 text-primary" />
                Add to Home Screen
              </span>
              , then tap <strong className="font-semibold">Add</strong>.
            </span>
          </li>
        </ol>

        <AlertDialogFooter>
          <AlertDialogAction onClick={() => onOpenChange(false)} className="w-full sm:w-auto">
            Got it
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
