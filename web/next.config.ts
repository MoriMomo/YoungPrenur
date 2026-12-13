import type { NextConfig } from "next";

if (process.env.VERCEL_ENV === "production") {
  const apiOrigin = URL.parse(process.env.NEXT_PUBLIC_API_URL || "");
  if (!apiOrigin || apiOrigin.protocol !== "https:" ||
      /^(localhost|127\.|0\.0\.0\.0$|\[::1\]$)/i.test(apiOrigin.hostname) ||
      apiOrigin.origin !== apiOrigin.href.replace(/\/$/, "")) {
    throw new Error("Set NEXT_PUBLIC_API_URL to the public HTTPS backend origin before deploying.");
  }
}

const supabaseOrigin = URL.parse(process.env.NEXT_PUBLIC_SUPABASE_URL || "")?.origin || "";
// Same fallback as src/lib/api/client.ts, so a build without the variable can still reach the local API.
const apiOrigin = URL.parse(process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000")?.origin || "";
const connectSources = ["'self'", supabaseOrigin, apiOrigin, "https://*.supabase.co"]
  .filter(Boolean)
  .join(" ");

const cspHeader = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src ${connectSources}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // Hosted on Vercel (server build); no static export or base path.
  productionBrowserSourceMaps: false,
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    agentUpgrade: "security",
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "Content-Security-Policy", value: cspHeader },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
