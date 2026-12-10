import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SettingsSync } from "@/components/SettingsSync";

export const metadata: Metadata = {
  metadataBase: new URL("https://offmeta.gg"),
  title: "Off-Meta — Rare Answer Trivia",
  description:
    "How well do you really know League of Legends? Score higher for answers nobody else thinks of.",
  openGraph: {
    title: "Off-Meta — Rare Answer Trivia",
    description: "Score higher for answers nobody else thinks of.",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#0a1628",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-dvh flex flex-col">
        <SettingsSync />
        {children}
      </body>
    </html>
  );
}
