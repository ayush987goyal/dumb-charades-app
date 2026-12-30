"use client"

import { memo, startTransition, useDeferredValue, useMemo, useState } from "react"
import { Input } from "@/components/ui/input"
import { Search } from "lucide-react"
import { countWords } from "@/lib/word-count"

const PAGE_SIZE = 60

interface IndexedMovie {
  title: string
  lower: string
  words: number
}

interface MovieListExplorerProps {
  titles: string[]
  categoryLabel: string
}

type WordFilter = "all" | "1" | "2" | "3" | "4+"

const MovieListGrid = memo(function MovieListGrid({ movies }: { movies: IndexedMovie[] }) {
  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
      {movies.map((movie) => (
        <li
          key={movie.title}
          className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-surface-2 px-3.5 py-2.5 [content-visibility:auto] [contain-intrinsic-size:auto_44px]"
        >
          <span className="text-sm font-medium text-foreground break-words min-w-0">{movie.title}</span>
          <span className="flex-shrink-0 rounded-full border border-border/60 bg-muted/50 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
            {movie.words} {movie.words === 1 ? "word" : "words"}
          </span>
        </li>
      ))}
    </ul>
  )
})

export function MovieListExplorer({ titles, categoryLabel }: MovieListExplorerProps) {
  const [query, setQuery] = useState("")
  const deferredQuery = useDeferredValue(query)
  const [wordFilter, setWordFilter] = useState<WordFilter>("all")

  const { indexed, counts } = useMemo(() => {
    let one = 0
    let two = 0
    let three = 0
    let fourPlus = 0
    const items: IndexedMovie[] = titles.map((title) => {
      const words = countWords(title)
      if (words === 1) one++
      else if (words === 2) two++
      else if (words === 3) three++
      else if (words >= 4) fourPlus++
      return { title, lower: title.toLowerCase(), words }
    })
    return {
      indexed: items,
      counts: { all: titles.length, "1": one, "2": two, "3": three, "4+": fourPlus },
    }
  }, [titles])

  const normalizedQuery = deferredQuery.trim().toLowerCase()
  const filterKey = `${wordFilter}\0${normalizedQuery}`
  const [pagination, setPagination] = useState<{ key: string; count: number }>({
    key: "all\0",
    count: PAGE_SIZE,
  })
  const visibleCount = pagination.key === filterKey ? pagination.count : PAGE_SIZE

  const { visibleMovies, totalMatches } = useMemo(() => {
    if (wordFilter === "all" && !normalizedQuery) {
      return {
        visibleMovies: indexed.length <= visibleCount ? indexed : indexed.slice(0, visibleCount),
        totalMatches: indexed.length,
      }
    }

    const visible: IndexedMovie[] = []
    if (!normalizedQuery) {
      // Exact total is precomputed in counts[wordFilter]; stop scanning once visibleCount items are collected.
      for (let i = 0; i < indexed.length; i++) {
        const m = indexed[i]
        if (wordFilter === "1" && m.words !== 1) continue
        if (wordFilter === "2" && m.words !== 2) continue
        if (wordFilter === "3" && m.words !== 3) continue
        if (wordFilter === "4+" && m.words < 4) continue
        visible.push(m)
        if (visible.length >= visibleCount) break
      }
      return { visibleMovies: visible, totalMatches: counts[wordFilter] }
    }

    let total = 0
    for (let i = 0; i < indexed.length; i++) {
      const m = indexed[i]
      if (wordFilter === "1" && m.words !== 1) continue
      if (wordFilter === "2" && m.words !== 2) continue
      if (wordFilter === "3" && m.words !== 3) continue
      if (wordFilter === "4+" && m.words < 4) continue
      if (!m.lower.includes(normalizedQuery)) continue
      if (total < visibleCount) {
        visible.push(m)
      }
      total++
    }
    return { visibleMovies: visible, totalMatches: total }
  }, [indexed, counts, normalizedQuery, wordFilter, visibleCount])

  const remaining = totalMatches - visibleMovies.length
  const nextBatchSize = Math.min(PAGE_SIZE, remaining)

  const filters: Array<{ key: WordFilter; label: string }> = [
    { key: "all", label: `All (${counts.all})` },
    { key: "1", label: `1 Word (${counts["1"]})` },
    { key: "2", label: `2 Words (${counts["2"]})` },
    { key: "3", label: `3 Words (${counts["3"]})` },
    { key: "4+", label: `4+ Words (${counts["4+"]})` },
  ]

  const handleSelectFilter = (key: WordFilter) => {
    startTransition(() => {
      setWordFilter(key)
    })
  }

  const handleShowMore = () => {
    startTransition(() => {
      setPagination((prev) => ({
        key: filterKey,
        count: (prev.key === filterKey ? prev.count : PAGE_SIZE) + PAGE_SIZE,
      }))
    })
  }

  const handleShowAll = () => {
    startTransition(() => {
      setPagination({ key: filterKey, count: totalMatches })
    })
  }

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
              onClick={() => handleSelectFilter(key)}
              className={`rounded-full px-4 py-2 text-xs sm:text-sm font-medium border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card ${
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

      {totalMatches === 0 ? (
        <p className="text-sm text-muted-foreground py-8 text-center">
          No {categoryLabel} movies matched &ldquo;{deferredQuery}&rdquo;.
        </p>
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
            Showing {visibleMovies.length} of {totalMatches}{" "}
            {totalMatches === 1 ? "movie" : "movies"}
          </p>

          <MovieListGrid movies={visibleMovies} />

          {remaining > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleShowMore}
                className="rounded-full px-5 py-2.5 text-xs sm:text-sm font-medium border border-primary/85 bg-primary/14 text-foreground hover:bg-primary/20 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              >
                Show {nextBatchSize} more
              </button>
              {remaining > PAGE_SIZE && (
                <button
                  type="button"
                  onClick={handleShowAll}
                  className="rounded-full px-5 py-2.5 text-xs sm:text-sm font-medium border border-border/80 bg-transparent text-muted-foreground hover:bg-accent/60 hover:text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                >
                  Show all ({remaining} remaining)
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
