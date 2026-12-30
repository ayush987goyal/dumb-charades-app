export type SoundUrl = "/warning.mp3" | "/finish.mp3"

const WARNING_SOUND_URL: SoundUrl = "/warning.mp3"
const FINISH_SOUND_URL: SoundUrl = "/finish.mp3"

let audioContext: AudioContext | null = null
let webAudioUnsupported = false

const decodedBuffers = new Map<SoundUrl, AudioBuffer>()
const inflightLoads = new Map<SoundUrl, Promise<AudioBuffer | null>>()
const fallbackElements = new Map<SoundUrl, HTMLAudioElement>()

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined" || webAudioUnsupported) return null
  if (audioContext && audioContext.state !== "closed") return audioContext

  const AudioContextCtor =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioContextCtor) {
    webAudioUnsupported = true
    return null
  }

  try {
    audioContext = new AudioContextCtor()
    return audioContext
  } catch {
    webAudioUnsupported = true
    return null
  }
}

function resumeContext(ctx: AudioContext): void {
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {})
  }
}

function loadAudioBuffer(url: SoundUrl, ctx: AudioContext): Promise<AudioBuffer | null> {
  const cached = decodedBuffers.get(url)
  if (cached) return Promise.resolve(cached)

  const inflight = inflightLoads.get(url)
  if (inflight) return inflight

  const loadPromise = (async (): Promise<AudioBuffer | null> => {
    try {
      const response = await fetch(url)
      if (!response.ok) return null
      const arrayBuffer = await response.arrayBuffer()
      if (ctx.state === "closed") return null
      const buffer = await ctx.decodeAudioData(arrayBuffer)
      decodedBuffers.set(url, buffer)
      return buffer
    } catch {
      return null
    } finally {
      // Always clear in-flight entry so a failed offline/transient fetch can be retried later.
      inflightLoads.delete(url)
    }
  })()

  inflightLoads.set(url, loadPromise)
  return loadPromise
}

function playBuffer(ctx: AudioContext, buffer: AudioBuffer): void {
  resumeContext(ctx)
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.connect(ctx.destination)
  source.onended = () => {
    source.onended = null
    try {
      source.disconnect()
    } catch {
      // Ignore disconnect errors if already disconnected
    }
  }
  source.start(0)
}

function playHtmlAudioFallback(url: SoundUrl): void {
  if (typeof Audio === "undefined") return
  try {
    let audio = fallbackElements.get(url)
    if (!audio) {
      audio = new Audio(url)
      audio.preload = "auto"
      fallbackElements.set(url, audio)
    }
    audio.currentTime = 0
    const playPromise = audio.play()
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {})
    }
  } catch {
    // Ignore playback errors in restricted environments
  }
}

/**
 * Idempotently unlocks the singleton AudioContext (best called from a user gesture)
 * and pre-fetches + decodes both game sound effects once per session.
 */
export function primeGameSounds(): void {
  if (typeof window === "undefined") return
  const ctx = getAudioContext()
  if (!ctx) return
  resumeContext(ctx)
  void loadAudioBuffer(WARNING_SOUND_URL, ctx)
  void loadAudioBuffer(FINISH_SOUND_URL, ctx)
}

export function playSound(url: SoundUrl): void {
  if (typeof window === "undefined") return

  const ctx = getAudioContext()
  if (!ctx) {
    playHtmlAudioFallback(url)
    return
  }

  const cached = decodedBuffers.get(url)
  if (cached) {
    try {
      playBuffer(ctx, cached)
      return
    } catch {
      playHtmlAudioFallback(url)
      return
    }
  }

  void loadAudioBuffer(url, ctx).then((buffer) => {
    if (buffer && ctx.state !== "closed") {
      try {
        playBuffer(ctx, buffer)
        return
      } catch {
        // Fall through to HTMLAudioElement fallback
      }
    }
    playHtmlAudioFallback(url)
  })
}

export function playWarningSound(): void {
  playSound(WARNING_SOUND_URL)
}

export function playFinishSound(): void {
  playSound(FINISH_SOUND_URL)
}
