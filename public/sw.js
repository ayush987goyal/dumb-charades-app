// Dumb Charades PWA Service Worker
// Update strategy (safe for frequent Vercel deploys):
// - HTML navigations: Network-First (online users always get the latest deployment; falls back to cache offline).
// - /_next/static/* (content-hashed immutable chunks & self-hosted fonts): Cache-First with bounded pruning.
// - Audio (.mp3), icons & manifest: Precached + Stale-While-Revalidate, with offline Range-request support for Safari/iOS.

const CACHE_VERSION = "v1"
const PAGES_CACHE = `charades-pages-${CACHE_VERSION}`
const STATIC_CACHE = `charades-static-${CACHE_VERSION}`
const ASSETS_CACHE = `charades-assets-${CACHE_VERSION}`
const ACTIVE_CACHES = new Set([PAGES_CACHE, STATIC_CACHE, ASSETS_CACHE])
const MAX_STATIC_ENTRIES = 80

const PRECACHE_ASSETS = [
  "/manifest.json",
  "/warning.mp3",
  "/finish.mp3",
  "/icon0.svg",
  "/icon1.png",
  "/apple-icon.png",
  "/web-app-manifest-192x192.png",
  "/web-app-manifest-512x512.png",
]

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const assetsCache = await caches.open(ASSETS_CACHE)
      await Promise.all(
        PRECACHE_ASSETS.map(async (assetUrl) => {
          try {
            const res = await fetch(assetUrl, { cache: "no-store" })
            if (res.ok && res.status === 200) {
              await assetsCache.put(assetUrl, res)
            }
          } catch {
            // Keep install resilient if an individual asset fetch fails
          }
        }),
      )

      // Cache the home shell so offline navigation works right after install.
      try {
        const homeRes = await fetch("/", { cache: "no-store" })
        if (homeRes.ok && homeRes.status === 200) {
          const pagesCache = await caches.open(PAGES_CACHE)
          await pagesCache.put("/", homeRes)
        }
      } catch {
        // Ignore if installed while offline
      }

      await self.skipWaiting()
    })(),
  )
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        keys
          .filter((key) => key.startsWith("charades-") && !ACTIVE_CACHES.has(key))
          .map((key) => caches.delete(key)),
      )
      await self.clients.claim()
    })(),
  )
})

// Allow the active page to warm STATIC_CACHE with the current build's /_next/static/* chunks on first visit.
self.addEventListener("message", (event) => {
  const data = event.data
  if (!data || data.type !== "CACHE_URLS" || !Array.isArray(data.urls)) return

  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE)
      const uniqueUrls = [...new Set(data.urls)].filter((rawUrl) => {
        try {
          const parsed = new URL(rawUrl, self.location.origin)
          return parsed.origin === self.location.origin && parsed.pathname.startsWith("/_next/static/")
        } catch {
          return false
        }
      })

      await Promise.all(
        uniqueUrls.map(async (url) => {
          try {
            const existing = await cache.match(url)
            if (existing) return
            const res = await fetch(url)
            if (res.ok && res.status === 200) {
              await cache.put(url, res)
            }
          } catch {
            // Best-effort warming; ignore individual failures
          }
        }),
      )

      await trimCache(STATIC_CACHE, MAX_STATIC_ENTRIES)
    })(),
  )
})

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName)
  const keys = await cache.keys()
  if (keys.length <= maxEntries) return
  const excess = keys.length - maxEntries
  await Promise.all(keys.slice(0, excess).map((req) => cache.delete(req)))
}

// Serve a proper 206 Partial Content slice from a cached 200 response for Safari/iOS offline audio playback.
async function buildRangeResponse(cachedResponse, rangeHeader) {
  const buffer = await cachedResponse.arrayBuffer()
  const totalLength = buffer.byteLength
  const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader)
  if (!match) return cachedResponse

  const start = match[1] ? Number.parseInt(match[1], 10) : 0
  const end = match[2] ? Math.min(Number.parseInt(match[2], 10), totalLength - 1) : totalLength - 1
  if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= totalLength) {
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${totalLength}` },
    })
  }

  const sliced = buffer.slice(start, end + 1)
  const headers = new Headers(cachedResponse.headers)
  headers.set("Content-Range", `bytes ${start}-${end}/${totalLength}`)
  headers.set("Content-Length", String(sliced.byteLength))
  headers.set("Accept-Ranges", "bytes")

  return new Response(sliced, {
    status: 206,
    statusText: "Partial Content",
    headers,
  })
}

async function handleNavigation(request) {
  const cache = await caches.open(PAGES_CACHE)
  try {
    const networkResponse = await fetch(request)
    if (networkResponse.ok && networkResponse.status === 200) {
      cache.put(request, networkResponse.clone()).catch(() => {})
      if (new URL(request.url).pathname === "/") {
        cache.put("/", networkResponse.clone()).catch(() => {})
      }
      return networkResponse
    }
    // Fall back to cached page on 5xx / proxy gateway errors too.
    const fallback = (await cache.match(request)) || (await cache.match("/"))
    if (fallback) return fallback
    return networkResponse
  } catch {
    return (await cache.match(request)) || (await cache.match("/")) || Response.error()
  }
}

async function handleImmutableStatic(request) {
  const cache = await caches.open(STATIC_CACHE)
  const cached = await cache.match(request)
  if (cached) return cached

  const networkResponse = await fetch(request)
  if (networkResponse.ok && networkResponse.status === 200) {
    cache.put(request, networkResponse.clone()).then(() => trimCache(STATIC_CACHE, MAX_STATIC_ENTRIES)).catch(() => {})
  }
  return networkResponse
}

async function handleRangeRequest(request) {
  try {
    const networkResponse = await fetch(request)
    if (networkResponse.ok) return networkResponse
  } catch {
    // Fall through to cached audio range slice below
  }
  const cache = await caches.open(ASSETS_CACHE)
  const cached = await cache.match(request.url, { ignoreSearch: true })
  if (!cached) return Response.error()
  return buildRangeResponse(cached, request.headers.get("range") || "")
}

async function handleAsset(request) {
  const cache = await caches.open(ASSETS_CACHE)
  const cached = await cache.match(request)

  const networkPromise = fetch(request)
    .then((networkResponse) => {
      if (networkResponse.ok && networkResponse.status === 200) {
        cache.put(request, networkResponse.clone()).catch(() => {})
      }
      return networkResponse
    })
    .catch(() => null)

  if (cached) {
    return cached
  }
  return (await networkPromise) || Response.error()
}

self.addEventListener("fetch", (event) => {
  const { request } = event
  if (request.method !== "GET") return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname === "/sw.js" || url.pathname.startsWith("/_vercel/")) return

  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request))
    return
  }

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(handleImmutableStatic(request))
    return
  }

  if (request.headers.has("range")) {
    event.respondWith(handleRangeRequest(request))
    return
  }

  if (/\.(?:mp3|png|svg|ico|webp|jpg|jpeg|json)$/i.test(url.pathname)) {
    event.respondWith(handleAsset(request))
  }
})
