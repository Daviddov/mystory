/**
 * The prebuilt story-page index, read from ./data. Emitted by
 * scripts/build-stories.ts.
 *
 * SERVER ONLY (Node), for exactly the reasons set out at the top of
 * src/lib/groups/load.ts, which is the pattern this file follows line for line:
 *
 *  - the artifacts are read with `node:fs`, which has no meaning in a browser;
 *  - they go through `artifactPath`, never through `new URL(...)`, because
 *    Node checks `instanceof URL` and a bundler's `URL` comes from another
 *    realm, so under Turbopack a genuine URL object fails that check. See
 *    src/lib/artifact-path.ts;
 *  - they are not `import`ed as JSON modules: `resolveJsonModule` would make
 *    the compiler materialize a literal type for every page of every lesson,
 *    and these are the largest artifacts in the project.
 *
 * One language at a time, memoized, so a Hebrew learner never reads the Arabic
 * file.
 *
 * NOT EVERYTHING IN THIS FOLDER IS SERVER ONLY. ../stories/match and
 * ../stories/rank are pure TypeScript with no corpus behind them and no
 * `server-only` import, which is what lets scripts/build-stories.ts use them
 * under tsx and what lets them be tested. Only this file and ./index touch
 * disk.
 */
import "server-only";
import { readFileSync } from "node:fs";

import { artifactPath } from "@learn/lib/artifact-path";
import type { LanguageCode } from "@learn/lib/lang";

import type { StoriesFile } from "./types";

const cache = new Map<LanguageCode, StoriesFile>();

/**
 * One language's artifact. The shape is guaranteed where it is written —
 * scripts/build-stories.ts serializes a value already typed as `StoriesFile` —
 * so this asserts it from `unknown` at the boundary rather than inferring it.
 * No `any` enters the module.
 */
export function storiesFile(language: LanguageCode): StoriesFile {
  const hit = cache.get(language);
  if (hit) return hit;

  const name = `${language}.json`;
  const path = artifactPath(import.meta.url, `./data/${name}`, `learn/src/lib/stories/data/${name}`);
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (cause) {
    throw new Error(
      `story pages missing for ${language}: ${path} — run ` +
        `\`tsx scripts/build-stories.ts ${language}\` with MYSTORY_DATA_DIR set`,
      { cause },
    );
  }
  const parsed: unknown = JSON.parse(text);
  const file = parsed as StoriesFile;
  cache.set(language, file);
  return file;
}
