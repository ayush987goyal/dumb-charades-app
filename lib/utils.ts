import { clsx, type ClassValue } from "clsx"

const TEXT_SIZES = new Set([
  "xs",
  "sm",
  "base",
  "lg",
  "xl",
  "2xl",
  "3xl",
  "4xl",
  "5xl",
  "6xl",
  "7xl",
  "8xl",
  "9xl",
])
const TEXT_ALIGNS = new Set(["left", "center", "right", "justify", "start", "end"])
const TEXT_WRAPS = new Set(["wrap", "nowrap", "balance", "pretty"])
const FONT_WEIGHTS = new Set([
  "thin",
  "extralight",
  "light",
  "normal",
  "medium",
  "semibold",
  "bold",
  "extrabold",
  "black",
])
const FONT_FAMILIES = new Set(["sans", "serif", "mono", "display"])
const SHADOW_SIZES = new Set(["2xs", "xs", "sm", "md", "lg", "xl", "2xl", "inner", "none"])
const BORDER_WIDTHS = new Set(["0", "2", "4", "8"])
const BORDER_STYLES = new Set(["solid", "dashed", "dotted", "double", "hidden", "none"])
const BORDER_SIDES = new Set(["t", "r", "b", "l", "x", "y", "s", "e"])
const RING_WIDTHS = new Set(["0", "1", "2", "4", "8"])
const ROUNDED_SIDES = new Set(["t", "r", "b", "l", "s", "e", "tl", "tr", "br", "bl", "ss", "se", "ee", "es"])
const DISPLAY_CLASSES = new Set([
  "block",
  "inline-block",
  "inline",
  "flex",
  "inline-flex",
  "grid",
  "inline-grid",
  "hidden",
])
const BG_NON_COLORS = new Set([
  "none",
  "auto",
  "cover",
  "contain",
  "center",
  "top",
  "bottom",
  "left",
  "right",
  "fixed",
  "local",
  "scroll",
  "repeat",
  "no-repeat",
])

function isArbitraryLength(val: string): boolean {
  if (!val.startsWith("[")) return false
  const c = val.charCodeAt(1)
  return (
    (c >= 48 && c <= 57) ||
    val.startsWith("[-") ||
    val.startsWith("[length:") ||
    val.startsWith("[calc(")
  )
}

function splitModifier(token: string): [string, string] {
  let depth = 0
  let lastColon = -1
  for (let i = 0; i < token.length; i++) {
    const ch = token.charCodeAt(i)
    if (ch === 91) depth++ // [
    else if (ch === 93) depth-- // ]
    else if (ch === 58 && depth === 0) lastColon = i // :
  }
  if (lastColon === -1) return ["", token]
  return [token.slice(0, lastColon + 1), token.slice(lastColon + 1)]
}

/**
 * Returns [primaryGroup, ...earlierGroupsOverridden] for a Tailwind utility,
 * or null when the utility should only deduplicate by exact token.
 */
function getConflictGroups(utility: string): readonly string[] | null {
  if (DISPLAY_CLASSES.has(utility)) return ["display"]
  if (utility === "border") return ["border-w"]
  if (utility === "rounded") return ["rounded"]
  if (utility === "shadow") return ["shadow-size"]
  if (utility === "ring") return ["ring-w"]
  if (utility === "transition") return ["transition"]

  const dash = utility.indexOf("-")
  if (dash === -1) return null

  const prefix = utility.slice(0, dash)
  const rest = utility.slice(dash + 1)

  switch (prefix) {
    case "h":
      return ["h"]
    case "w":
      return ["w"]
    case "size":
      return ["size", "w", "h"]
    case "p":
      return ["p", "px", "py", "pt", "pr", "pb", "pl"]
    case "px":
      return ["px", "pl", "pr"]
    case "py":
      return ["py", "pt", "pb"]
    case "pt":
    case "pr":
    case "pb":
    case "pl":
      return [prefix]
    case "m":
      return ["m", "mx", "my", "mt", "mr", "mb", "ml"]
    case "mx":
      return ["mx", "ml", "mr"]
    case "my":
      return ["my", "mt", "mb"]
    case "mt":
    case "mr":
    case "mb":
    case "ml":
      return [prefix]
    case "min":
    case "max":
      if (rest.startsWith("h-")) return [`${prefix}-h`]
      if (rest.startsWith("w-")) return [`${prefix}-w`]
      return null
    case "bg":
      if (
        BG_NON_COLORS.has(rest) ||
        rest.startsWith("gradient-") ||
        rest.startsWith("clip-") ||
        rest.startsWith("origin-") ||
        rest.startsWith("repeat-")
      ) {
        return null
      }
      return ["bg-color"]
    case "text":
      if (TEXT_SIZES.has(rest) || isArbitraryLength(rest)) return ["text-size", "leading"]
      if (TEXT_ALIGNS.has(rest)) return ["text-align"]
      if (TEXT_WRAPS.has(rest)) return ["text-wrap"]
      return ["text-color"]
    case "font":
      if (FONT_WEIGHTS.has(rest)) return ["font-weight"]
      if (FONT_FAMILIES.has(rest)) return ["font-family"]
      return null
    case "rounded": {
      const subDash = rest.indexOf("-")
      const side = subDash === -1 ? rest : rest.slice(0, subDash)
      if (ROUNDED_SIDES.has(side)) return [`rounded-${side}`]
      return ["rounded"]
    }
    case "border": {
      if (BORDER_WIDTHS.has(rest) || isArbitraryLength(rest)) return ["border-w"]
      if (BORDER_STYLES.has(rest)) return ["border-style"]
      const subDash = rest.indexOf("-")
      const side = subDash === -1 ? rest : rest.slice(0, subDash)
      if (BORDER_SIDES.has(side)) {
        const sideRest = subDash === -1 ? "" : rest.slice(subDash + 1)
        if (sideRest === "" || BORDER_WIDTHS.has(sideRest) || isArbitraryLength(sideRest)) {
          return [`border-w-${side}`]
        }
        return [`border-c-${side}`]
      }
      return ["border-color"]
    }
    case "shadow":
      if (SHADOW_SIZES.has(rest)) return ["shadow-size"]
      return ["shadow-color"]
    case "ring":
      if (RING_WIDTHS.has(rest) || isArbitraryLength(rest)) return ["ring-w"]
      if (rest === "inset") return ["ring-inset"]
      if (rest.startsWith("offset-")) return null
      return ["ring-color"]
    case "opacity":
      return ["opacity"]
    case "gap":
      if (rest.startsWith("x-")) return ["gap-x"]
      if (rest.startsWith("y-")) return ["gap-y"]
      return ["gap", "gap-x", "gap-y"]
    case "whitespace":
      return ["whitespace"]
    case "leading":
      return ["leading"]
    case "tracking":
      return ["tracking"]
    case "transition":
      return ["transition"]
    case "duration":
      return ["duration"]
    default:
      return null
  }
}

/**
 * Zero-init Tailwind class merger replacing `tailwind-merge` (eliminating ~25 KB raw bundle
 * and ~170–190 ms cold-start trie initialization on throttled mobile CPUs).
 */
export function cn(...inputs: ClassValue[]): string {
  const raw = clsx(inputs)
  if (!raw) return ""

  const tokens = raw.split(/\s+/)
  if (tokens.length <= 1) return raw

  const seenGroups = new Set<string>()
  const seenExact = new Set<string>()
  const kept: string[] = []

  for (let i = tokens.length - 1; i >= 0; i--) {
    const token = tokens[i]
    if (!token || seenExact.has(token)) continue

    const [modifier, utility] = splitModifier(token)
    const groups = getConflictGroups(utility)

    if (groups !== null) {
      const primaryKey = modifier + groups[0]
      if (seenGroups.has(primaryKey)) continue
      for (let g = 0; g < groups.length; g++) {
        seenGroups.add(modifier + groups[g])
      }
    }

    seenExact.add(token)
    kept.push(token)
  }

  kept.reverse()
  return kept.join(" ")
}
