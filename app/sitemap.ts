import type { MetadataRoute } from "next"
import { MOVIE_CATEGORY_PAGES, SITE_URL } from "@/lib/site"

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date()

  return [
    {
      url: SITE_URL,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1,
    },
    ...MOVIE_CATEGORY_PAGES.map((page) => ({
      url: `${SITE_URL}/movies/${page.slug}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.85,
    })),
  ]
}
