/** robots.txt: every user-agent group carries the private paths and the Content Signals. */
import { resolveRobots } from "next/dist/build/webpack/loaders/metadata/resolve-route-data";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LIBRARY_QUERY_KEYS } from "../proxy";
import robots from "./robots";

afterEach(() => {
  vi.unstubAllEnvs();
});

/** Splits the rendered file into its blank-line separated groups. */
function groups(text: string): string[] {
  return text.trim().split(/\n\s*\n/);
}

describe("robots.txt", () => {
  it("sends the Content Signal and the private paths in every user-agent group", () => {
    const text = resolveRobots(robots());
    const agentGroups = groups(text).filter((g) => g.startsWith("User-Agent:"));
    expect(agentGroups).toHaveLength(2);
    for (const group of agentGroups) {
      expect(group).toContain("Content-Signal: search=yes, ai-input=yes, ai-train=no");
      expect(group).toContain("Disallow: /api/");
      expect(group).toContain("Disallow: /share/");
      // The query-string listings are the uncached dynamic twin; see robots.ts.
      expect(group).toContain("Disallow: /*?*sort=");
      expect(group).toContain("Disallow: /*?*page=");
    }
    expect(agentGroups[0]).toMatch(/^User-Agent: \*$/m);
    expect(agentGroups[1]).toMatch(/^User-Agent: Claude-SearchBot$/m);
  });

  it("closes every library query key that forces a dynamic render", () => {
    const text = resolveRobots(robots());
    for (const key of LIBRARY_QUERY_KEYS) {
      expect(text).toContain(`Disallow: /*?*${key}=`);
    }
  });

  it("leaves the listings and the books themselves crawlable", () => {
    const text = resolveRobots(robots());
    expect(text).not.toContain("Disallow: /books");
    expect(text).not.toContain("Disallow: /book/");
    expect(text).not.toContain("Disallow: /en");
  });

  it("points Host and Sitemap at the configured site", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://example.org/");
    const text = resolveRobots(robots());
    expect(text).toContain("Host: https://example.org\n");
    expect(text).toContain("Sitemap: https://example.org/sitemap.xml\n");
  });
});
