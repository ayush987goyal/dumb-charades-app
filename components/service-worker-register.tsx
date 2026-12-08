"use client"

import { useEffect } from "react"

function collectStaticResourceUrls(): string[] {
  const urls = new Set<string>()
  const origin = window.location.origin

  const addIfStatic = (rawUrl: string | null | undefined) => {
    if (!rawUrl) return
    try {
      const parsed = new URL(rawUrl, origin)
      if (parsed.origin === origin && parsed.pathname.startsWith("/_next/static/")) {
        urls.add(parsed.href)
      }
    } catch {
      // Ignore malformed URLs
    }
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
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return

    let registration: ServiceWorkerRegistration | undefined

    const register = async () => {
      try {
        registration = await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        })

        // Warm the static cache with the current build's hashed JS/CSS/font assets so offline works even on visit #1.
        const ready = await navigator.serviceWorker.ready
        const urls = collectStaticResourceUrls()
        if (urls.length > 0 && ready.active) {
          ready.active.postMessage({ type: "CACHE_URLS", urls })
        }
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
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [])

  return null
}
