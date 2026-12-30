import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, Play } from "lucide-react"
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
          <Button asChild variant="ghost" size="sm" className="gap-1.5 text-muted-foreground hover:text-foreground">
            <Link href="/" prefetch={false}>
              <ArrowLeft className="h-4 w-4" />
              Back to Game
            </Link>
          </Button>
          <Button
            asChild
            variant="outline"
            size="sm"
            className="gap-1.5 rounded-lg border-border/80 bg-transparent text-muted-foreground hover:text-foreground"
          >
            <Link href={`/?category=${page.category}`} prefetch={false}>
              <Play className="h-3.5 w-3.5" />
              Play {page.shortLabel}
            </Link>
          </Button>
        </div>

        <Card className="border border-border bg-card shadow-xl shadow-[#3b2a1e]/8 rounded-2xl">
          <CardHeader className="space-y-3 p-6 sm:p-8">
            <div>
              <span className="inline-flex items-center rounded-full border border-primary/40 bg-primary/10 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary-soft">
                {sortedMovies.length} Curated Titles
              </span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-balance leading-tight tracking-tight text-foreground">
              {page.heading}
            </h1>
            <CardDescription className="text-sm sm:text-base leading-relaxed text-muted-foreground">
              {page.intro}
            </CardDescription>
            <div className="pt-2">
              <Button
                asChild
                size="lg"
                className="w-full sm:w-auto h-auto min-h-11 py-3 px-5 whitespace-normal text-center gap-2 rounded-xl font-semibold shadow-lg shadow-primary/15"
              >
                <Link href={`/?category=${page.category}`} prefetch={false}>
                  <Play className="h-4 w-4 flex-shrink-0" />
                  <span>Play {page.shortLabel} with Timer</span>
                </Link>
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-8 px-6 pb-8 sm:px-8">
            <MovieListExplorer movies={sortedMovies} categoryLabel={page.shortLabel} />

            {/* FAQs */}
            <section className="space-y-3 border-t border-border/60 pt-6">
              <h2 className="font-display text-xl font-semibold">Frequently Asked Questions</h2>
              <div className="space-y-3">
                {page.faqs.map((faq) => (
                  <div key={faq.question} className="rounded-xl border border-border/70 bg-surface-2 p-4 space-y-1.5">
                    <h3 className="font-semibold text-sm sm:text-base text-foreground">{faq.question}</h3>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">{faq.answer}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Cross-links to other categories */}
            <section className="space-y-3 border-t border-border/60 pt-6">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">
                More Dumb Charades Movie Lists
              </h2>
              <div className="flex flex-wrap gap-2">
                {otherCategories.map((other) => (
                  <Button
                    key={other.slug}
                    asChild
                    variant="outline"
                    size="sm"
                    className="rounded-full border-border/80 bg-transparent text-muted-foreground hover:text-foreground"
                  >
                    <Link href={`/movies/${other.slug}`} prefetch={false}>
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
