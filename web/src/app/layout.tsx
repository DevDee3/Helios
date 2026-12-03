import "@fontsource/big-shoulders-display/700";
import "@fontsource/big-shoulders-display/800";
import "@fontsource-variable/figtree";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Providers } from "@/components/Providers";
import { siteUrl } from "@/lib/config";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "Helios", template: "%s | Helios" },
  description: "Lock tokenized stocks with other holders on Base. Break early and you pay those who stay.",
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#10305c" };

const gradients = (
  <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: "absolute" }}>
    <defs>
      <linearGradient id="hel-rim" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#ffe9b4" />
        <stop offset="0.45" stopColor="#d79a4a" />
        <stop offset="1" stopColor="#7d4c1c" />
      </linearGradient>
      <radialGradient id="hel-face" cx="0.36" cy="0.3" r="0.85">
        <stop offset="0" stopColor="#f8d794" />
        <stop offset="0.55" stopColor="#d49545" />
        <stop offset="1" stopColor="#9a6226" />
      </radialGradient>
      <radialGradient id="hel-boss" cx="0.35" cy="0.3" r="0.9">
        <stop offset="0" stopColor="#fbe3b0" />
        <stop offset="1" stopColor="#b9772f" />
      </radialGradient>
      <linearGradient id="hel-pat-rim" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#e2fff6" />
        <stop offset="0.45" stopColor="#66d1b5" />
        <stop offset="1" stopColor="#1f6f5b" />
      </linearGradient>
      <radialGradient id="hel-pat-face" cx="0.36" cy="0.3" r="0.85">
        <stop offset="0" stopColor="#a8f3dd" />
        <stop offset="0.55" stopColor="#4fbf9f" />
        <stop offset="1" stopColor="#2a8670" />
      </radialGradient>
      <radialGradient id="hel-pat-boss" cx="0.35" cy="0.3" r="0.9">
        <stop offset="0" stopColor="#d3fff0" />
        <stop offset="1" stopColor="#3aa688" />
      </radialGradient>
      <radialGradient id="hel-sun" cx="0.42" cy="0.38" r="0.75">
        <stop offset="0" stopColor="#fff6cc" />
        <stop offset="0.5" stopColor="#ffd25e" />
        <stop offset="1" stopColor="#ffa91c" />
      </radialGradient>
      <radialGradient id="hel-halo" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#ffc64a" stopOpacity="0.6" />
        <stop offset="0.55" stopColor="#ffc64a" stopOpacity="0.16" />
        <stop offset="1" stopColor="#ffc64a" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="hel-shard" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#b57a34" />
        <stop offset="1" stopColor="#4d2f12" />
      </linearGradient>
    </defs>
  </svg>
);

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          {gradients}
          <a href="#main" className="skip">Skip to content</a>
          <Header />
          <main id="main">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
