/**
 * The prebuilt gloss tables, read from ./data. Emitted by scripts/build-gloss.ts.
 *
 * SERVER ONLY (Node), for the reasons spelled out at the top of
 * src/lib/vocab/load.ts, which this file deliberately copies line for line:
 * the artifacts are read with `node:fs`, through `artifactPath` rather than a
 * URL object, and memoized. Read that file's header before changing anything
 * here — in particular the note on why `import table from "./data/he-ar.json"`
 * is not used. The two tables are ~480 KB and ~540 KB, and
 * `resolveJsonModule` would make the compiler materialize a literal type for
 * every one of the ~4,000 entries in each.
 *
 * Loaded per pair and lazily, so a learner whose help language is Arabic never
 * pays for the English table.
 */
import { readFileSync } from "node:fs";
import { artifactPath } from "@learn/lib/artifact-path";

import type { GlossTable } from "./score";

/** The tables scripts/build-gloss.ts emits, as `<from>-<to>`. */
export const PAIRS = ["he-ar", "he-en"] as const;

export type GlossPair = (typeof PAIRS)[number];

export function isGlossPair(value: string): value is GlossPair {
  return (PAIRS as readonly string[]).includes(value);
}

const cache = new Map<GlossPair, GlossTable>();

/**
 * One table off disk, memoized. Throws with the build command in the message
 * if the artifact is missing, which is what src/lib/vocab/load.ts does: a
 * missing index is a deployment fault, not a runtime condition to branch on.
 */
export function table(pair: GlossPair): GlossTable {
  const loaded = cache.get(pair);
  if (loaded) return loaded;

  // artifactPath keeps every object away from node:fs and node:url; see its
  // header for why a real URL is rejected under Turbopack.
  const path = artifactPath(
    import.meta.url,
    `./data/${pair}.json`,
    `learn/src/lib/gloss/data/${pair}.json`,
  );

  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (cause) {
    throw new Error(
      `gloss table missing: ${path} — run \`npm run gloss:build\``,
      { cause },
    );
  }

  // The shape is guaranteed where it is written: scripts/build-gloss.ts
  // serializes a value already typed as GlossTable. Asserted from `unknown` at
  // the boundary rather than inferred, so no `any` enters the module.
  const parsed: unknown = JSON.parse(text);
  const value = parsed as GlossTable;
  cache.set(pair, value);
  return value;
}
