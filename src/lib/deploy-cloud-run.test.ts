/**
 * Self-hosting (Google Cloud Run) prerequisites; see docs/deploy-cloud-run.md.
 * The Docker image runs the standalone server, and Vercel's analytics only
 * exist on Vercel (elsewhere they request /_vercel/insights/* and get 404).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { isValidElement, type ReactElement } from "react";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { afterEach, describe, expect, it, vi } from "vitest";
import nextConfig from "../../next.config";
import { VercelInsights } from "@/components/analytics/VercelInsights";

describe("next.config for a Docker image", () => {
  it("builds the standalone server (.next/standalone/server.js)", () => {
    expect(nextConfig.output).toBe("standalone");
  });

  it("keeps the PDF fonts and sharp in the server output", () => {
    expect(nextConfig.serverExternalPackages).toContain("sharp");
    expect(nextConfig.outputFileTracingIncludes?.["/api/pdf/[slug]"]?.join(" ")).toContain("frank-ruhl-libre");
  });
});

/** The text of one `FROM ... AS <name>` stage of the Dockerfile. */
function dockerStage(dockerfile: string, name: string): string {
  const stages = dockerfile.split(/^FROM\s+/m).slice(1);
  const stage = stages.find((s) => new RegExp(`^\\S+\\s+AS\\s+${name}\\b`, "i").test(s));
  if (!stage) throw new Error(`Dockerfile has no stage named ${name}`);
  return stage;
}

/** Names set by ENV instructions in a stage (`ENV A=x \ B=y`). */
function envNames(stage: string): string[] {
  const names: string[] = [];
  const envBlocks = stage.match(/^ENV\s+(?:.*\\\r?\n)*.*$/gm) ?? [];
  for (const block of envBlocks) {
    for (const m of block.matchAll(/([A-Z_][A-Z0-9_]*)=/g)) names.push(m[1]);
  }
  return names;
}

describe("Dockerfile public settings at build time and at runtime", () => {
  const dockerfile = readFileSync(path.resolve(process.cwd(), "Dockerfile"), "utf8");
  const isPublic = (name: string) => name.startsWith("NEXT_PUBLIC_") || name.endsWith("_SITE_VERIFICATION");

  it("the runner stage carries every public setting the builder stage sets", () => {
    const builderPublic = envNames(dockerStage(dockerfile, "builder")).filter(isPublic);
    expect(builderPublic).toContain("NEXT_PUBLIC_SUPABASE_URL");
    expect(builderPublic).toContain("GOOGLE_SITE_VERIFICATION");
    const runnerEnv = envNames(dockerStage(dockerfile, "runner"));
    expect(builderPublic.filter((name) => !runnerEnv.includes(name))).toEqual([]);
  });

  it("the runner stage declares an ARG for every public ENV it sets (else the value is empty)", () => {
    const runner = dockerStage(dockerfile, "runner");
    const runnerPublic = envNames(runner).filter(isPublic);
    expect(runnerPublic).toContain("NEXT_PUBLIC_SITE_URL");
    const runnerArgs = [...runner.matchAll(/^ARG\s+([A-Z_][A-Z0-9_]*)/gm)].map((m) => m[1]);
    expect(runnerPublic.filter((name) => !runnerArgs.includes(name))).toEqual([]);
  });

  it("passes NEXT_SERVER_ACTIONS_ENCRYPTION_KEY only as a BuildKit secret, never as ARG or ENV", () => {
    expect(dockerfile).toContain("--mount=type=secret,id=server_actions_encryption_key");
    expect(dockerfile).not.toMatch(/^\s*(?:ARG|ENV)\s+[^#\n]*NEXT_SERVER_ACTIONS_ENCRYPTION_KEY/m);
  });
});

describe("cloudbuild.yaml example in the deploy guide", () => {
  const doc = readFileSync(path.resolve(process.cwd(), "docs/deploy-cloud-run.md"), "utf8");

  it("enables dynamic substitutions (a user substitution uses ${PROJECT_ID})", () => {
    expect(doc).toMatch(/options:\s*\n(?:\s+.*\n)*?\s+dynamicSubstitutions:\s*true/);
  });

  it("leaves _SITE_URL empty, so a forgotten value fails the build instead of using a made-up domain", () => {
    const match = doc.match(/^\s+_SITE_URL:\s*(.*)$/m);
    expect(match).not.toBeNull();
    expect(match![1].trim()).toBe('""');
  });
});

describe("Vercel analytics only on Vercel", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("renders nothing off Vercel (Cloud Run, local)", () => {
    vi.stubEnv("VERCEL", "");
    expect(VercelInsights()).toBeNull();
  });

  it("renders Analytics and Speed Insights on Vercel", () => {
    vi.stubEnv("VERCEL", "1");
    const element = VercelInsights();
    expect(isValidElement(element)).toBe(true);
    const children = (element as ReactElement<{ children: ReactElement[] }>).props.children;
    expect(children.map((child) => child.type)).toEqual([Analytics, SpeedInsights]);
  });

  it("is what the root layout renders, instead of the bare components", () => {
    const layout = readFileSync(path.resolve(process.cwd(), "src/app/layout.tsx"), "utf8");
    expect(layout).toContain("<VercelInsights />");
    expect(layout).not.toMatch(/<Analytics\s*\/>|<SpeedInsights\s*\/>/);
  });
});
