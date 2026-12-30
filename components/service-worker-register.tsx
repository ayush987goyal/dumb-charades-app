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

  document
    .querySelectorAll('script[src]:not([nomodule]), link[rel="stylesheet"][href], link[rel="preload"][href]')
    .forEach((el) => {
      addIfStatic(el.getAttribute("src") || el.getAttribute("href"))
    })

  return [...urls]
}

const UPDATE_THROTTLE_MS = 15 * 60 * 1000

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
    let idleId: number | undefined
    let timeoutId: ReturnType<typeof setTimeout> | undefined
    let onLoad: (() => void) | undefined
    let lastUpdateCheck = 0
    const isAlreadyControlled = Boolean(navigator.serviceWorker.controller)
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

    // Observe newly loaded static chunks (such as use-sound's lazy howler chunk) on visit #1 only.
    // Once a SW controller is active (visit #2+), handleImmutableStatic already intercepts /_next/static/*.
    if (!isAlreadyControlled && typeof PerformanceObserver !== "undefined") {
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
        lastUpdateCheck = Date.now()

        if (isAlreadyControlled) return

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

    const scheduleRegister = () => {
      if (cancelled) return
      if (typeof window.requestIdleCallback === "function") {
        idleId = window.requestIdleCallback(
          () => {
            if (!cancelled) void register()
          },
          { timeout: 1500 },
        )
      } else {
        timeoutId = setTimeout(() => {
          if (!cancelled) void register()
        }, 0)
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && navigator.onLine && registration) {
        const now = Date.now()
        if (now - lastUpdateCheck < UPDATE_THROTTLE_MS) return
        lastUpdateCheck = now
        registration.update().catch(() => {})
      }
    }

    if (document.readyState === "complete") {
      scheduleRegister()
    } else {
      onLoad = () => {
        scheduleRegister()
      }
      window.addEventListener("load", onLoad, { once: true })
    }
    document.addEventListener("visibilitychange", handleVisibilityChange)

    return () => {
      cancelled = true
      if (onLoad) window.removeEventListener("load", onLoad)
      if (idleId !== undefined && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleId)
      }
      if (timeoutId !== undefined) clearTimeout(timeoutId)
      observer?.disconnect()
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [])

  return null
}
