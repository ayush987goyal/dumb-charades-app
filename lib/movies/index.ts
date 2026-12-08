import bollywoodMovies from "../../data/movies/bollywood.json"
import hollywoodMovies from "../../data/movies/hollywood.json"
import southIndianMovies from "../../data/movies/south-indian.json"
import worldCinemaMovies from "../../data/movies/world-cinema.json"

export { bollywoodMovies, hollywoodMovies, southIndianMovies, worldCinemaMovies }

export type MovieCategory =
  | "bollywood"
  | "hollywood"
  | "southindian"
  | "world"

export const MOVIES_BY_CATEGORY: Record<MovieCategory, string[]> = {
  bollywood: bollywoodMovies,
  hollywood: hollywoodMovies,
  southindian: southIndianMovies,
  world: worldCinemaMovies,
}

export const CATEGORY_LABELS: Record<MovieCategory, string> = {
  bollywood: "Bollywood",
  hollywood: "Hollywood",
  southindian: "South Indian",
  world: "World Cinema",
}

export const MOVIE_COUNTS_BY_CATEGORY: Record<MovieCategory, number> = {
  bollywood: bollywoodMovies.length,
  hollywood: hollywoodMovies.length,
  southindian: southIndianMovies.length,
  world: worldCinemaMovies.length,
}

export const TOTAL_MOVIE_COUNT = new Set([
  ...bollywoodMovies,
  ...hollywoodMovies,
  ...southIndianMovies,
  ...worldCinemaMovies,
]).size

export function getMoviesByCategories(categories: MovieCategory[]): string[] {
  const movies = new Set<string>()
  categories.forEach((category) => {
    MOVIES_BY_CATEGORY[category].forEach((movie) => movies.add(movie))
  })
  // A Set keeps a title that sits in two selected categories from being drawn twice as often.
  return [...movies]
}

export function getRandomMovie(movies: string[]): string {
  if (movies.length === 0) return ""
  return movies[Math.floor(Math.random() * movies.length)]
}
