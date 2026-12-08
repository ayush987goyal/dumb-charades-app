import { readFileSync, writeFileSync, existsSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

export const ROOT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
export const DEFAULT_MOVIES_DIR = join(ROOT_DIR, "data", "movies")

export const CATEGORY_FILES = {
  bollywood: "bollywood.json",
  hollywood: "hollywood.json",
  southindian: "south-indian.json",
  world: "world-cinema.json",
}

export const CATEGORY_LABELS = {
  bollywood: "Bollywood",
  hollywood: "Hollywood",
  southindian: "South Indian",
  world: "World Cinema",
}

export const REJECTED_FILE = "rejected.json"

// Canonical normalisation key used for duplicate and blocklist checks.
export function norm(s) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // strip accents: Amélie -> Amelie
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
}

// Convert smart punctuation and diacritics to plain ASCII, and clean decorative punctuation.
export function cleanTitle(raw) {
  return String(raw ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, " ")
    .replace(/\.{2,}/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

// Same word-counting rule as lib/word-count.ts: bracketed original titles are not counted.
export function countWords(title) {
  return title
    .replace(/\([^)]*\)/g, " ")
    .trim()
    .split(/[\s-]+/)
    .filter(Boolean).length
}

// Edit distance, capped: returns 3 for anything further than 2 edits apart.
export function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[b.length]
}

export function readJsonArray(filePath) {
  const raw = readFileSync(filePath, "utf8")
  const parsed = JSON.parse(raw)
  if (!Array.isArray(parsed)) {
    throw new Error(`${filePath}: expected a JSON array`)
  }
  return parsed
}

export function writeJsonArray(filePath, items) {
  writeFileSync(filePath, JSON.stringify(items, null, 2) + "\n", "utf8")
}

export function loadCatalog(dir = DEFAULT_MOVIES_DIR) {
  const categories = {}
  const allNormalized = new Map() // normKey -> [{ category, title }]

  for (const [category, filename] of Object.entries(CATEGORY_FILES)) {
    const filePath = join(dir, filename)
    const titles = readJsonArray(filePath)
    categories[category] = titles
    for (const title of titles) {
      const k = norm(title)
      if (!allNormalized.has(k)) allNormalized.set(k, [])
      allNormalized.get(k).push({ category, title })
    }
  }

  const rejectedPath = join(dir, REJECTED_FILE)
  const rejected = existsSync(rejectedPath) ? readJsonArray(rejectedPath) : []
  const rejectedNormalized = new Set(rejected.map(norm))

  return { categories, rejected, allNormalized, rejectedNormalized }
}
