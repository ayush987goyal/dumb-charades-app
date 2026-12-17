import type { MovieCategory } from "./movies"

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://playdumbcharades.vercel.app").replace(/\/$/, "")

export interface MovieCategoryPageConfig {
  slug: string
  category: MovieCategory
  shortLabel: string
  title: string
  heading: string
  description: string
  intro: string
  keywords: string[]
  faqs: Array<{ question: string; answer: string }>
}

export const MOVIE_CATEGORY_PAGES: MovieCategoryPageConfig[] = [
  {
    slug: "bollywood",
    category: "bollywood",
    shortLabel: "Bollywood",
    title: "Bollywood Dumb Charades Movies List (Hindi & Damsharas)",
    heading: "Bollywood Dumb Charades Movies",
    description:
      "Browse hundreds of actable Bollywood (Hindi) movies for Dumb Charades (Damsharas), filter by word count from 1-word classics to tricky 4+ word titles, or jump straight into a timed party game.",
    intro:
      "Hand-picked Hindi and Bollywood films curated specifically for Dumb Charades (Damsharas)—from iconic classics and family favorites to hilarious multi-word titles that stump the opposing team.",
    keywords: [
      "bollywood dumb charades movies",
      "hindi movies for dumb charades",
      "damsharas movies list",
      "damsharas hindi movies",
      "hard bollywood dumb charades movies",
      "bollywood dumb charades generator",
    ],
    faqs: [
      {
        question: "What makes a Bollywood movie great for Dumb Charades (Damsharas)?",
        answer:
          "The best titles are recognizable enough that players know the film, yet fun to break into gestures—like multi-word titles (Dilwale Dulhania Le Jayenge), action words (Dangal, Hera Pheri), or iconic dance and dialogue hooks.",
      },
      {
        question: "How do I play with these Hindi movies without repeats?",
        answer:
          "Tap Play Bollywood Now to launch the built-in random movie generator and timer. Every movie your group guesses is remembered on your device so it won't repeat across turns or future game nights.",
      },
    ],
  },
  {
    slug: "south-indian",
    category: "southindian",
    shortLabel: "South Indian",
    title: "South Indian Dumb Charades Movies (Telugu, Tamil, Malayalam & Kannada)",
    heading: "South Indian Dumb Charades Movies",
    description:
      "Explore top Telugu (Tollywood), Tamil (Kollywood), Malayalam, and Kannada movies for Dumb Charades with word-count filters and an instant online party timer.",
    intro:
      "Pan-Indian blockbusters, cult thrillers, and crowd-favorite Telugu, Tamil, Malayalam, and Kannada titles—curated for fast-paced Dumb Charades rounds with friends and family.",
    keywords: [
      "south indian dumb charades movies",
      "tollywood dumb charades movies",
      "telugu dumb charades movies",
      "tamil dumb charades movies",
      "malayalam dumb charades movies",
      "kannada dumb charades movies",
    ],
    faqs: [
      {
        question: "Which languages are included in the South Indian category?",
        answer:
          "The South Indian deck brings together widely known Telugu, Tamil, Malayalam, and Kannada cinema—including pan-Indian hits like RRR, Baahubali, KGF, Kantara, Vikram, and Drishyam.",
      },
      {
        question: "Can we mix South Indian movies with Bollywood or Hollywood?",
        answer:
          "Yes! On the game setup screen you can combine any mix of Bollywood, South Indian, Hollywood, and World Cinema categories in a single game.",
      },
    ],
  },
  {
    slug: "hollywood",
    category: "hollywood",
    shortLabel: "Hollywood",
    title: "Hollywood Dumb Charades Movies List (English Party Game)",
    heading: "Hollywood Dumb Charades Movies",
    description:
      "Discover hundreds of fun English and Hollywood movies for Dumb Charades and Charades night, filterable by word count with a free built-in timer and team scoreboard.",
    intro:
      "Blockbusters, animated favorites, sci-fi classics, and clever English titles picked for maximum acting fun—whether you're playing with movie buffs or casual party groups.",
    keywords: [
      "hollywood dumb charades movies",
      "english movies for dumb charades",
      "charades movie generator",
      "movie charades list",
      "fun movies to act out for charades",
    ],
    faqs: [
      {
        question: "Are the Hollywood titles easy or hard to act out?",
        answer:
          "The list blends crowd-pleasing 1-word and 2-word hits (Inception, Jaws, Toy Story) with trickier multi-word titles (Eternal Sunshine of the Spotless Mind) so every round stays exciting.",
      },
      {
        question: "Does the timer work offline during house parties?",
        answer:
          "Yes—once opened, the app works offline as a PWA with built-in buzzer audio, skip limits, multi-round rotation, and automatic scoreboard tracking.",
      },
    ],
  },
  {
    slug: "world-cinema",
    category: "world",
    shortLabel: "World Cinema",
    title: "World Cinema Dumb Charades Movies (Korean, Japanese Anime & Global)",
    heading: "World Cinema Dumb Charades Movies",
    description:
      "Play Dumb Charades with acclaimed World Cinema hits—Korean thrillers, Studio Ghibli & Japanese anime, British, European, and international films—with word-count filters and timer.",
    intro:
      "Acclaimed global hits from Korean cinema, Japanese anime, Studio Ghibli, and European classics—perfect for film lovers looking for a fresh Dumb Charades challenge.",
    keywords: [
      "world cinema dumb charades",
      "korean movies for charades",
      "anime movies for charades",
      "international movies dumb charades",
    ],
    faqs: [
      {
        question: "What kinds of films are in World Cinema?",
        answer:
          "World Cinema features internationally famous non-Hollywood titles like Parasite, Spirited Away, Train to Busan, Your Name, Oldboy, and European favorites.",
      },
      {
        question: "How often is the movie catalog updated?",
        answer:
          "New notable releases across Bollywood, South Indian, Hollywood, and World Cinema are reviewed and added monthly so your deck stays fresh.",
      },
    ],
  },
]

export function getCategoryPageBySlug(slug: string): MovieCategoryPageConfig | undefined {
  return MOVIE_CATEGORY_PAGES.find((page) => page.slug === slug)
}
