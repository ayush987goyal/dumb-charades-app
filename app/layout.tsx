import type React from "react"
import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import { ServiceWorkerRegister } from "@/components/service-worker-register"
import { SITE_URL } from "@/lib/site"
import "./globals.css"

const _geist = Geist({ subsets: ["latin"] })
const _geistMono = Geist_Mono({ subsets: ["latin"] })

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Dumb Charades Movie Generator (Damsharas) - 1,100+ Bollywood, Hollywood & South Indian Movies",
    template: "%s | Dumb Charades Movie Generator",
  },
  description:
    "Free online Dumb Charades (Damsharas) movie generator and party timer with 1,100+ actable Bollywood (Hindi), Hollywood, South Indian, and World Cinema movies. Built-in word counts, multi-round play, skip limits, team scoreboard, and no-repeat history.",
  keywords: [
    "dumb charades",
    "damsharas",
    "damsharas movies",
    "bollywood dumb charades",
    "dumb charades movies",
    "hindi movies for dumb charades",
    "bollywood movie generator",
    "dumb charades online",
    "dumb charades online timer",
    "hollywood dumb charades",
    "south indian dumb charades",
    "tollywood dumb charades",
    "party game movie generator",
    "actable bollywood movies",
  ],
  authors: [{ name: "Ayush Goyal", url: "https://github.com/ayush987goyal" }],
  creator: "Ayush Goyal",
  manifest: "/manifest.json",
  alternates: {
    canonical: "/",
  },
  verification: {
    google: "06vAZOa5jBGlLGuCF6n_Dr906RMpNaCN9WnW8i-38FQ",
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: SITE_URL,
    siteName: "Dumb Charades Movie Generator",
    title: "Dumb Charades Movie Generator - 1,100+ Bollywood & Global Movies",
    description:
      "Play Dumb Charades (Damsharas) with 1,100+ hand-picked actable Bollywood, Hollywood, South Indian, and World Cinema movies. Includes word counts, multi-round play, round timer, and team scores.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Dumb Charades Movie Generator - 1,100+ Bollywood & Global Movies",
    description:
      "Free online Dumb Charades (Damsharas) movie generator with 1,100+ actable Bollywood, Hollywood & South Indian movies, word count badges, and round timer.",
  },
  icons: {
    icon: [
      {
        url: "/icon1.png",
        media: "(prefers-color-scheme: light)",
      },
      {
        url: "/icon1.png",
        media: "(prefers-color-scheme: dark)",
      },
      {
        url: "/icon0.svg",
        type: "image/svg+xml",
      },
    ],
    apple: "/apple-icon.png",
  },
}

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Dumb Charades Movie Generator",
  alternateName: "Damsharas Movie Generator",
  url: SITE_URL,
  applicationCategory: "GameApplication",
  operatingSystem: "Any",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
  description:
    "Free online Dumb Charades (Damsharas) movie generator and party timer featuring 1,100+ actable Bollywood (Hindi), Hollywood, South Indian, and World Cinema movies with word counts, multi-round play, and team scoring.",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className={`font-sans antialiased`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {children}
        <ServiceWorkerRegister />
        <Analytics />
      </body>
    </html>
  )
}
