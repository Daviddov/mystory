/**
 * The shape of one language's curated seed lists. Declared once, here, so the
 * three seed files cannot drift apart.
 */
import type { ThemeId } from "../types";

/** A language's curated lists, one per theme. `core` is not here: it is built
 *  from frequency. A theme with no entry gets no group in that language. */
export interface SeedSet {
  /** The theme names in this language, for a UI the learner reads. */
  nativeNames: Partial<Record<ThemeId, string>>;
  words: Partial<Record<ThemeId, readonly string[]>>;
  /**
   * Words the frequency-derived `core` group must never teach, and that a seed
   * list may not smuggle in either: proper names that are spread widely enough
   * to survive the book-spread guard, and artifacts of the tokenizer. Entirely
   * hand-written, and a patch rather than a method — see the note on
   * `coreWords` in ../build.
   */
  exclude?: readonly string[];
}
