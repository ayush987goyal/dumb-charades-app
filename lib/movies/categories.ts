export type MovieCategory =
  | "bollywood"
  | "hollywood"
  | "southindian"
  | "world"

export const MOVIE_CATEGORIES: readonly MovieCategory[] = [
  "bollywood",
  "hollywood",
  "southindian",
  "world",
]

export const CATEGORY_LABELS: Record<MovieCategory, string> = {
  bollywood: "Bollywood",
  hollywood: "Hollywood",
  southindian: "South Indian",
  world: "World Cinema",
}

export const VALID_CATEGORIES: ReadonlySet<string> = new Set<string>(MOVIE_CATEGORIES)

export const MOVIE_CATEGORY_LINKS: ReadonlyArray<{ slug: string; shortLabel: string }> = [
  { slug: "bollywood", shortLabel: "Bollywood" },
  { slug: "south-indian", shortLabel: "South Indian" },
  { slug: "hollywood", shortLabel: "Hollywood" },
  { slug: "world-cinema", shortLabel: "World Cinema" },
]
