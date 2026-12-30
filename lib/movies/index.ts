import bollywoodMovies from "../../data/movies/bollywood.json"
import hollywoodMovies from "../../data/movies/hollywood.json"
import southIndianMovies from "../../data/movies/south-indian.json"
import worldCinemaMovies from "../../data/movies/world-cinema.json"

import {
  type MovieCategory,
  MOVIE_CATEGORIES,
  CATEGORY_LABELS,
  VALID_CATEGORIES,
} from "./categories"

export { bollywoodMovies, hollywoodMovies, southIndianMovies, worldCinemaMovies }
export { type MovieCategory, MOVIE_CATEGORIES, CATEGORY_LABELS, VALID_CATEGORIES }

export const MOVIES_BY_CATEGORY: Record<MovieCategory, string[]> = {
  bollywood: bollywoodMovies,
  hollywood: hollywoodMovies,
  southindian: southIndianMovies,
  world: worldCinemaMovies,
}

export const MOVIE_COUNTS_BY_CATEGORY: Record<MovieCategory, number> = {
  bollywood: bollywoodMovies.length,
  hollywood: hollywoodMovies.length,
  southindian: southIndianMovies.length,
  world: worldCinemaMovies.length,
}

let cachedTotalMovieCount: number | null = null

export function getTotalMovieCount(): number {
  if (cachedTotalMovieCount === null) {
    cachedTotalMovieCount = new Set([
      ...bollywoodMovies,
      ...hollywoodMovies,
      ...southIndianMovies,
      ...worldCinemaMovies,
    ]).size
  }
  return cachedTotalMovieCount
}

const moviesByCategoriesCache = new Map<string, string[]>()

export function getMoviesByCategories(categories: MovieCategory[]): string[] {
  const key = [...new Set(categories)].sort().join(",")
  const cached = moviesByCategoriesCache.get(key)
  if (cached) return cached

  const movies = new Set<string>()
  categories.forEach((category) => {
    MOVIES_BY_CATEGORY[category].forEach((movie) => movies.add(movie))
  })
  // A Set keeps a title that sits in two selected categories from being drawn twice as often.
  const deduped = [...movies]
  moviesByCategoriesCache.set(key, deduped)
  return deduped
}

export function getRandomMovie(movies: string[]): string {
  if (movies.length === 0) return ""
  return movies[Math.floor(Math.random() * movies.length)]
}
