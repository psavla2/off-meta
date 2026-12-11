import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { SettingsSync } from "@/components/SettingsSync";
import { getSiteUrl } from "@/lib/site";

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Off-Meta — Daily League of Legends Rare-Answer Trivia",
    template: "%s | Off-Meta",
  },
  description:
    "Seven League of Legends prompts a day, 25 seconds each. Popular answers score Iron; rare off-meta answers climb to Challenger. Free browser trivia — no login required.",
  keywords: [
    "League of Legends trivia",
    "LoL daily game",
    "League Wordle",
    "LoLdle alternative",
    "rare answer trivia",
    "League of Legends quiz",
    "LoL esports trivia",
    "Off-Meta",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Off-Meta — Daily League of Legends Rare-Answer Trivia",
    description:
      "Seven League prompts a day. Popular answers score Iron. Pick what nobody else would.",
    url: siteUrl,
    siteName: "Off-Meta",
    type: "website",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "Off-Meta — Daily League of Legends Rare-Answer Trivia",
    description:
      "Seven League prompts a day. Popular answers score Iron. Pick what nobody else would.",
  },
  verification: {
    google: "ZNDZDLDWj6oQVx26UVqpyGYWqcRljJaHmp6iId4Ma64",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#0a1628",
};

const APP_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "VideoGame",
  name: "Off-Meta",
  url: siteUrl,
  description:
    "Free daily League of Legends rare-answer trivia game in the browser. Seven prompts a day, 25 seconds each — rarer answers score higher LP from Iron (+5 LP) up to Challenger (+100 LP).",
  genre: ["Trivia", "Puzzle", "Daily Game"],
  gamePlatform: ["Web Browser"],
  applicationCategory: "GameApplication",
  operatingSystem: "Any",
  playMode: "SinglePlayer",
  isAccessibleForFree: true,
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
};

const SETTINGS_INIT_SCRIPT = `(function(){try{var r=document.documentElement;var m=window.matchMedia('(max-width: 767px)').matches||(window.matchMedia('(pointer: coarse)').matches&&window.matchMedia('(max-width: 1024px)').matches)||/Android|iPhone|iPod|Mobile/i.test(navigator.userAgent);if(m)r.setAttribute('data-mobile','true');var raw=localStorage.getItem('offmeta_settings');var s=raw?JSON.parse(raw):(m?{noAnimations:true,lowPower:true,colorBlind:false}:{});if(s.noAnimations)r.setAttribute('data-no-animations','true');if(s.lowPower)r.setAttribute('data-low-power','true');if(s.colorBlind)r.setAttribute('data-colorblind','true');}catch(e){}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SETTINGS_INIT_SCRIPT }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(APP_JSON_LD) }}
        />
      </head>
      <body className="min-h-dvh flex flex-col">
        <SettingsSync />
        {children}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
