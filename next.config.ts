import type { NextConfig } from "next";

/**
 * Prebuilt JSON the learn section (src/app/learn, code in learn/src) reads from
 * disk at runtime through `artifactPath` (learn/src/lib/artifact-path.ts).
 * Output tracing cannot see those reads, so a standalone build must be told to
 * ship the files, or the first lookup throws in production.
 */
const LEARN_ARTIFACTS = [
  "./learn/src/lib/vocab/data/*.json",
  "./learn/src/lib/groups/data/*.json",
  "./learn/src/lib/gloss/data/*.json",
  "./learn/src/lib/meaning/data/*.json",
  "./learn/src/lib/pronounce/data/*.json",
  "./learn/src/lib/stories/data/*.json",
  "./learn/src/lib/word-gloss/data/*.json",
  // The reviewed spoken-Levantine overlay; its absence would be silent.
  "./learn/data/spoken-overlay.json",
];

const nextConfig: NextConfig = {
  // Self-contained server in .next/standalone (server.js plus only the traced
  // node_modules) for the Docker image (Dockerfile, docs/deploy-cloud-run.md).
  // Vercel builds with its own adapter and is not affected.
  output: "standalone",
  // Cache Components (and Partial Prefetching, which depends on it) are
  // deliberately OFF: pages read live data from the repository and the session
  // cookie on every request, and the classic model keeps that simple
  // (`export const dynamic = "force-dynamic"` where needed).
  cacheComponents: false,
  // Native / worker-based packages must be loaded from node_modules at runtime.
  // (pdfjs-dist runs only in the browser, in the import studio, so it is bundled normally.)
  serverExternalPackages: ["sharp"],
  // The PDF route reads these font files from node_modules at runtime; a traced
  // (serverless) deployment must be told to ship them.
  outputFileTracingIncludes: {
    "/learn": LEARN_ARTIFACTS,
    "/learn/**": LEARN_ARTIFACTS,
    "/api/pdf/[slug]": [
      "./node_modules/@fontsource/frank-ruhl-libre/files/frank-ruhl-libre-{hebrew,latin}-{400,700}-normal.woff",
    ],
  },
  async headers() {
    return [
      {
        // The service worker must never be served stale, or an old worker keeps running.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
  experimental: {
    serverActions: {
      // Uploads (images, audio, zip packages) go through Server Actions and Route Handlers.
      bodySizeLimit: "50mb",
    },
    // src/proxy.ts runs in front of every /api route, and Next.js buffers a
    // request body for the proxy only up to this size (default 10MB): anything
    // longer reaches the route handler silently cut off. It must stay above the
    // largest upload a route accepts: IMPORT_LIMITS.pagesRequestBytes (80MB) in
    // src/lib/importers/limits.ts. A test (src/lib/limits.test.ts) compares the two.
    proxyClientMaxBodySize: "85mb",
  },
  turbopack: {
    // A lockfile in a parent folder must not be mistaken for the workspace root.
    root: __dirname,
    rules: {
      "*.css": {
        // Not CSS modules (the learn section's *.module.css): `as: "*.css"`
        // would turn them into plain global CSS and their class names would
        // no longer resolve.
        condition: { not: { path: /\.module\.css$/ } },
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
