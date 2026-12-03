import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: { root: import.meta.dirname },
  // The social card routes read font files from disk at request time.
  outputFileTracingIncludes: {
    "/**/opengraph-image": ["./node_modules/@fontsource/big-shoulders-display/files/*latin-800-normal.woff"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Wallet actions must never be clickable from inside someone else's frame.
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
