import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/config";

/**
 * The library is public. Personal areas, the tools for making books, share
 * links (private books) and the print and API routes stay out of search engines.
 */
const PRIVATE_PATHS = [
  "/api/",
  "/admin",
  "/studio",
  "/create",
  "/me",
  "/login",
  "/logout",
  "/share/",
  "/print/",
  "/offline",
  "/search",
];

/**
 * Search crawlers of AI assistants (answers that cite and link the source).
 * Named explicitly so a future blanket rule for AI training bots cannot shut
 * them out by accident.
 */
const AI_SEARCH_BOTS = ["OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Claude-SearchBot", "Claude-User"];

/**
 * Content Signals (contentsignals.org): appear in search and in AI answers that
 * cite the page, but no use of the stories for model training. Repeated in
 * every group, because a crawler reads only the group that matches it.
 */
const CONTENT_SIGNAL = { "Content-Signal": "search=yes, ai-input=yes, ai-train=no" };

/**
 * A listing with a filter, a sort or a page number is not the cached static
 * page: src/proxy.ts rewrites it to the dynamic twin in src/app/live, which is
 * force-dynamic and renders again on every request. Crawling the combinations
 * of these keys therefore costs one uncached render each, without end.
 *
 * The listings themselves stay open, and every book is listed in sitemap.xml,
 * so nothing becomes undiscoverable; only the query-string variants are closed.
 * Keep in step with LIBRARY_QUERY_KEYS in src/proxy.ts (robots.test.ts checks it).
 */
const LIBRARY_QUERY_KEYS = [
  "age", "category", "theme", "time", "tag", "q",
  "audio", "nikud", "anim", "read", "lang", "sort", "page",
];
const QUERY_PATHS = LIBRARY_QUERY_KEYS.map((key) => `/*?*${key}=`);

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: [...PRIVATE_PATHS, ...QUERY_PATHS], other: CONTENT_SIGNAL },
      { userAgent: AI_SEARCH_BOTS, allow: "/", disallow: [...PRIVATE_PATHS, ...QUERY_PATHS], other: CONTENT_SIGNAL },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
