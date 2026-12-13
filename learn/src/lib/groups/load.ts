/**
 * The prebuilt thematic groups, read from ./data. Emitted by
 * scripts/build-groups.ts (`npm run groups:build`).
 *
 * SERVER ONLY (Node), and for exactly the reasons set out at the top of
 * src/lib/vocab/load.ts — that file is the pattern this one follows, down to
 * `artifactPath`:
 *
 *  - the artifacts are read with `node:fs`, which has no meaning in a browser;
 *  - they are read through `artifactPath`, never through a `new URL(...)`,
 *    because Node checks `instanceof URL` and a bundler's `URL` comes from a
 *    different realm, so under Turbopack a genuine URL object fails the check
 *    with "The 'path' argument must be of type string or an instance of URL.
 *    Received an instance of URL". See src/lib/artifact-path.ts;
 *  - they are not `import`ed as JSON modules, because `resolveJsonModule`
 *    makes the compiler materialize a literal type for the whole file. The
 *    three group artifacts are small next to the vocab index, but the same
 *    rule applies and there is no reason to pay anything for nothing.
 *
 * The groups are per-language and loaded lazily, one language at a time, so a
 * Hebrew learner never reads the Arabic file.
 *
 * NOT EVERYTHING HERE IS SERVER ONLY. ../function-words and ../themes are pure
 * TypeScript with no corpus behind them; import those two directly from a
 * client component. It is only the word lists that come off disk.
 */
import "server-only";
import { readFileSync } from "node:fs";

import { artifactPath } from "@learn/lib/artifact-path";
import type { LanguageCode } from "@learn/lib/lang";

import type { GroupsFile } from "./types";

const cache = new Map<LanguageCode, GroupsFile>();

/**
 * One language's artifact. The shape is guaranteed where it is written —
 * scripts/build-groups.ts serializes a value already typed as `GroupsFile` —
 * so this asserts it from `unknown` at the boundary rather than inferring it.
 * No `any` enters the module.
 */
export function groupsFile(language: LanguageCode): GroupsFile {
  const hit = cache.get(language);
  if (hit) return hit;

  const name = `${language}.json`;
  const path = artifactPath(import.meta.url, `./data/${name}`, `learn/src/lib/groups/data/${name}`);
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (cause) {
    throw new Error(
      `word groups missing for ${language}: ${path} — run \`npm run groups:build\``,
      { cause },
    );
  }
  const parsed: unknown = JSON.parse(text);
  const file = parsed as GroupsFile;
  cache.set(language, file);
  return file;
}
