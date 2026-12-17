"use client"

import { useMemo, useState } from "react"
import { Input } from "@/components/ui/input"
import { Search } from "lucide-react"

interface MovieItem {
  title: string
  words: number
}

interface MovieListExplorerProps {
  movies: MovieItem[]
  categoryLabel: string
}

type WordFilter = "all" | "1" | "2" | "3" | "4+"

export function MovieListExplorer({ movies, categoryLabel }: MovieListExplorerProps) {
  const [query, setQuery] = useState("")
  const [wordFilter, setWordFilter] = useState<WordFilter>("all")

  const counts = useMemo(() => {
    let one = 0
    let two = 0
    let three = 0
    let fourPlus = 0
    for (const m of movies) {
      if (m.words <= 1) one++
      else if (m.words === 2) two++
      else if (m.words === 3) three++
      else fourPlus++
    }
    return { all: movies.length, "1": one, "2": two, "3": three, "4+": fourPlus }
  }, [movies])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return movies.filter((m) => {
      if (wordFilter === "1" && m.words !== 1) return false
      if (wordFilter === "2" && m.words !== 2) return false
      if (wordFilter === "3" && m.words !== 3) return false
      if (wordFilter === "4+" && m.words < 4) return false
      if (q && !m.title.toLowerCase().includes(q)) return false
      return true
    })
  }, [movies, query, wordFilter])

  const filters: Array<{ key: WordFilter; label: string }> = [
    { key: "all", label: `All (${counts.all})` },
    { key: "1", label: `1 Word (${counts["1"]})` },
    { key: "2", label: `2 Words (${counts["2"]})` },
    { key: "3", label: `3 Words (${counts["3"]})` },
    { key: "4+", label: `4+ Words (${counts["4+"]})` },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${categoryLabel} movies...`}
            className="pl-9 h-10"
            aria-label={`Search ${categoryLabel} movies`}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {filters.map(({ key, label }) => {
          const isActive = wordFilter === key
          return (
            <button
              key={key}
              type="button"
              aria-pressed={isActive}
              onClick={() => setWordFilter(key)}
              className={`rounded-full px-4 py-2 text-xs sm:text-sm font-medium border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card ${
                isActive
                  ? "border-primary/85 bg-primary/14 text-foreground"
                  : "border-border/80 bg-transparent text-muted-foreground hover:bg-accent/60 hover:text-foreground"
              }`}
            >
              {label}
            </button>
          )
        })}
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground py-8 text-center">
          No {categoryLabel} movies matched &ldquo;{query}&rdquo;.
        </p>
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {filtered.map((movie) => (
            <li
              key={movie.title}
              className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-surface-2 px-3.5 py-2.5"
            >
              <span className="text-sm font-medium text-foreground break-words min-w-0">{movie.title}</span>
              <span className="flex-shrink-0 rounded-full border border-border/60 bg-muted/50 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                {movie.words} {movie.words === 1 ? "word" : "words"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
