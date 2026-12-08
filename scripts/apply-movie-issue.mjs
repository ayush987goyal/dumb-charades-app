#!/usr/bin/env node
/**
 * Applies a structured GitHub Issue Form ("Movie Catalog Update") to data/movies/*.json.
 * Used by .github/workflows/apply-movie-issue.yml when a maintainer adds the `approved` label.
 *
 * Usage:
 *   ISSUE_BODY="..." ISSUE_NUMBER="42" node scripts/apply-movie-issue.mjs [--summary-file /tmp/summary.md]
 */

import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import {
  DEFAULT_MOVIES_DIR,
  CATEGORY_FILES,
  CATEGORY_LABELS,
  REJECTED_FILE,
  norm,
  cleanTitle,
  loadCatalog,
  writeJsonArray,
} from "./lib/movie-utils.mjs"

const CATEGORY_MAP = new Map([
  ["bollywood", "bollywood"],
  ["hollywood", "hollywood"],
  ["south indian", "southindian"],
  ["southindian", "southindian"],
  ["south-indian", "southindian"],
  ["world cinema", "world"],
  ["world", "world"],
  ["world-cinema", "world"],
])

function parseArgs(argv) {
  const args = {
    body: process.env.ISSUE_BODY ?? "",
    bodyFile: null,
    issueNumber: process.env.ISSUE_NUMBER ?? "",
    summaryFile: null,
    moviesDir: process.env.TITLES_DIR ?? DEFAULT_MOVIES_DIR,
    dryRun: false,
  }
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i]
    if (flag === "--body" && argv[i + 1]) args.body = argv[++i]
    else if (flag === "--body-file" && argv[i + 1]) args.bodyFile = argv[++i]
    else if (flag === "--issue-number" && argv[i + 1]) args.issueNumber = argv[++i]
    else if (flag === "--summary-file" && argv[i + 1]) args.summaryFile = argv[++i]
    else if (flag === "--movies-dir" && argv[i + 1]) args.moviesDir = argv[++i]
    else if (flag === "--dry-run") args.dryRun = true
  }
  if (args.bodyFile) {
    args.body = readFileSync(args.bodyFile, "utf8")
  }
  return args
}

// Parse GitHub Issue Form sections (`### Heading\n\nValue`)
export function parseIssueForm(body) {
  const sections = {}
  let currentKey = null
  let buffer = []

  const flush = () => {
    if (!currentKey) return
    const value = buffer.join("\n").trim()
    sections[currentKey] = value === "_No response_" ? "" : value
  }

  for (const line of body.split(/\r?\n/)) {
    const heading = line.match(/^###\s+(.+?)\s*$/)
    if (heading) {
      flush()
      currentKey = heading[1].trim().toLowerCase()
      buffer = []
    } else if (currentKey) {
      buffer.push(line)
    }
  }
  flush()

  const rawAction = (sections["action"] ?? "").toLowerCase()
  const action = rawAction.includes("remove") ? "remove" : rawAction.includes("add") ? "add" : null

  const rawCategory = (sections["category"] ?? "").toLowerCase().trim()
  const category = CATEGORY_MAP.get(rawCategory) ?? null

  const rawTitles = sections["movie title(s)"] ?? sections["movie title"] ?? sections["titles"] ?? ""
  const titles = rawTitles
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-*•]\s*/, "").trim())
    .map(cleanTitle)
    .filter(Boolean)

  const notes = sections["notes (optional)"] ?? sections["notes"] ?? sections["reason / context"] ?? ""

  return { action, category, titles, notes }
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.body.trim()) {
    console.error("ERROR: Issue body is empty.")
    process.exit(1)
  }

  const parsed = parseIssueForm(args.body)
  if (!parsed.action) {
    console.error('ERROR: Could not parse "Action" (expected Add or Remove).')
    process.exit(1)
  }
  if (!parsed.category) {
    console.error('ERROR: Could not parse "Category" (expected Bollywood, Hollywood, South Indian, or World Cinema).')
    process.exit(1)
  }
  if (parsed.titles.length === 0) {
    console.error('ERROR: No valid titles found under "Movie Title(s)".')
    process.exit(1)
  }

  const catalog = loadCatalog(args.moviesDir)
  const modifiedCategories = new Set()
  let rejectedModified = false
  let rejected = [...catalog.rejected]

  const applied = []
  const skipped = []

  if (parsed.action === "add") {
    const list = [...catalog.categories[parsed.category]]
    for (const title of parsed.titles) {
      if (/[^\x20-\x7E]/.test(title)) {
        skipped.push({ title, reason: "Contains non-ASCII characters" })
        continue
      }
      const key = norm(title)
      if (!key) {
        skipped.push({ title, reason: "Empty after normalization" })
        continue
      }
      if (catalog.allNormalized.has(key)) {
        const existing = catalog.allNormalized.get(key)[0]
        skipped.push({
          title,
          reason: `Already exists in ${CATEGORY_LABELS[existing.category]} as "${existing.title}"`,
        })
        continue
      }

      // If previously rejected, remove from blocklist since maintainer explicitly approved adding it.
      if (catalog.rejectedNormalized.has(key)) {
        rejected = rejected.filter((r) => norm(r) !== key)
        catalog.rejectedNormalized.delete(key)
        rejectedModified = true
      }

      list.push(title)
      catalog.allNormalized.set(key, [{ category: parsed.category, title }])
      applied.push({ action: "Added", title, category: parsed.category })
      modifiedCategories.add(parsed.category)
    }
    catalog.categories[parsed.category] = list
  } else {
    // Remove action: check selected category first, fall back to any category if needed.
    for (const title of parsed.titles) {
      const key = norm(title)
      if (!key) continue

      let removedFrom = null
      let removedTitle = title
      const searchOrder = [
        parsed.category,
        ...Object.keys(CATEGORY_FILES).filter((c) => c !== parsed.category),
      ]

      for (const cat of searchOrder) {
        const idx = catalog.categories[cat].findIndex((t) => norm(t) === key)
        if (idx !== -1) {
          removedTitle = catalog.categories[cat][idx]
          catalog.categories[cat].splice(idx, 1)
          modifiedCategories.add(cat)
          removedFrom = cat
          break
        }
      }

      if (!removedFrom) {
        skipped.push({ title, reason: "Not found in any category" })
        continue
      }

      if (!catalog.rejectedNormalized.has(key)) {
        rejected.push(removedTitle)
        rejected.sort((a, b) => a.localeCompare(b))
        catalog.rejectedNormalized.add(key)
        rejectedModified = true
      }

      applied.push({ action: "Removed & blocklisted", title: removedTitle, category: removedFrom })
    }
  }

  if (applied.length === 0) {
    console.log("No catalog changes needed.")
    for (const s of skipped) console.log(`  Skipped "${s.title}": ${s.reason}`)
  } else if (!args.dryRun) {
    for (const cat of modifiedCategories) {
      writeJsonArray(join(args.moviesDir, CATEGORY_FILES[cat]), catalog.categories[cat])
    }
    if (rejectedModified) {
      writeJsonArray(join(args.moviesDir, REJECTED_FILE), rejected)
    }
  }

  const lines = [
    `## Movie Catalog Update${args.issueNumber ? ` (from #${args.issueNumber})` : ""}`,
    "",
  ]
  if (args.issueNumber) {
    lines.push(`Closes #${args.issueNumber}`, "")
  }
  if (applied.length > 0) {
    lines.push("### Changes applied", "")
    lines.push("| Action | Title | Category |")
    lines.push("| --- | --- | --- |")
    for (const a of applied) {
      lines.push(`| ${a.action} | ${a.title.replace(/\|/g, "\\|")} | ${CATEGORY_LABELS[a.category]} |`)
    }
    lines.push("")
  }
  if (skipped.length > 0) {
    lines.push("### Skipped", "")
    for (const s of skipped) {
      lines.push(`- **${s.title}**: ${s.reason}`)
    }
    lines.push("")
  }
  if (parsed.notes) {
    lines.push("### Notes from issue", "", `> ${parsed.notes.replace(/\n/g, "\n> ")}`, "")
  }

  const summary = lines.join("\n")
  if (args.summaryFile) {
    writeFileSync(args.summaryFile, summary, "utf8")
  }
  console.log(summary)

  if (applied.length === 0) {
    process.exit(2) // Signals no changes made (distinct from error code 1)
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main()
}
