import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const isDev = process.env.NODE_ENV === "development";

// ADR 0015: no nonces without a proxy, so inline scripts stay allowed. React needs eval in dev only.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // `route.e2e.ts` becomes a route only in the build the journeys run on (ADR 0024).
  pageExtensions: ["tsx", "ts", ...(process.env.E2E === "1" ? ["e2e.ts"] : [])],
  poweredByHeader: false,
  agentRules: false, // the root CLAUDE.md is the only agent file (ADR 0022)
  transpilePackages: ["@jobdash/core", "@jobdash/db"],
  // The CV's PDF: its layout engine is WebAssembly, which the policy above blocks (ADR 0026).
  turbopack: { resolveAlias: { "yoga-layout/load": "./vendor/yoga/load.js" } },
  headers: () =>
    Promise.resolve([
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
          },
          { key: "X-Robots-Tag", value: "noindex" },
        ],
      },
    ]),
};

export default createNextIntlPlugin()(nextConfig);

if (isDev) void initOpenNextCloudflareForDev({ persist: { path: "../../.wrangler/state/v3" } });
