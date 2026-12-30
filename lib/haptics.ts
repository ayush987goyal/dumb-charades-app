export type HapticPatternType = "light" | "start" | "success" | "skip" | "warning" | "finish"

export interface HapticLogEntry {
  type: HapticPatternType
  pattern: number | number[]
  timestamp: number
  vibrateSupported: boolean
  iosSwitchToggled: boolean
}

declare global {
  interface Window {
    __charadesHapticsLog?: HapticLogEntry[]
  }
}

export interface TriggerHapticOptions {
  /**
   * Whether the haptic was triggered directly by a user gesture.
   * iOS Safari only activates the Taptic Engine for `<input type="checkbox" switch>`
   * inside user activation; non-gesture timer ticks skip the DOM click to avoid
   * stealing focus and causing unnecessary style/event work.
   * @default true
   */
  userGesture?: boolean
}

const MAX_HAPTICS_LOG_ENTRIES = 200

const HAPTIC_PATTERNS: Record<HapticPatternType, number | number[]> = {
  light: 15,
  start: 40,
  success: [35, 40, 70],
  skip: 25,
  warning: 60,
  finish: [300, 100, 400],
}

let iosSwitchInput: HTMLInputElement | null = null
let iosSwitchLabel: HTMLLabelElement | null = null

let cachedIOSUA: string | undefined
let cachedIOSPlatform: string | undefined
let cachedIOSMaxTouchPoints: number | undefined
let cachedIsIOS = false

function isIOSSafariOrWebKit(): boolean {
  if (typeof navigator === "undefined") return false
  const ua = navigator.userAgent ?? ""
  const platform = navigator.platform ?? ""
  const maxTouchPoints = navigator.maxTouchPoints ?? 0

  if (
    ua === cachedIOSUA &&
    platform === cachedIOSPlatform &&
    maxTouchPoints === cachedIOSMaxTouchPoints
  ) {
    return cachedIsIOS
  }

  cachedIOSUA = ua
  cachedIOSPlatform = platform
  cachedIOSMaxTouchPoints = maxTouchPoints
  cachedIsIOS = /iPad|iPhone|iPod/.test(ua) || (platform === "MacIntel" && maxTouchPoints > 1)
  return cachedIsIOS
}

function ensureIOSHapticSwitch(): { input: HTMLInputElement; label: HTMLLabelElement } | null {
  if (typeof document === "undefined") return null

  if (iosSwitchInput && iosSwitchLabel && document.body.contains(iosSwitchInput)) {
    return { input: iosSwitchInput, label: iosSwitchLabel }
  }

  const existingInput = document.getElementById("charades-ios-haptic-switch") as HTMLInputElement | null
  const existingLabel = document.getElementById("charades-ios-haptic-label") as HTMLLabelElement | null
  if (existingInput && existingLabel) {
    iosSwitchInput = existingInput
    iosSwitchLabel = existingLabel
    return { input: iosSwitchInput, label: iosSwitchLabel }
  }

  const input = document.createElement("input")
  input.type = "checkbox"
  input.id = "charades-ios-haptic-switch"
  input.setAttribute("switch", "")
  input.setAttribute("aria-hidden", "true")
  input.tabIndex = -1
  Object.assign(input.style, {
    position: "fixed",
    top: "-100px",
    left: "-100px",
    width: "1px",
    height: "1px",
    opacity: "0",
    pointerEvents: "none",
  })

  const label = document.createElement("label")
  label.htmlFor = "charades-ios-haptic-switch"
  label.id = "charades-ios-haptic-label"
  label.setAttribute("aria-hidden", "true")
  Object.assign(label.style, {
    position: "fixed",
    top: "-100px",
    left: "-100px",
    width: "1px",
    height: "1px",
    opacity: "0",
    pointerEvents: "none",
  })

  document.body.appendChild(input)
  document.body.appendChild(label)
  iosSwitchInput = input
  iosSwitchLabel = label

  return { input, label }
}

export function triggerHaptic(type: HapticPatternType, options?: TriggerHapticOptions): void {
  if (typeof window === "undefined") return

  const userGesture = options?.userGesture ?? true
  const pattern = HAPTIC_PATTERNS[type]
  let vibrateSupported = false
  let iosSwitchToggled = false

  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      vibrateSupported = navigator.vibrate(pattern)
    }
  } catch {
    // Ignore errors on browsers that block Vibration API outside user gestures
  }

  // Trigger iOS 17.4+ / 18+ Safari Taptic Engine via hidden <input type="checkbox" switch>
  // Only run on iOS/iPadOS WebKit when Vibration API didn't handle it and inside a user gesture.
  if (!vibrateSupported && userGesture && isIOSSafariOrWebKit()) {
    try {
      const switchEls = ensureIOSHapticSwitch()
      if (switchEls) {
        const previouslyFocused = document.activeElement as HTMLElement | null
        switchEls.label.click()
        // The label click focuses the aria-hidden input; hand focus back so it never holds focus.
        if (document.activeElement === switchEls.input) {
          switchEls.input.blur()
          previouslyFocused?.focus?.({ preventScroll: true })
        }
        iosSwitchToggled = true
      }
    } catch {
      // Ignore DOM errors
    }
  }

  const isProduction = process.env.NODE_ENV === "production"
  const hasOptInLog = Array.isArray(window.__charadesHapticsLog)
  if (isProduction && !hasOptInLog) {
    return
  }

  const entry: HapticLogEntry = {
    type,
    pattern,
    timestamp: Date.now(),
    vibrateSupported,
    iosSwitchToggled,
  }

  const log = hasOptInLog ? window.__charadesHapticsLog! : (window.__charadesHapticsLog = [])
  if (log.length >= MAX_HAPTICS_LOG_ENTRIES) {
    log.splice(0, log.length - MAX_HAPTICS_LOG_ENTRIES + 1)
  }
  log.push(entry)

  try {
    const CustomEventCtor = window.CustomEvent || CustomEvent
    window.dispatchEvent(new CustomEventCtor("charades:haptic", { detail: entry }))
  } catch {
    // Ignore CustomEvent realm mismatches in synthetic DOM environments
  }
}

export async function requestScreenWakeLock(): Promise<WakeLockSentinel | null> {
  if (typeof navigator === "undefined" || !("wakeLock" in navigator)) {
    return null
  }
  try {
    return await navigator.wakeLock.request("screen")
  } catch {
    return null
  }
}
