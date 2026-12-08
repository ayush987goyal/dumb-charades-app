#!/usr/bin/env node
/**
 * Discovers recent popular movies from Wikipedia box-office tables and (optionally) TMDb,
 * filters them for Dumb Charades actability & recognition (optionally via Gemini API),
 * deduplicates against data/movies/*.json and data/movies/rejected.json, and writes a PR summary.
 *
 * Usage:
 *   node scripts/update-movies.mjs [options]
 *
 * Options:
 *   --dry-run                   Print candidates without modifying data/movies/*.json
 *   --no-ai                     Skip AI actability curation (heuristic mode only)
 *   --year <YYYY>               Target year (defaults to current year; also checks previous year)
 *   --lookback-months <N>       TMDb release lookback window in months (default: 18)
 *   --max-per-category <N>      Maximum new titles to add per category (default: 10)
 *   --summary-file <path>       Write Markdown PR summary to this path
 *   --fixture <path>            Read candidate JSON array from a local file instead of network (for testing)
 *
 * Environment variables (all optional):
 *   TMDB_READ_ACCESS_TOKEN      TMDb v4 Bearer token (enables TMDb discovery across all 4 categories)
 *   TMDB_API_KEY                TMDb v3 API key (alternative to TMDB_READ_ACCESS_TOKEN)
 *   GEMINI_API_KEY              Google Gemini API key for AI actability filtering
 *   AI_MODEL                    Override primary Gemini model ID (default fallback: gemini-4-hydrogen -> gemini-3.8-flash -> gemini-3.5-flash-lite -> gemini-2.5-flash)
 */

import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import {
  DEFAULT_MOVIES_DIR,
  CATEGORY_FILES,
  CATEGORY_LABELS,
  norm,
  cleanTitle,
  countWords,
  loadCatalog,
  writeJsonArray,
} from "./lib/movie-utils.mjs"

const USER_AGENT = "dumb-charades-app-catalog-updater/1.0 (https://github.com/ayush987goyal/dumb-charades-app)"
const VALID_CATEGORIES = new Set(Object.keys(CATEGORY_FILES))

function parseArgs(argv) {
  const args = {
    dryRun: false,
    useAi: process.env.USE_AI !== "false",
    year: new Date().getUTCFullYear(),
    lookbackMonths: 18,
    maxPerCategory: 10,
    summaryFile: null,
    fixture: null,
    moviesDir: process.env.TITLES_DIR ?? DEFAULT_MOVIES_DIR,
  }

  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i]
    if (flag === "--dry-run") args.dryRun = true
    else if (flag === "--no-ai") args.useAi = false
    else if (flag === "--year" && argv[i + 1]) args.year = Number(argv[++i])
    else if (flag === "--lookback-months" && argv[i + 1]) args.lookbackMonths = Number(argv[++i])
    else if (flag === "--max-per-category" && argv[i + 1]) args.maxPerCategory = Number(argv[++i])
    else if (flag === "--summary-file" && argv[i + 1]) args.summaryFile = argv[++i]
    else if (flag === "--fixture" && argv[i + 1]) args.fixture = argv[++i]
    else if (flag === "--movies-dir" && argv[i + 1]) args.moviesDir = argv[++i]
  }
  return args
}

async function fetchJson(url, headers = {}) {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json", ...headers },
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`)
  }
  return res.json()
}

// --- Wikipedia MediaWiki API source (no API key required) ---

function extractWikiTitle(cellText) {
  let text = cellText
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, "")
    .replace(/<ref[^>]*\/>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\{\{[^}]*\}\}/g, "")

  // Prefer the first wikilink [[Target|Display]] or [[Title]]
  const linkMatch = text.match(/\[\[(?:[^\]|]+\|)?([^\]]+)\]\]/)
  if (linkMatch) {
    text = linkMatch[1]
  }

  text = text
    .replace(/''+/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\s*\(\d{4}\s*(?:film)?\)\s*$/i, "")
    .trim()

  return cleanTitle(text)
}

function parseBoxOfficeWikiTable(wikitext, maxRows = 15, { detectIndianLanguage = false } = {}) {
  // Look inside a "Box office" / "Highest-grossing" section when present.
  const sectionMatch = wikitext.match(/==\s*(?:Box office[^=]*|Highest-grossing[^=]*)\s*==([\s\S]*?)(?:\n==[^=]|$)/i)
  const scope = sectionMatch ? sectionMatch[1] : wikitext

  // Prefer a `sortable` wikitable (skips small legend tables like the `#` note box on 2025).
  const tableMatch = scope.match(/\{\|[^\n]*sortable[\s\S]*?\n\|\}/i) ?? scope.match(/\{\|[\s\S]*?\n\|\}/)
  if (!tableMatch) return []

  const rows = tableMatch[0].split(/\n\|-/)
  const results = []
  let activeLang = "hindi"
  let activeLangSpan = 0

  for (const row of rows.slice(1)) {
    const rawLines = row
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("|}") && !l.startsWith("|+"))

    // Skip header-only rows (every cell starts with `!`)
    const dataLines = rawLines.filter((l) => l.startsWith("|"))
    if (dataLines.length === 0) continue

    const dataCells = []
    for (const line of dataLines) {
      const stripped = line.replace(/^\|\s*/, "")
      for (const part of stripped.split("||")) {
        const value = part.replace(/^[^|[\]{}]+\|\s*/, "").trim()
        if (value) dataCells.push({ raw: part, value })
      }
    }
    if (dataCells.length === 0) continue

    // Track Language column with rowspan on List_of_highest-grossing_Indian_films
    if (detectIndianLanguage) {
      if (activeLangSpan > 0) {
        activeLangSpan--
      }
      const langCell = dataCells.find((c) => /\b(Hindi|Telugu|Tamil|Kannada|Malayalam)\b/i.test(c.value))
      if (langCell) {
        const matchLang = langCell.value.match(/\b(Hindi|Telugu|Tamil|Kannada|Malayalam)\b/i)
        if (matchLang) activeLang = matchLang[1].toLowerCase()
        const spanMatch = langCell.raw.match(/rowspan\s*=\s*"?(\d+)"?/i)
        activeLangSpan = spanMatch ? Math.max(0, Number(spanMatch[1]) - 1) : 0
      }
    }

    // The first non-numeric data cell is the film title (typically italicized wikilink `''[[Title]]''`).
    for (const cell of dataCells.slice(0, 2)) {
      if (/^\d+\.?$/.test(cell.value)) continue
      const candidate = extractWikiTitle(cell.value)
      if (candidate && candidate.length >= 2) {
        const category =
          detectIndianLanguage && ["telugu", "tamil", "kannada", "malayalam"].includes(activeLang)
            ? "southindian"
            : null
        results.push({ title: candidate, detectedCategory: category })
        break
      }
    }

    if (results.length >= maxRows) break
  }

  return results
}

async function fetchWikipediaPage(pageTitle) {
  const url =
    `https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(pageTitle)}` +
    `&prop=wikitext&format=json&formatversion=2&redirects=1`
  const data = await fetchJson(url)
  return data?.parse?.wikitext ?? ""
}

async function fetchWikipediaCandidates(year) {
  const candidates = []
  const pages = [
    { page: `List_of_Hindi_films_of_${year}`, category: "bollywood", maxRows: 15, label: `Wikipedia Hindi ${year}` },
    { page: `List_of_Hindi_films_of_${year - 1}`, category: "bollywood", maxRows: 15, label: `Wikipedia Hindi ${year - 1}` },
    {
      page: "List_of_highest-grossing_Indian_films",
      category: "bollywood",
      maxRows: 30,
      label: "Wikipedia Top Indian Grossers",
      detectIndianLanguage: true,
    },
  ]

  for (const spec of pages) {
    try {
      const wikitext = await fetchWikipediaPage(spec.page)
      if (!wikitext) continue
      const extracted = parseBoxOfficeWikiTable(wikitext, spec.maxRows, {
        detectIndianLanguage: Boolean(spec.detectIndianLanguage),
      })
      for (const item of extracted) {
        candidates.push({
          title: item.title,
          category: item.detectedCategory ?? spec.category,
          year: spec.page.includes(String(year - 1)) ? year - 1 : year,
          source: spec.label,
          overview: "",
        })
      }
      console.log(`[wikipedia] ${spec.page}: extracted ${extracted.length} titles`)
    } catch (err) {
      console.warn(`[wikipedia] Skipping ${spec.page}: ${err.message}`)
    }
  }

  return candidates
}

// --- TMDb API source (optional, enabled when TMDB_READ_ACCESS_TOKEN or TMDB_API_KEY is set) ---

function formatDate(date) {
  return date.toISOString().slice(0, 10)
}

async function fetchTmdbCandidates(lookbackMonths) {
  const bearer = process.env.TMDB_READ_ACCESS_TOKEN?.trim()
  const apiKey = process.env.TMDB_API_KEY?.trim()
  if (!bearer && !apiKey) {
    console.log("[tmdb] Skipped (neither TMDB_READ_ACCESS_TOKEN nor TMDB_API_KEY is set)")
    return []
  }

  const now = new Date()
  const start = new Date(now)
  start.setUTCMonth(start.getUTCMonth() - lookbackMonths)
  const gte = formatDate(start)
  const lte = formatDate(now)

  const queries = [
    {
      category: "bollywood",
      label: "TMDb Hindi",
      params: {
        with_original_language: "hi",
        region: "IN",
        "primary_release_date.gte": gte,
        "primary_release_date.lte": lte,
        "vote_count.gte": "30",
        sort_by: "popularity.desc",
      },
    },
    {
      category: "hollywood",
      label: "TMDb Hollywood (IN)",
      params: {
        with_original_language: "en",
        region: "IN",
        "primary_release_date.gte": gte,
        "primary_release_date.lte": lte,
        "vote_count.gte": "500",
        sort_by: "popularity.desc",
      },
    },
    {
      category: "southindian",
      label: "TMDb South Indian",
      params: {
        with_original_language: "te|ta|ml|kn",
        region: "IN",
        "primary_release_date.gte": gte,
        "primary_release_date.lte": lte,
        "vote_count.gte": "50",
        sort_by: "popularity.desc",
      },
    },
    {
      category: "world",
      label: "TMDb World Cinema",
      params: {
        with_original_language: "ko|ja|fr|es|zh",
        "primary_release_date.gte": gte,
        "primary_release_date.lte": lte,
        "vote_count.gte": "350",
        sort_by: "popularity.desc",
      },
    },
  ]

  const headers = bearer ? { Authorization: `Bearer ${bearer}` } : {}
  const candidates = []

  for (const q of queries) {
    const search = new URLSearchParams({
      include_adult: "false",
      include_video: "false",
      language: "en-US",
      page: "1",
      ...q.params,
    })
    if (!bearer && apiKey) search.set("api_key", apiKey)

    try {
      const data = await fetchJson(`https://api.themoviedb.org/3/discover/movie?${search}`, headers)
      const results = Array.isArray(data?.results) ? data.results : []
      for (const m of results) {
        const display = cleanTitle(m.title)
        if (!display) continue
        const releaseYear = m.release_date ? Number(m.release_date.slice(0, 4)) : undefined
        candidates.push({
          title: display,
          originalTitle: cleanTitle(m.original_title),
          category: q.category,
          year: Number.isFinite(releaseYear) ? releaseYear : undefined,
          source: `${q.label} (votes: ${m.vote_count ?? 0})`,
          overview: typeof m.overview === "string" ? m.overview.slice(0, 220) : "",
          language: m.original_language ?? "",
        })
      }
      console.log(`[tmdb] ${q.category}: fetched ${results.length} candidates`)
    } catch (err) {
      console.warn(`[tmdb] Skipping ${q.category}: ${err.message}`)
    }
  }

  return candidates
}

// --- Deduplication & Pre-filtering ---

function isAlreadyKnown(title, catalog) {
  const known = (k) => Boolean(k) && (catalog.allNormalized.has(k) || catalog.rejectedNormalized.has(k))

  if (known(norm(title))) return true

  // Also check base title without bracketed original name (e.g. "Makkhi (Eega)" -> "makkhi")
  const withoutBrackets = title.replace(/\([^)]*\)/g, " ").trim()
  if (known(norm(withoutBrackets))) return true

  // Block plain numbered sequels of existing titles (e.g. "Toy Story 5", "Zootopia 2", "Cocktail 2", "Jailer 2").
  const numberedMatch = withoutBrackets.match(/^(.+?)\s+(?:[2-9]|1\d|ii|iii|iv|v|vi)$/i)
  if (numberedMatch && known(norm(numberedMatch[1]))) return true

  // Catch colon-subtitled variants of existing titles, e.g.
  // "Pushpa 2: The Rule" (already have "Pushpa 2" or "Pushpa"), "Baahubali: The Beginning" / "Drishyam: The Conclusion",
  // or "Salaar: Part 1 - Ceasefire" (already have "Salaar").
  const colonIdx = withoutBrackets.indexOf(":")
  if (colonIdx > 0) {
    const prefix = withoutBrackets.slice(0, colonIdx).trim()
    const subtitle = withoutBrackets.slice(colonIdx + 1).trim()
    const prefixNorm = norm(prefix)
    const isNumberedPrefix = /\b\d+$/.test(prefixNorm)
    const unnumberedPrefix = prefix.replace(/\s+(?:[2-9]|1\d|ii|iii|iv|v|vi)$/i, "").trim()
    const isGenericFranchiseSubtitle =
      /^(?:part\s*(?:1|one|i)\b|chapter\s*(?:1|one|i)\b|the\s+(?:beginning|rise|conclusion|epic|final\s+chapter)\b)/i.test(
        subtitle,
      )
    if (isNumberedPrefix && (known(prefixNorm) || known(norm(unnumberedPrefix)))) {
      return true
    }
    if (isGenericFranchiseSubtitle && known(prefixNorm)) {
      return true
    }
  }

  return false
}

function prefilterCandidates(rawCandidates, catalog) {
  const seen = new Set()
  const filtered = []

  for (const item of rawCandidates) {
    const title = cleanTitle(item.title)
    if (!title || title.length < 2) continue
    if (/[^\x20-\x7E]/.test(title)) continue
    if (countWords(title) === 0 || countWords(title) > 8) continue
    if (!VALID_CATEGORIES.has(item.category)) continue
    if (isAlreadyKnown(title, catalog)) continue

    const key = norm(title)
    if (seen.has(key)) continue
    seen.add(key)

    filtered.push({ ...item, title })
  }

  return filtered
}

// --- Optional AI Actability Curation (Gemini API) ---

function buildCurationPrompt(candidates, maxPerCategory) {
  const simplified = candidates.map((c) => ({
    title: c.title,
    originalTitle: c.originalTitle && c.originalTitle !== c.title ? c.originalTitle : undefined,
    category: c.category,
    year: c.year,
    language: c.language || undefined,
    source: c.source,
    overview: c.overview || undefined,
  }))

  return [
    "You are curating movie titles for an Indian Dumb Charades party game (target audience: urban Indian friend groups, ages 20-40).",
    "Evaluate the candidate list below and decide which movies belong in the game.",
    "",
    "Selection rules:",
    "1. RECOGNISABILITY: Keep only mainstream hits, viral blockbusters, or widely known pop-culture releases that urban Indian friend groups would actually know. Reject obscure indies, niche festival films, documentaries, and forgotten flops.",
    "2. ACTABILITY: Prefer titles whose words can be acted out physically OR movies with a famous cultural hook/pose. Reject obscure single-word abstract titles.",
    "3. CLEAN FORMATTING: Plain ASCII only (no accents, no smart quotes). Drop decorative ellipses (`...`) and trailing `!`. Drop marketing subtitles nobody says aloud (e.g. use `Rocket Singh` not `Rocket Singh: Salesman of the Year`), but keep iconic spoken subtitles (e.g. `Infinity War`, `No Way Home`).",
    "4. CATEGORY ACCURACY: Assign the exact right category among `bollywood`, `hollywood`, `southindian`, `world`.",
    "   - Pan-India Telugu/Tamil/Malayalam/Kannada hits belong in `southindian` (NOT `bollywood`). If Hindi audiences know a dubbed title different from the original, format as `Hindi Name (Original)` (e.g. `Makkhi (Eega)`).",
    "   - British/English-language mainstream releases belong in `hollywood`.",
    "   - Korean hits, major Japanese anime films, and famous non-English global hits belong in `world`.",
    "5. NO REDUNDANT SEQUELS OR FRANCHISE REPEATS: Reject plain numbered sequels (e.g. `Toy Story 5`, `Zootopia 2`, `Cocktail 2`, `Awarapan 2`, `Jailer 2`, `Frozen 2`, `Inside Out 2`) — acting a base title plus a finger count feels like a repeat. Also reject subtitled sequels or franchise reboots when the base movie is already well-known (e.g. `The Fantastic 4: First Steps`, `The Hunger Games: Sunrise on the Reaping`, `Drishyam: The Conclusion`, `Bahubali: The Epic`), UNLESS the subtitle itself is iconic and introduces fresh, concrete mimeable words.",
    `6. SELECTIVITY: Keep at most ${maxPerCategory} titles per category. Be selective — quality matters much more than volume.`,
    "",
    "Return ONLY valid JSON matching this schema (no markdown fences). Include ONLY the movies you decide to keep (omit rejected ones):",
    '{ "decisions": [{ "sourceTitle": "exact input title", "keep": true, "title": "Cleaned Title", "category": "bollywood|hollywood|southindian|world", "reason": "Short 1-sentence reason" }] }',
    "",
    "Candidates:",
    JSON.stringify(simplified, null, 2),
  ].join("\n")
}

function parseJsonFromLlm(rawText) {
  const trimmed = rawText.trim()
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const jsonText = fenced ? fenced[1].trim() : trimmed
  return JSON.parse(jsonText)
}

const DEFAULT_GEMINI_MODELS = ["gemini-4-hydrogen", "gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-2.5-flash"]
const RETRYABLE_HTTP_STATUSES = new Set([429, 500, 502, 503, 504])

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function callGeminiModel(model, geminiKey, prompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
  const maxAttempts = 2
  const generationConfig = { responseMimeType: "application/json" }
  if (/^gemini-[34]/i.test(model)) {
    generationConfig.thinkingConfig = { thinkingLevel: "LOW" }
  }

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": geminiKey,
        "User-Agent": USER_AGENT,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig,
      }),
      signal: AbortSignal.timeout(180_000),
    })

    if (res.ok) {
      const data = await res.json()
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? ""
      const parsed = parseJsonFromLlm(text)
      return parsed?.decisions ?? []
    }

    const bodyText = await res.text()
    const errorMsg = `Gemini (${model}) HTTP ${res.status}: ${bodyText}`
    if (RETRYABLE_HTTP_STATUSES.has(res.status) && attempt < maxAttempts) {
      const backoffMs = 2500 * attempt
      console.warn(`[ai] ${model} returned HTTP ${res.status}; retrying in ${backoffMs}ms...`)
      await sleep(backoffMs)
      continue
    }
    throw new Error(errorMsg)
  }
}

async function curateWithAi(candidates, maxPerCategory) {
  const geminiKey = process.env.GEMINI_API_KEY?.trim()
  if (!geminiKey) {
    return { mode: "heuristic (no GEMINI_API_KEY)", kept: null }
  }

  const prompt = buildCurationPrompt(candidates, maxPerCategory)
  const configuredModel = process.env.AI_MODEL?.trim()
  const modelsToTry = configuredModel
    ? [...new Set([configuredModel, ...DEFAULT_GEMINI_MODELS])]
    : DEFAULT_GEMINI_MODELS

  let lastError = null
  for (const model of modelsToTry) {
    try {
      const decisions = await callGeminiModel(model, geminiKey, prompt)
      return { mode: `Gemini (${model})`, kept: decisions }
    } catch (err) {
      lastError = err
      console.warn(`[ai] ${err.message}`)
    }
  }

  throw lastError ?? new Error("All Gemini models failed")
}

// --- Final Selection & Writing ---

function finalizeSelections(candidates, aiDecisions, catalog, maxPerCategory) {
  const byCategory = { bollywood: [], hollywood: [], southindian: [], world: [] }
  const batchSeen = new Set()

  const candidateByNorm = new Map(candidates.map((c) => [norm(c.title), c]))
  const items = Array.isArray(aiDecisions)
    ? aiDecisions
        .filter((d) => d && d.keep === true && typeof d.title === "string")
        .map((d) => {
          const orig = candidateByNorm.get(norm(d.sourceTitle ?? d.title))
          return {
            title: cleanTitle(d.title),
            category: VALID_CATEGORIES.has(d.category) ? d.category : orig?.category,
            source: orig?.source ?? "AI curated",
            year: orig?.year,
            reason: typeof d.reason === "string" && d.reason.trim() ? d.reason.trim() : "Curated for charades actability",
          }
        })
    : candidates.map((c) => ({
        title: c.title,
        category: c.category,
        source: c.source,
        year: c.year,
        reason: "High popularity / box-office rank (heuristic mode)",
      }))

  for (const item of items) {
    if (!item.title || !VALID_CATEGORIES.has(item.category)) continue
    if (/[^\x20-\x7E]/.test(item.title)) continue
    if (countWords(item.title) === 0 || countWords(item.title) > 8) continue
    if (isAlreadyKnown(item.title, catalog)) continue

    const key = norm(item.title)
    if (batchSeen.has(key)) continue
    if (byCategory[item.category].length >= maxPerCategory) continue

    batchSeen.add(key)
    byCategory[item.category].push(item)
  }

  return byCategory
}

function buildPrSummary(additionsByCategory, { aiMode, dryRun, totalScanned }) {
  const totalAdded = Object.values(additionsByCategory).reduce((sum, list) => sum + list.length, 0)
  const lines = [
    "## Automated Movie Catalog Update",
    "",
    `- **New titles proposed:** ${totalAdded}`,
    `- **Unique new candidates evaluated:** ${totalScanned}`,
    `- **Curation mode:** ${aiMode}`,
    dryRun ? "- **Mode:** Dry run (files not modified)" : null,
    "",
  ].filter((l) => l !== null)

  for (const [category, items] of Object.entries(additionsByCategory)) {
    if (items.length === 0) continue
    lines.push(`### ${CATEGORY_LABELS[category]} (+${items.length})`)
    lines.push("")
    lines.push("| Title | Words | Source | Rationale |")
    lines.push("| --- | :---: | --- | --- |")
    for (const item of items) {
      const safeTitle = item.title.replace(/\|/g, "\\|")
      const safeSource = (item.source ?? "").replace(/\|/g, "\\|")
      const safeReason = (item.reason ?? "").replace(/\|/g, "\\|")
      lines.push(`| ${safeTitle} | ${countWords(item.title)} | ${safeSource} | ${safeReason} |`)
    }
    lines.push("")
  }

  lines.push("### Review checklist")
  lines.push("- Remove any obscure or hard-to-act titles directly from this PR diff before merging.")
  lines.push("- To prevent a removed title from being suggested again next month, add it to `data/movies/rejected.json`.")
  lines.push("- `Validate movie titles` CI checks ASCII formatting, duplicates, and blocklist conflicts automatically.")
  lines.push("")

  return lines.join("\n")
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const catalog = loadCatalog(args.moviesDir)

  let rawCandidates = []
  if (args.fixture) {
    rawCandidates = JSON.parse(readFileSync(args.fixture, "utf8"))
    console.log(`[fixture] Loaded ${rawCandidates.length} candidates from ${args.fixture}`)
  } else {
    const [wikiCandidates, tmdbCandidates] = await Promise.all([
      fetchWikipediaCandidates(args.year),
      fetchTmdbCandidates(args.lookbackMonths),
    ])
    rawCandidates = [...wikiCandidates, ...tmdbCandidates]
  }

  const candidates = prefilterCandidates(rawCandidates, catalog)
  console.log(`[filter] ${candidates.length} new unique candidates after deduplication & blocklist check`)

  let aiMode = "heuristic (--no-ai)"
  let aiDecisions = null

  if (args.useAi && candidates.length > 0) {
    try {
      // Limit batch sent to LLM to keep token usage small and deterministic
      const batch = candidates.slice(0, 60)
      const result = await curateWithAi(batch, args.maxPerCategory)
      aiMode = result.mode
      aiDecisions = result.kept
      console.log(`[ai] Curated via ${aiMode}`)
    } catch (err) {
      console.warn(`[ai] Falling back to heuristic mode (${err.message})`)
      aiMode = "heuristic (AI fallback)"
    }
  }

  const additionsByCategory = finalizeSelections(candidates, aiDecisions, catalog, args.maxPerCategory)
  const totalAdded = Object.values(additionsByCategory).reduce((sum, list) => sum + list.length, 0)

  if (totalAdded === 0) {
    console.log("[done] No new titles to add.")
  } else if (args.dryRun) {
    console.log(`[dry-run] Would add ${totalAdded} titles:`)
    for (const [cat, items] of Object.entries(additionsByCategory)) {
      if (items.length > 0) {
        console.log(`  ${cat}: ${items.map((i) => i.title).join(", ")}`)
      }
    }
  } else {
    for (const [category, items] of Object.entries(additionsByCategory)) {
      if (items.length === 0) continue
      const filePath = join(args.moviesDir, CATEGORY_FILES[category])
      const updated = [...catalog.categories[category], ...items.map((i) => i.title)]
      writeJsonArray(filePath, updated)
      console.log(`[write] ${CATEGORY_FILES[category]}: +${items.length} (total ${updated.length})`)
    }
  }

  const summary = buildPrSummary(additionsByCategory, {
    aiMode,
    dryRun: args.dryRun,
    totalScanned: candidates.length,
  })

  if (args.summaryFile) {
    writeFileSync(args.summaryFile, summary, "utf8")
    console.log(`[summary] Wrote PR summary to ${args.summaryFile}`)
  } else if (args.dryRun && totalAdded > 0) {
    console.log("\n" + summary)
  }
}

main().catch((err) => {
  console.error("[error]", err)
  process.exit(1)
})
