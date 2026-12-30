"use client"

import type React from "react"
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"
import dynamic from "next/dynamic"
import { triggerHaptic } from "@/lib/haptics"

const IosInstallDialog = dynamic(
  () => import("@/components/ios-install-dialog").then((m) => m.IosInstallDialog),
  { ssr: false },
)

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

function detectStandalone(standaloneQuery: MediaQueryList): boolean {
  if (typeof window === "undefined") return false
  const nav = window.navigator as Navigator & { standalone?: boolean }
  return (
    standaloneQuery.matches ||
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
  const [iosGuideMounted, setIosGuideMounted] = useState(false)
  const [resultsDismissed, setResultsDismissed] = useState(true)

  useEffect(() => {
    const standaloneQuery = window.matchMedia("(display-mode: standalone)")
    setIsInstalled(detectStandalone(standaloneQuery))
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

    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsInstalled(true)
        setDeferredPrompt(null)
      }
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt)
    window.addEventListener("appinstalled", handleAppInstalled)
    standaloneQuery.addEventListener?.("change", handleDisplayModeChange)

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt)
      window.removeEventListener("appinstalled", handleAppInstalled)
      standaloneQuery.removeEventListener?.("change", handleDisplayModeChange)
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
      setIosGuideMounted(true)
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

  const contextValue = useMemo(
    () => ({
      canInstall,
      isPrompting,
      resultsDismissed,
      triggerInstall,
      dismissResultsPrompt,
    }),
    [canInstall, isPrompting, resultsDismissed, triggerInstall, dismissResultsPrompt],
  )

  return (
    <PwaInstallContext.Provider value={contextValue}>
      {children}

      {iosGuideMounted && <IosInstallDialog open={iosGuideOpen} onOpenChange={setIosGuideOpen} />}
    </PwaInstallContext.Provider>
  )
}

export function usePwaInstall() {
  return useContext(PwaInstallContext)
}
