import type { NextConfig } from "next";
import path from "node:path";
import createNextIntlPlugin from "next-intl/plugin";
import { MAX_BACKUP_UPLOAD_MB } from "./src/lib/backup-limits";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// HSTS only makes sense behind a TLS-terminating remote tunnel. On loopback it would pin
// http://127.0.0.1 for a year in browsers that never serve Penny over TLS.
const REMOTE_TLS =
  process.env.PENNY_REMOTE_ACCESS === "named" || process.env.PENNY_REMOTE_ACCESS === "quick";

const SECURITY_HEADERS = [
  // Block embedding in iframes from other origins.
  { key: "X-Frame-Options", value: "DENY" },
  // Stop the browser from MIME-sniffing responses.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Never tell a clicked-through site which local page (and its query) you came from.
  { key: "Referrer-Policy", value: "no-referrer" },
  // Lock down browser capabilities this app never needs.
  {
    key: "Permissions-Policy",
    value:
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), hid=(), bluetooth=(), midi=(), display-capture=(), browsing-topics=(), interest-cohort=()",
  },
  // Isolate the window from cross-origin popups and refuse to serve our responses into other sites.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  ...(REMOTE_TLS
    ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
    : []),
];

const nextConfig: NextConfig = {
  // The desktop build (npm run desktop:build) ships a self-contained server.
  output: process.env.PENNY_STANDALONE ? "standalone" : undefined,
  // Do not advertise the framework in every response (ZAP 10037).
  poweredByHeader: false,
  // Never trace user data or repo-only folders into the standalone build (it is shipped inside the installer).
  outputFileTracingExcludes: {
    "*": ["data/**", "reports/**", "research_notes/**", "docs/**", "tests/**", "e2e/**", "scripts/**", "desktop/**", "dist-desktop/**", ".claude/**", "*.md", "Dockerfile", "docker-compose.yml", "*.bat", "*.ps1", "*.tsbuildinfo"],
  },
  transpilePackages: ["@penny/core", "@penny/db", "@penny/contracts", "@penny/design"],
  serverExternalPackages: ["better-sqlite3", "pg", "pg-boss", "israeli-bank-scrapers", "@sergienko4/israeli-bank-scrapers", "israeli-pension-scrapers", "puppeteer", "puppeteer-extra", "puppeteer-extra-plugin-stealth"],
  devIndicators: false,
  experimental: {
    // The proxy buffers each request body. Share one limit with src/proxy.ts and both restore
    // routes so a large backup reaches the route that enforces it instead of being cut off early.
    proxyClientMaxBodySize: `${MAX_BACKUP_UPLOAD_MB}mb`,
  },
  turbopack: {
    // Include shared worktree dependencies on the host and use /app inside Docker.
    root: path.resolve(require.resolve("next/package.json"), "../../.."),
    // These paths intentionally touch runtime files (data folders, the user's CLI binary, a
    // downloaded statement). Turbopack cannot know the paths statically and warns that it traced
    // the whole project; the warning is acknowledged here instead of hiding a real module issue.
    ignoreIssue: [
      {
        path: "**/src/app/api/data/wipe/route.ts",
        title: "Dynamic filesystem access causes tracing of the whole project",
      },
      {
        path: "**/src/server/ai/cli-agent.ts",
        title: "Dynamic filesystem access causes tracing of the whole project",
      },
      {
        path: "**/src/server/ai/ollama-manager.ts",
        title: "Dynamic filesystem access causes tracing of the whole project",
      },
      {
        path: "**/src/server/lib/folder-import.ts",
        title: "Dynamic filesystem access causes tracing of the whole project",
      },
      {
        path: "**/src/server/pension/custom-scrapers.ts",
        title: "Dynamic filesystem access causes tracing of the whole project",
      },
    ],
  },
  async redirects() {
    // Old hubs that became one page. A bookmarked /welcome opens the household step, not a survey
    // that no longer exists; the other aliases keep every pre-v1.2 link working.
    return [
      { source: "/settings/bank", destination: "/settings/connections", permanent: false },
      {
        source: "/settings/aggregators",
        destination: "/settings/connections?tab=add",
        permanent: false,
      },
      { source: "/welcome", destination: "/setup?step=profile", permanent: false },
      { source: "/subscriptions", destination: "/recurring", permanent: false },
      { source: "/insights", destination: "/overview?tab=ahead", permanent: false },
      { source: "/rules", destination: "/settings/rules", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: SECURITY_HEADERS,
      },
      {
        // API answers carry household data and must never land in a shared or disk cache.
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        // Browsers must always re-check the worker so updates ship immediately.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
