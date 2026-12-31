import type { Metadata, Viewport } from "next";
import { Sora } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";

import { PwaRegister } from "@/components/pwa-register";
import { SITE_DESCRIPTION, SITE_TITLE, SITE_URL } from "@/lib/site";

import "./globals.css";

const sora = Sora({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-sora",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  keywords: [
    "ISRC", "ISRC finder", "ISRC lookup", "ISRC search", "song ISRC code",
    "Spotify ISRC", "Spotify ISRC finder", "Instagram ISRC", "Instagram music ISRC",
    "IG music ISRC", "Reels music ISRC", "ISRC Sri Lanka", "ISRC Srilanka",
    "Spotify ISRC Sri Lanka", "Instagram music Sri Lanka", "IG music Srilanka",
    "Sinhala song ISRC", "Tamil song ISRC",
  ],
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "ISRC Finder",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    locale: "en_US",
  },
  twitter: {
    card: "summary",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  applicationName: "ISRC Finder",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: {
    capable: true,
    title: "ISRC Finder",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#000000",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={sora.className}>
        <div className="top-bleed" aria-hidden="true">
          <svg
            className="top-bleed-svg"
            viewBox="0 0 1440 320"
            preserveAspectRatio="none"
            focusable="false"
          >
            <defs>
              <linearGradient id="bleed-deep" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3B146B" stopOpacity="0.95" />
                <stop offset="55%" stopColor="#7B208F" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#3B146B" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="bleed-mid" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#7B208F" stopOpacity="0.9" />
                <stop offset="50%" stopColor="#7B208F" stopOpacity="0.42" />
                <stop offset="100%" stopColor="#3B146B" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="bleed-crest" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#C9349B" stopOpacity="0.42" />
                <stop offset="55%" stopColor="#7B208F" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#7B208F" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              className="top-bleed-layer top-bleed-layer--deep"
              fill="url(#bleed-deep)"
              d="M 0 0 H 1440 V 145 C 1340 145 1265 270 1160 270 C 1045 270 995 105 910 105 C 825 105 790 175 710 175 C 605 175 540 115 450 115 C 345 115 305 255 210 255 C 115 255 65 150 0 150 Z"
            />
            <path
              className="top-bleed-layer top-bleed-layer--mid"
              fill="url(#bleed-mid)"
              d="M 0 0 H 1440 V 120 C 1410 120 1395 185 1355 185 C 1295 185 1265 78 1210 78 C 1135 78 1105 240 1020 240 C 925 240 885 64 810 64 C 735 64 705 155 640 155 C 575 155 545 68 490 68 C 405 68 375 225 290 225 C 210 225 175 72 120 72 C 70 72 40 110 0 110 Z"
            />
            <path
              className="top-bleed-layer top-bleed-layer--crest"
              fill="url(#bleed-crest)"
              d="M 0 0 H 1440 V 58 C 1395 58 1365 115 1310 115 C 1245 115 1210 45 1150 45 C 1070 45 1030 135 950 135 C 865 135 830 38 760 38 C 680 38 635 105 560 105 C 485 105 450 42 390 42 C 305 42 260 130 175 130 C 100 130 50 65 0 65 Z"
            />
          </svg>
        </div>
        {children}
        <PwaRegister />
        <Analytics />
      </body>
    </html>
  );
}
