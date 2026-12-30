import type React from "react"
import type { Metadata, Viewport } from "next"
import { Fraunces, Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import { ServiceWorkerRegister } from "@/components/service-worker-register"
import { PwaInstallProvider } from "@/components/pwa-install-provider"
import { SITE_URL } from "@/lib/site"
import "./globals.css"

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
})

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
  preload: false,
})

export const viewport: Viewport = {
  themeColor: "#f1e8da",
}

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Dumb Charades (Damsharas) – Free Bollywood Movie Generator",
    template: "%s | Play Dumb Charades",
  },
  description:
    "Play Dumb Charades (Damsharas) free online with 1,100+ Bollywood, South Indian, Hollywood & World movies, word counts, party timer, and team scoreboard.",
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
    siteName: "Play Dumb Charades",
    title: "Dumb Charades (Damsharas) – Free Bollywood Movie Generator",
    description:
      "Play Dumb Charades free online with 1,100+ actable Bollywood, South Indian, Hollywood & World movies, word counts, round timer, and team scores.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Dumb Charades (Damsharas) – Free Bollywood Movie Generator",
    description:
      "Play Dumb Charades free online with 1,100+ actable Bollywood, South Indian, Hollywood & World movies, word counts, round timer, and team scores.",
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
    <html lang="en" className={`${fraunces.variable} ${plusJakartaSans.variable} ${jetbrainsMono.variable}`}>
      <body className="font-sans antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__deferredInstallPrompt=e;});`,
          }}
        />
        <PwaInstallProvider>{children}</PwaInstallProvider>
        <ServiceWorkerRegister />
        <Analytics />
      </body>
    </html>
  )
}
