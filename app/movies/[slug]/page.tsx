import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, Film, Play } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card"
import { MovieListExplorer } from "@/components/movie-list-explorer"
import { MOVIES_BY_CATEGORY } from "@/lib/movies"
import { countWords } from "@/lib/word-count"
import { getCategoryPageBySlug, MOVIE_CATEGORY_PAGES, SITE_URL } from "@/lib/site"

export function generateStaticParams() {
  return MOVIE_CATEGORY_PAGES.map((page) => ({ slug: page.slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const page = getCategoryPageBySlug(slug)
  if (!page) return {}

  const count = MOVIES_BY_CATEGORY[page.category].length
  const url = `${SITE_URL}/movies/${page.slug}`

  return {
    title: `${count}+ ${page.title}`,
    description: page.description,
    keywords: page.keywords,
    alternates: {
      canonical: `/movies/${page.slug}`,
    },
    openGraph: {
      type: "website",
      locale: "en_IN",
      url,
      title: `${count}+ ${page.title}`,
      description: page.description,
    },
    twitter: {
      card: "summary_large_image",
      title: `${count}+ ${page.title}`,
      description: page.description,
    },
  }
}

export default async function MovieCategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const page = getCategoryPageBySlug(slug)
  if (!page) {
    notFound()
  }

  const rawMovies = MOVIES_BY_CATEGORY[page.category]
  const sortedMovies = [...rawMovies]
    .sort((a, b) => a.localeCompare(b))
    .map((title) => ({ title, words: countWords(title) }))

  const otherCategories = MOVIE_CATEGORY_PAGES.filter((p) => p.slug !== page.slug)

  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: page.heading,
    description: page.description,
    url: `${SITE_URL}/movies/${page.slug}`,
    numberOfItems: sortedMovies.length,
    itemListElement: sortedMovies.slice(0, 50).map((movie, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: movie.title,
    })),
  }

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: page.faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  }

  return (
    <main className="min-h-screen p-4 py-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      <div className="mx-auto w-full max-w-4xl space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Button asChild variant="ghost" size="sm" className="gap-1.5 text-muted-foreground">
            <Link href="/">
              <ArrowLeft className="h-4 w-4" />
              Back to Game
            </Link>
          </Button>
          <Button asChild size="sm" className="gap-1.5">
            <Link href={`/?category=${page.category}`}>
              <Play className="h-3.5 w-3.5" />
              Play {page.shortLabel} Now
            </Link>
          </Button>
        </div>

        <Card className="border-2">
          <CardHeader className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="rounded-full bg-primary/10 p-3">
                <Film className="h-6 w-6 text-primary" />
              </div>
              <div>
                <span className="inline-flex items-center rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-semibold text-primary">
                  {sortedMovies.length} Curated Titles
                </span>
              </div>
            </div>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-balance leading-tight tracking-tight">
              {page.heading}
            </h1>
            <CardDescription className="text-sm sm:text-base leading-relaxed">
              {page.intro}
            </CardDescription>
            <div className="pt-2">
              <Button asChild size="lg" className="w-full sm:w-auto gap-2">
                <Link href={`/?category=${page.category}`}>
                  <Play className="h-4 w-4" />
                  Launch {page.shortLabel} Dumb Charades Timer
                </Link>
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-8">
            <MovieListExplorer movies={sortedMovies} categoryLabel={page.shortLabel} />

            {/* FAQs */}
            <section className="space-y-3 border-t pt-6">
              <h2 className="text-lg sm:text-xl font-semibold">Frequently Asked Questions</h2>
              <div className="space-y-3">
                {page.faqs.map((faq) => (
                  <div key={faq.question} className="rounded-lg border bg-muted/30 p-4 space-y-1.5">
                    <h3 className="font-semibold text-sm sm:text-base">{faq.question}</h3>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">{faq.answer}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Cross-links to other categories */}
            <section className="space-y-3 border-t pt-6">
              <h2 className="text-base font-semibold">More Dumb Charades Movie Lists</h2>
              <div className="flex flex-wrap gap-2">
                {otherCategories.map((other) => (
                  <Button key={other.slug} asChild variant="outline" size="sm" className="bg-transparent">
                    <Link href={`/movies/${other.slug}`}>
                      {other.shortLabel} ({MOVIES_BY_CATEGORY[other.category].length})
                    </Link>
                  </Button>
                ))}
              </div>
            </section>
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
