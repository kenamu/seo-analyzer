import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
const supabaseOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://*.supabase.co";

// Static, request-independent CSP. Deliberately not nonce-based: Phase 1's
// security bar is "basic" hardening, and a nonce-based policy would require
// threading a per-request nonce through every Server Component that renders
// inline styles/scripts, which is out of scope here.
const CONTENT_SECURITY_POLICY = [
  `default-src 'self'`,
  // Turbopack/webpack dev HMR relies on eval(); disallow it in production.
  `script-src 'self'${isDev ? " 'unsafe-eval'" : ""} 'unsafe-inline'`,
  `style-src 'self' 'unsafe-inline'`,
  `img-src 'self' data:`,
  `font-src 'self' data:`,
  `connect-src 'self' ${supabaseOrigin}`,
  `frame-ancestors 'none'`,
  `form-action 'self'`,
  `base-uri 'self'`,
]
  .join("; ")
  .concat(";");

const nextConfig: NextConfig = {
  // Playwright supplies a per-run directory so a developer's `.next/dev` lock
  // and cache can never be reused by or block the managed E2E server.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  devIndicators: process.env.E2E_TEST_MODE === "1" ? false : undefined,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
