// Checks the movie lists in data/movies for duplicates, blocklist clashes, and formatting problems.
// Usage: pnpm run validate:titles
// Exits 1 on errors. Warnings never fail the run.
import { readdirSync, existsSync } from "node:fs"
import { join } from "node:path"
import {
  DEFAULT_MOVIES_DIR,
  REJECTED_FILE,
  norm,
  countWords,
  lev,
  readJsonArray,
} from "./lib/movie-utils.mjs"

const DIR = process.env.TITLES_DIR ?? DEFAULT_MOVIES_DIR

// Titles allowed in more than one category: the same film on purpose, or two different films
// that share a name. Keys are normalised (see norm in movie-utils.mjs). Keep this list short.
const CROSS_CATEGORY_ALLOW = new Set([
  // e.g. "sarkar", if the Hindi (2005) and Tamil (2018) films were both listed
])

const errors = []
const warnings = []
const seenGlobal = new Map() // key -> [{ file, title }]

// Validate rejected.json blocklist if present
const rejectedSeen = new Map() // key -> title
const rejectedPath = join(DIR, REJECTED_FILE)
if (existsSync(rejectedPath)) {
  try {
    const rejectedList = readJsonArray(rejectedPath)
    rejectedList.forEach((t, i) => {
      const where = `${REJECTED_FILE}[${i}] "${t}"`
      if (typeof t !== "string" || t.trim() === "") return errors.push(`${where}: empty or non-string`)
      if (t !== t.trim()) errors.push(`${where}: leading/trailing whitespace`)
      if (/\s{2,}/.test(t)) errors.push(`${where}: double space`)
      if (/[^\x20-\x7E]/.test(t)) errors.push(`${where}: non-ASCII character (use plain ASCII spelling)`)
      const k = norm(t)
      if (rejectedSeen.has(k)) errors.push(`${where}: duplicate of "${rejectedSeen.get(k)}" in ${REJECTED_FILE}`)
      else rejectedSeen.set(k, t)
    })
  } catch (err) {
    errors.push(`${REJECTED_FILE}: ${err.message}`)
  }
}

const files = readdirSync(DIR)
  .filter((f) => f.endsWith(".json") && f !== REJECTED_FILE)
  .sort()

for (const file of files) {
  let list
  try {
    list = readJsonArray(join(DIR, file))
  } catch (err) {
    errors.push(`${file}: ${err.message}`)
    continue
  }

  const seen = new Map()
  list.forEach((t, i) => {
    const where = `${file}[${i}] "${t}"`
    if (typeof t !== "string" || t.trim() === "") return errors.push(`${where}: empty or non-string`)
    if (t !== t.trim()) errors.push(`${where}: leading/trailing whitespace`)
    if (/\s{2,}/.test(t)) errors.push(`${where}: double space`)
    if (/[^\x20-\x7E]/.test(t)) errors.push(`${where}: non-ASCII character (use plain ASCII spelling)`)
    const words = countWords(t)
    if (words > 8) warnings.push(`${where}: ${words} words, consider the common short title`)
    const k = norm(t)
    if (seen.has(k)) errors.push(`${where}: duplicate of "${seen.get(k)}" in same file`)
    else seen.set(k, t)
    if (rejectedSeen.has(k)) {
      errors.push(`${where}: also present in ${REJECTED_FILE} as "${rejectedSeen.get(k)}"`)
    }
    if (!seenGlobal.has(k)) seenGlobal.set(k, [])
    seenGlobal.get(k).push({ file, title: t })
  })
}

for (const [k, hits] of seenGlobal) {
  const fileSet = new Set(hits.map((h) => h.file))
  if (fileSet.size > 1 && !CROSS_CATEGORY_ALLOW.has(k)) {
    errors.push(`cross-category duplicate "${k}": ${[...fileSet].join(", ")}`)
  }
}

// Near-duplicates (typos, alternate spellings). Warning only. Skips pairs that differ only by digits (sequels).
const keys = [...seenGlobal.keys()].filter((k) => k.length >= 8)
for (let i = 0; i < keys.length; i++) {
  for (let j = i + 1; j < keys.length; j++) {
    const a = keys[i]
    const b = keys[j]
    if (a.replace(/\d/g, "") === b.replace(/\d/g, "")) continue
    if (lev(a, b) <= 2) warnings.push(`near-duplicate: "${a}" ~ "${b}"`)
  }
}

warnings.forEach((w) => console.warn("WARN ", w))
errors.forEach((e) => console.error("ERROR", e))
console.log(
  `\n${files.length} files, ${seenGlobal.size} unique titles, ${rejectedSeen.size} rejected, ${errors.length} errors, ${warnings.length} warnings`,
)
process.exit(errors.length ? 1 : 0)
