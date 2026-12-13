/**
 * The prebuilt corpus index, read from ./data. Emitted by scripts/build-vocab.ts.
 *
 * SERVER ONLY (Node). The three artifacts are ~1.9 MB and are read from disk
 * once, lazily, and memoized. Do not import this module, or anything that
 * re-exports it, from a client component: `node:fs` has no meaning in a browser
 * and the index has no business in a client bundle. Every caller today is a
 * server component, a server action or the offline build script. The reading
 * view projects lemmas onto spellings in src/app/read/[slug]/knownWords.ts on
 * the server and hands the client a plain Set, which is the pattern to copy.
 *
 * WHY NOT `import lemmas from "./data/lemmas.json"`. Because `resolveJsonModule`
 * makes the compiler materialize a literal type for the whole file. Measured on
 * this corpus with TypeScript 5.9, over a 1.7 s baseline:
 *
 *   surface-freq.json   297 KB   +0.1 s    +33 MB
 *   lemmas.json         567 KB   +0.9 s    +79 MB
 *   books.json          998 KB   +7.8 s   +427 MB
 *   ------------------------------------------------
 *   all three:   cold `tsc --noEmit` +8.6 s, ~660 MB peak
 *
 * books.json is almost all of it: its 505 per-book `lemmas` maps give every
 * entry a different literal type, and the resulting 505-way union is not even
 * assignable to `Record<Lemma, number>` without a double cast through
 * `unknown`. Reading the file costs the compiler nothing and types cleanly.
 *
 * DEPLOYMENT. These reads are resolved against this file's own URL, which
 * Next's output tracing understands, so the artifacts travel with a standalone
 * build. If a future build ever drops them, add src/lib/vocab/data to
 * `outputFileTracingIncludes` in next.config.ts — that file is not ours.
 */
import { readFileSync } from "node:fs";
import { artifactPath } from "@learn/lib/artifact-path";

import type { BookVocab, Lemma, VocabEntry } from "@learn/lib/types";

/**
 * Reads one artifact. The shape is guaranteed where it is written —
 * scripts/build-vocab.ts serializes values already typed as `VocabEntry[]` and
 * `BookVocab[]` — so this asserts it from `unknown` at the boundary rather than
 * inferring it. No `any` enters the module.
 */
function read<T>(name: string): T {
  // artifactPath keeps every object away from node:fs and node:url; see its
  // header for why a real URL is rejected under Turbopack.
  const path = artifactPath(import.meta.url, `./data/${name}`, `learn/src/lib/vocab/data/${name}`);
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (cause) {
    throw new Error(
      `vocab index missing: ${path} — run \`npm run vocab:build\``,
      { cause },
    );
  }
  const parsed: unknown = JSON.parse(text);
  return parsed as T;
}

function once<T>(load: () => T): () => T {
  let value: T;
  let loaded = false;
  return () => {
    if (!loaded) {
      value = load();
      loaded = true;
    }
    return value;
  };
}

/**
 * Surface-form counts over the whole corpus — the table the prefix heuristic
 * consults. NOT the lemma counts in lemmas.json: see the note at the top of
 * scripts/build-vocab.ts for why the difference matters.
 */
export const surfaceFrequencies = once(() =>
  read<Readonly<Record<string, number>>>("surface-freq.json"),
);

/** The frequency-ranked corpus list, most frequent first. */
export const lemmas = once(() =>
  read<readonly VocabEntry[]>("lemmas.json"),
);

/** Per-book lemma index, keyed by book id. */
export const booksById = once(() => {
  const byId = new Map<string, BookVocab>();
  for (const entry of read<readonly BookVocab[]>("books.json")) {
    byId.set(entry.bookId, entry);
  }
  return byId as ReadonlyMap<string, BookVocab>;
});

/** The first `n` lemmas by frequency. */
export function topByFrequency(n: number): Set<Lemma> {
  return new Set(
    lemmas()
      .slice(0, Math.max(0, n))
      .map((entry) => entry.lemma),
  );
}
