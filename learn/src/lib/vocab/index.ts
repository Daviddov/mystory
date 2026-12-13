/**
 * PUBLIC API of the vocab module. The owner of src/lib/vocab implements these;
 * everyone else imports only what is listed here. Signatures are fixed — if one
 * is wrong, report it, do not change it silently.
 *
 * SERVER ONLY, except `tokenize`, which is pure. Everything else here reaches
 * the ~1.9 MB prebuilt index in ./data through ./load, which reads it with
 * `node:fs` — so call these from a server component, a server action or a
 * script, and pass the result to the client. Run `npm run vocab:build` to
 * produce the index.
 */
import type { BookVocab, Lemma, VocabEntry } from "@learn/lib/types";

import { booksById, lemmas, topByFrequency } from "./load";

/** Hebrew words of a string, nikud stripped. Punctuation and Latin dropped. */
export { tokenize } from "./tokenize";

/**
 * Strips attachable prefixes (ו ה ב ל כ מ ש and common pairs) while the
 * remainder is itself a frequent corpus word. Heuristic, not morphology.
 */
export { normalize } from "./normalize";

/** The frequency-ranked corpus list, most frequent first. */
export function starterList(): VocabEntry[] {
  // Copied, so a caller cannot reorder or truncate the memoized index.
  return [...lemmas()];
}

/** The first `n` lemmas of the corpus by frequency. */
export function topLemmas(n: number): Set<Lemma> {
  return topByFrequency(n);
}

/** Precomputed per-book lemma index, built by scripts/build-vocab.ts. */
export function bookVocab(bookId: string): BookVocab | undefined {
  return booksById().get(bookId);
}
