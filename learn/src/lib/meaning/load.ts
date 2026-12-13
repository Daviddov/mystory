/**
 * The prebuilt meaning artifacts, read from ./data. Written by
 * scripts/build-meanings.ts (`npm run meanings:build`).
 *
 * SERVER ONLY (Node), for the reasons at the top of src/lib/vocab/load.ts,
 * which this file copies: read with `node:fs` through `artifactPath` rather
 * than a URL object, memoized per language, and `import ... from "./data/x.json"`
 * deliberately not used so the compiler never materializes a literal type for
 * ~800 entries.
 *
 * A MISSING ARTIFACT IS NOT FATAL HERE, and that is the one deliberate
 * difference from the vocab and gloss loaders. Those throw, because a missing
 * index means a reading view that cannot rank a book. This one returns
 * `undefined`, because a missing meaning file means "no lessons yet" — a
 * screen that already exists and already says so in the learner's language.
 * Shipping the app without it must degrade, not crash.
 */
import "server-only";
import { readFileSync } from "node:fs";
import { artifactPath } from "@learn/lib/artifact-path";
import type { LanguageCode } from "@learn/lib/lang";

import type { MeaningFile } from "./types";

const cache = new Map<LanguageCode, MeaningFile | null>();

export function meaningFile(language: LanguageCode): MeaningFile | undefined {
  const cached = cache.get(language);
  if (cached !== undefined) return cached ?? undefined;

  const path = artifactPath(
    import.meta.url,
    `./data/${language}.json`,
    `learn/src/lib/meaning/data/${language}.json`,
  );

  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    // Named once, at the level that can act on it, and then remembered so a
    // page render does not log the same line on every request.
    console.warn(
      `[meaning] no artifact for ${language} at ${path} — run \`npm run meanings:build\`.`,
    );
    cache.set(language, null);
    return undefined;
  }

  // Asserted from `unknown` at the boundary rather than inferred: the shape is
  // guaranteed where it is written, by a value already typed as MeaningFile.
  const parsed: unknown = JSON.parse(text);
  const value = parsed as MeaningFile;
  cache.set(language, value);
  return value;
}
