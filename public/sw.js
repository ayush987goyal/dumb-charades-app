// Dumb Charades PWA Service Worker
// Update strategy (safe for frequent Vercel deploys):
// - HTML navigations: Network-First with a 1500ms Lie-Fi timeout fallback when a cached page exists
//   (healthy online visits get the latest deployment; offline/stalled networks fall back quickly to cache).
// - /_next/static/* (content-hashed immutable chunks & self-hosted fonts): Cache-First with bounded pruning.
// - Audio (.mp3), icons & manifest: Precached + Cache-First (versioned by CACHE_VERSION), with Cache-First Range-request support for Safari/iOS.

const CACHE_VERSION = "v3"
const PAGES_CACHE = `charades-pages-${CACHE_VERSION}`
// Unversioned because /_next/static/* files are content-hashed; keeps open tabs' lazy chunks intact across CACHE_VERSION bumps.
const STATIC_CACHE = "charades-static"
const ASSETS_CACHE = `charades-assets-${CACHE_VERSION}`
const ACTIVE_CACHES = new Set([PAGES_CACHE, STATIC_CACHE, ASSETS_CACHE])
const MAX_STATIC_ENTRIES = 80
const NAVIGATION_TIMEOUT_MS = 1500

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
            const res = await fetch(assetUrl)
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
        const homeRes = await fetch("/")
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
      const uniqueUrls = [
        ...new Set(
          data.urls
            .map((rawUrl) => {
              try {
                const parsed = new URL(rawUrl, self.location.origin)
                if (parsed.origin === self.location.origin && parsed.pathname.startsWith("/_next/static/")) {
                  return parsed.href
                }
              } catch {
                // Ignore malformed URLs
              }
              return null
            })
            .filter(Boolean),
        ),
      ]

      let addedCount = 0
      await Promise.all(
        uniqueUrls.map(async (url) => {
          try {
            const existing = await cache.match(url)
            if (existing) {
              return
            }
            const res = await fetch(url)
            if (res.ok && res.status === 200) {
              await cache.put(url, res)
              addedCount++
            }
          } catch {
            // Best-effort warming; ignore individual failures
          }
        }),
      )

      if (addedCount > 0) {
        await trimCache(STATIC_CACHE, MAX_STATIC_ENTRIES)
      }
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
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim())
  if (!match || (!match[1] && !match[2])) {
    return cachedResponse
  }

  const blob = await cachedResponse.blob()
  const totalLength = blob.size

  let start
  let end
  if (!match[1] && match[2]) {
    // Suffix byte range: bytes=-N
    const suffixLen = Number.parseInt(match[2], 10)
    if (Number.isNaN(suffixLen) || suffixLen <= 0 || totalLength === 0) {
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${totalLength}` },
      })
    }
    start = Math.max(0, totalLength - suffixLen)
    end = totalLength - 1
  } else {
    start = Number.parseInt(match[1], 10)
    end = match[2] ? Math.min(Number.parseInt(match[2], 10), totalLength - 1) : totalLength - 1
  }

  if (totalLength === 0 || Number.isNaN(start) || Number.isNaN(end) || start < 0 || start > end || start >= totalLength) {
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${totalLength}` },
    })
  }

  const sliced = blob.slice(start, end + 1, cachedResponse.headers.get("content-type") || blob.type)
  const headers = new Headers(cachedResponse.headers)
  headers.set("Content-Range", `bytes ${start}-${end}/${totalLength}`)
  headers.set("Content-Length", String(sliced.size))
  headers.set("Accept-Ranges", "bytes")

  return new Response(sliced, {
    status: 206,
    statusText: "Partial Content",
    headers,
  })
}

async function handleNavigation(event, request) {
  const cache = await caches.open(PAGES_CACHE)
  const url = new URL(request.url)
  const cacheKey = url.pathname || "/"
  const matchOptions = { ignoreSearch: true, ignoreVary: true }

  const matchCachedPage = async () => {
    const exact = await cache.match(cacheKey, matchOptions)
    if (exact) return exact
    if (cacheKey !== "/") {
      return cache.match("/", matchOptions)
    }
    return undefined
  }

  const cached = await matchCachedPage()
  let controller
  let timeoutId

  const fetchNetwork = () => {
    if (!cached || typeof AbortController === "undefined") {
      return fetch(request)
    }
    controller = new AbortController()
    const networkPromise = fetch(request, { signal: controller.signal, redirect: "manual" })
    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        controller.abort()
        reject(new Error("Navigation network timeout"))
      }, NAVIGATION_TIMEOUT_MS)
    })
    return Promise.race([networkPromise, timeoutPromise])
  }

  try {
    const networkResponse = await fetchNetwork()
    if (timeoutId !== undefined) clearTimeout(timeoutId)

    if (networkResponse.ok && networkResponse.status === 200) {
      event.waitUntil(cache.put(cacheKey, networkResponse.clone()).catch(() => {}))
      return networkResponse
    }
    if (networkResponse.type === "opaqueredirect" || networkResponse.status < 500) {
      return networkResponse
    }
    // Fall back to cached page only on 5xx / proxy gateway errors.
    if (cached) return cached
    return networkResponse
  } catch {
    if (timeoutId !== undefined) clearTimeout(timeoutId)
    return cached || Response.error()
  }
}

async function handleImmutableStatic(event, request) {
  const cache = await caches.open(STATIC_CACHE)
  const cached = await cache.match(request)
  if (cached) return cached

  try {
    const networkResponse = await fetch(request)
    if (networkResponse.ok && networkResponse.status === 200) {
      event.waitUntil(
        cache
          .put(request, networkResponse.clone())
          .then(() => trimCache(STATIC_CACHE, MAX_STATIC_ENTRIES))
          .catch(() => {}),
      )
    }
    return networkResponse
  } catch {
    return Response.error()
  }
}

async function handleRangeRequest(request) {
  const cache = await caches.open(ASSETS_CACHE)
  const cached = await cache.match(request.url, { ignoreSearch: true })
  if (cached) {
    return buildRangeResponse(cached, request.headers.get("range") || "")
  }

  try {
    const networkResponse = await fetch(request)
    if (networkResponse.ok) return networkResponse
  } catch {
    // Asset is not cached and network failed
  }
  return Response.error()
}

async function handleAsset(event, request) {
  const cache = await caches.open(ASSETS_CACHE)
  const cached = await cache.match(request)
  if (cached) {
    return cached
  }

  try {
    const networkResponse = await fetch(request)
    if (networkResponse.ok && networkResponse.status === 200) {
      event.waitUntil(cache.put(request, networkResponse.clone()).catch(() => {}))
    }
    return networkResponse
  } catch {
    return Response.error()
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event
  if (request.method !== "GET") return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname === "/sw.js" || url.pathname.startsWith("/_vercel/")) return

  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(event, request))
    return
  }

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(handleImmutableStatic(event, request).catch(() => Response.error()))
    return
  }

  if (request.headers.has("range")) {
    event.respondWith(handleRangeRequest(request))
    return
  }

  if (/\.(?:mp3|png|svg|ico|webp|jpg|jpeg|json)$/i.test(url.pathname)) {
    event.respondWith(handleAsset(event, request))
  }
})
