"use client"

import type React from "react"
import { createContext, useCallback, useContext, useEffect, useState } from "react"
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
import { triggerHaptic } from "@/lib/haptics"

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[]
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>
  prompt: () => Promise<void>
}

declare global {
  interface Window {
    __deferredInstallPrompt?: BeforeInstallPromptEvent | null
  }
}

interface PwaInstallContextValue {
  canInstall: boolean
  isPrompting: boolean
  resultsDismissed: boolean
  triggerInstall: () => Promise<void>
  dismissResultsPrompt: () => void
}

const DISMISS_STORAGE_KEY = "dumb-charades-install-nudge-dismissed"

const PwaInstallContext = createContext<PwaInstallContextValue>({
  canInstall: false,
  isPrompting: false,
  resultsDismissed: true,
  triggerInstall: async () => {},
  dismissResultsPrompt: () => {},
})

function detectStandalone(): boolean {
  if (typeof window === "undefined") return false
  const nav = window.navigator as Navigator & { standalone?: boolean }
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    nav.standalone === true ||
    document.referrer.startsWith("android-app://")
  )
}

function detectIOS(): boolean {
  if (typeof window === "undefined") return false
  const ua = window.navigator.userAgent
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1)
  )
}

export function PwaInstallProvider({ children }: { children: React.ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [isIOS, setIsIOS] = useState(false)
  const [isInstalled, setIsInstalled] = useState(true)
  const [isPrompting, setIsPrompting] = useState(false)
  const [iosGuideOpen, setIosGuideOpen] = useState(false)
  const [resultsDismissed, setResultsDismissed] = useState(true)

  useEffect(() => {
    const standalone = detectStandalone()
    setIsInstalled(standalone)
    setIsIOS(detectIOS())

    try {
      setResultsDismissed(window.localStorage.getItem(DISMISS_STORAGE_KEY) === "1")
    } catch {
      setResultsDismissed(false)
    }

    if (window.__deferredInstallPrompt) {
      setDeferredPrompt(window.__deferredInstallPrompt)
      window.__deferredInstallPrompt = null
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault()
      window.__deferredInstallPrompt = null
      setDeferredPrompt(e as BeforeInstallPromptEvent)
    }

    const handleAppInstalled = () => {
      window.__deferredInstallPrompt = null
      setDeferredPrompt(null)
      setIsInstalled(true)
      setIosGuideOpen(false)
    }

    const mediaQuery = window.matchMedia("(display-mode: standalone)")
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsInstalled(true)
        setDeferredPrompt(null)
      }
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt)
    window.addEventListener("appinstalled", handleAppInstalled)
    mediaQuery.addEventListener?.("change", handleDisplayModeChange)

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt)
      window.removeEventListener("appinstalled", handleAppInstalled)
      mediaQuery.removeEventListener?.("change", handleDisplayModeChange)
    }
  }, [])

  const canInstall = !isInstalled && (deferredPrompt !== null || isIOS)

  const triggerInstall = useCallback(async () => {
    triggerHaptic("light")

    if (deferredPrompt) {
      setIsPrompting(true)
      try {
        await deferredPrompt.prompt()
        const { outcome } = await deferredPrompt.userChoice
        if (outcome === "accepted") {
          setIsInstalled(true)
        }
      } catch {
        // Ignore if prompt was cancelled or unavailable
      } finally {
        window.__deferredInstallPrompt = null
        setDeferredPrompt(null)
        setIsPrompting(false)
      }
      return
    }

    if (isIOS) {
      setIosGuideOpen(true)
    }
  }, [deferredPrompt, isIOS])

  const dismissResultsPrompt = useCallback(() => {
    triggerHaptic("light")
    setResultsDismissed(true)
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, "1")
    } catch {
      // Ignore storage failures in restricted browsing modes
    }
  }, [])

  return (
    <PwaInstallContext.Provider
      value={{
        canInstall,
        isPrompting,
        resultsDismissed,
        triggerInstall,
        dismissResultsPrompt,
      }}
    >
      {children}

      <AlertDialog open={iosGuideOpen} onOpenChange={setIosGuideOpen}>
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
            <AlertDialogAction onClick={() => setIosGuideOpen(false)} className="w-full sm:w-auto">
              Got it
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PwaInstallContext.Provider>
  )
}

export function usePwaInstall() {
  return useContext(PwaInstallContext)
}
