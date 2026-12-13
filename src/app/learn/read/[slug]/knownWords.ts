import type { Book, Lemma } from "@learn/lib/types";
import { normalize, tokenize } from "@learn/lib/vocab";
import { splitDisplayWords, wordKey } from "@learn/components/reader/nikud";

/**
 * Projects the learner's known LEMMAS onto the spellings that actually appear
 * in one book, so the reading view can decide per word whether to keep its
 * nikud with a plain Set lookup.
 *
 * SERVER ONLY, and that is the point. `normalize` is heuristic and reads a
 * multi-megabyte frequency index from disk (src/lib/vocab/load.ts spells out
 * why it must not reach the browser), so the mapping happens here, once per
 * request, over the few hundred words of a picture book. The reader receives
 * the result and never touches the vocab module.
 *
 * A word counts as known only when every Hebrew run inside it is known: a
 * compound whose second half is new is not a word this learner can read
 * unpointed.
 */
export function knownBookWords(book: Book, known: ReadonlySet<Lemma>): string[] {
  const result = new Set<string>();
  if (known.size === 0) return [];
  for (const page of book.pages) {
    // Both texts are scanned: at `partial` the plain spellings are the ones
    // looked up, and on the fall-back-to-full path the pointed ones are.
    for (const source of [page.text, page.textNikud]) {
      if (!source) continue;
      for (const raw of splitDisplayWords(source)) {
        const key = wordKey(raw);
        if (key.length === 0 || result.has(key)) continue;
        const tokens = tokenize(key);
        if (tokens.length === 0) continue;
        if (tokens.every((token) => known.has(normalize(token)))) result.add(key);
      }
    }
  }
  return [...result];
}
