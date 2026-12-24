import type { NextConfig } from "next";

// Security headers on every response (see docs/SECURITY.md). The CSP here only covers what can't break Next's
// inline scripts: no framing, no plugins, no <base> tricks, forms post only to us.
const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "geolocation=(self), camera=(), microphone=(), payment=(), usb=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  async headers() {
    // Preview/beta deployments must never be indexed; production stays indexable.
    const preview = process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production";
    const headers = preview
      ? [...SECURITY_HEADERS, { key: "X-Robots-Tag", value: "noindex, nofollow" }]
      : SECURITY_HEADERS;
    return [{ source: "/(.*)", headers }];
  },
  // Short links people try: hellos live in Chats ("New hi"), events are a tab on Explore.
  async redirects() {
    return [
      { source: "/hellos", destination: "/chats", permanent: false },
      { source: "/events", destination: "/explore?tab=events", permanent: false },
    ];
  },
  cacheComponents: true,
  // Switching back to a screen seen in the last 2 minutes shows it instantly (no loading placeholder).
  // Actions (send, accept, answer…) still refresh at once, and chats update live.
  experimental: { staleTimes: { dynamic: 120 } },
  partialPrefetching: true,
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
