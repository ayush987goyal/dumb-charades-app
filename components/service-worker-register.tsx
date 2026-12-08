"use client"

import { useEffect } from "react"
import useSound from "use-sound"

function normalizeStaticUrl(rawUrl: string | null | undefined, origin: string): string | null {
  if (!rawUrl) return null
  try {
    const parsed = new URL(rawUrl, origin)
    if (parsed.origin === origin && parsed.pathname.startsWith("/_next/static/")) {
      return parsed.href
    }
  } catch {
    // Ignore malformed URLs
  }
  return null
}

function collectStaticResourceUrls(): string[] {
  const urls = new Set<string>()
  const origin = window.location.origin

  const addIfStatic = (rawUrl: string | null | undefined) => {
    const normalized = normalizeStaticUrl(rawUrl, origin)
    if (normalized) urls.add(normalized)
  }

  if (typeof performance !== "undefined" && typeof performance.getEntriesByType === "function") {
    for (const entry of performance.getEntriesByType("resource")) {
      addIfStatic(entry.name)
    }
  }

  document.querySelectorAll('script[src], link[rel="stylesheet"][href], link[rel="preload"][href]').forEach((el) => {
    addIfStatic(el.getAttribute("src") || el.getAttribute("href"))
  })

  return [...urls]
}

export function ServiceWorkerRegister() {
  // Pre-warm use-sound's lazy-loaded `howler` chunk on visit #1 without fetching or playing audio,
  // so offline audio playback works even if the user never started a game while online.
  useSound("/warning.mp3", { preload: false, soundEnabled: false })

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return

    let cancelled = false
    let registration: ServiceWorkerRegistration | undefined
    let activeWorker: ServiceWorker | null = null
    let observer: PerformanceObserver | undefined
    const origin = window.location.origin
    const sentUrls = new Set<string>()
    const pendingUrls = new Set<string>()

    const getTargetWorker = (): ServiceWorker | null => {
      if (navigator.serviceWorker.controller) return navigator.serviceWorker.controller
      if (activeWorker && activeWorker.state !== "redundant") return activeWorker
      return null
    }

    const flushUrls = () => {
      if (cancelled || pendingUrls.size === 0) return
      const worker = getTargetWorker()
      if (!worker) return

      const batch: string[] = []
      for (const url of pendingUrls) {
        if (!sentUrls.has(url)) {
          sentUrls.add(url)
          batch.push(url)
        }
      }
      pendingUrls.clear()
      if (batch.length > 0) {
        worker.postMessage({ type: "CACHE_URLS", urls: batch })
      }
    }

    const queueUrl = (rawUrl: string | null | undefined) => {
      const normalized = normalizeStaticUrl(rawUrl, origin)
      if (normalized && !sentUrls.has(normalized)) {
        pendingUrls.add(normalized)
      }
    }

    // Observe newly loaded static chunks (such as use-sound's lazy howler chunk) so visit #1 caches them too.
    if (typeof PerformanceObserver !== "undefined") {
      try {
        observer = new PerformanceObserver((list) => {
          let added = false
          for (const entry of list.getEntries()) {
            const normalized = normalizeStaticUrl(entry.name, origin)
            if (normalized && !sentUrls.has(normalized)) {
              pendingUrls.add(normalized)
              added = true
            }
          }
          if (added) flushUrls()
        })
        observer.observe({ entryTypes: ["resource"] })
      } catch {
        // Ignore unsupported PerformanceObserver configurations
      }
    }

    const register = async () => {
      try {
        registration = await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        })

        // Warm the static cache with the current build's hashed JS/CSS/font assets so offline works even on visit #1.
        const ready = await navigator.serviceWorker.ready
        if (cancelled) return
        activeWorker = ready.active
        for (const url of collectStaticResourceUrls()) {
          queueUrl(url)
        }
        flushUrls()
      } catch {
        // Ignore registration errors in restricted contexts (e.g. private browsing)
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        registration?.update().catch(() => {})
      }
    }

    register()
    document.addEventListener("visibilitychange", handleVisibilityChange)

    return () => {
      cancelled = true
      observer?.disconnect()
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [])

  return null
}
