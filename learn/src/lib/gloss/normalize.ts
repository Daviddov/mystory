/**
 * Getting both sides of an aligned pair down to comparable forms.
 *
 * WHY THIS IS NOT src/lib/vocab's job. src/lib/vocab normalizes Hebrew, and
 * only Hebrew: `tokenize` keeps runs of U+05D0..U+05EA and `normalizeWith`
 * hardcodes the Hebrew prefix list. The target side of a gloss is Arabic or
 * English, so this file supplies the other half. It re-declares none of it:
 *  - the word pattern, the mark range and the prefix list come from
 *    @/lib/lang, which exists for exactly this;
 *  - the guard constants come from @/lib/vocab/prefix, so Arabic is stripped
 *    under the same rules as Hebrew rather than under new ones.
 *
 * HEBREW GOES THROUGH src/lib/vocab UNCHANGED, and that is not a style
 * preference. The key of a gloss entry has to be the same string the learner's
 * row in `learner_words` holds, or a lemma the knowledge module knows cannot
 * be looked up. So the Hebrew side uses vocab's `tokenize` — welded maqaf
 * pairs, stray one-letter fragments and all — rather than the registry's
 * `he.word` pattern, which splits slightly differently. The two disagree on
 * enough forms to matter. If vocab's tokenizer changes, this module's keys
 * change with it, which is the correct coupling.
 *
 * ARABIC IS FOLDED BEFORE IT IS STRIPPED. Three families of spelling variation
 * in this corpus are not meaningful and all three would otherwise split one
 * word into several entries:
 *  - tashkīl, the dagger alif and tatweel. The registry's `ar.marks` covers
 *    them. The corpus is inconsistently vocalized — StoryWeaver imports are
 *    fully pointed, others are bare — so this is the big one.
 *  - hamza carriers on alif: أ إ آ ٱ all fold to ا.
 *  - alif maqṣūra ى folds to ي, and tāʾ marbūṭa ة folds to ه.
 * The last two are standard Arabic information-retrieval folding. Like the
 * Hebrew prefix heuristic they are wrong in individual cases, so per rule 2 of
 * docs/ARCHITECTURE.md a folded form is never what the learner sees:
 * `GlossCandidate.display` carries the real spelling and the folded form is
 * only ever a key.
 *
 * ENGLISH IS LOWERCASED AND NOTHING ELSE. The registry's note applies: English
 * glues nothing to the front of a word and the corpus has 4,961 distinct forms
 * in all, so there is nothing a stemmer would buy that it would not also cost
 * in wrong merges.
 *
 * Pure — no disk, no artifact, no `server-only`. scripts/build-gloss.ts calls
 * these with the frequency table it has just counted, exactly as
 * scripts/build-vocab.ts calls `normalizeWith`. The runtime key function, which
 * needs the prebuilt frequency table and therefore `node:fs`, is `glossKey` in
 * ./index.ts; keeping it out of here is what lets the build script and the
 * tests import this file at all.
 */

import { type LanguageCode, rulesFor } from "@learn/lib/lang";
import {
  type FrequencyTable,
  MAX_PASSES,
  MIN_REMAINDER_COUNT,
  MIN_REMAINDER_LENGTH,
  MIN_REMAINDER_SHARE,
  normalizeWith as normalizeHebrewWith,
} from "@learn/lib/vocab/prefix";
import { tokenize as tokenizeHebrew } from "@learn/lib/vocab/tokenize";

export type { FrequencyTable } from "@learn/lib/vocab/prefix";

/** Hamza carriers and the two folded letters. Keyed by the character folded. */
const ARABIC_FOLD: Readonly<Record<string, string>> = {
  "أ": "ا", // أ alif with hamza above
  "إ": "ا", // إ alif with hamza below
  "آ": "ا", // آ alif with madda
  "ٱ": "ا", // ٱ alif wasla
  "ى": "ي", // ى alif maqsura
  "ة": "ه", // ة ta marbuta
};

const ARABIC_FOLDABLE = /[أإآٱىة]/g;

/**
 * Marks dropped and, for Arabic, orthography folded. Does not strip prefixes:
 * this is the form a surface spelling has to reduce to before it can be
 * compared with a normalized key.
 */
export function fold(word: string, language: LanguageCode): string {
  const rules = rulesFor(language);
  const bare = rules.marks ? word.replace(rules.marks, "") : word;
  if (language === "en") return bare.toLowerCase();
  if (language !== "ar") return bare;
  return bare.replace(ARABIC_FOLDABLE, (char) => ARABIC_FOLD[char] ?? char);
}

/**
 * The generic form of src/lib/vocab/prefix's heuristic: strip an attachable
 * prefix for as long as what is left behind is itself a frequent word of the
 * corpus. Same four guards, same pass limit, different prefix list.
 *
 * Kept generic rather than folded into vocab/prefix.ts because that file is
 * not this module's to edit — see the report.
 */
export function stripPrefixes(
  word: string,
  prefixes: readonly string[],
  freq: FrequencyTable,
): string {
  let current = word;

  for (let pass = 0; pass < MAX_PASSES; pass++) {
    let stripped = false;

    for (const prefix of prefixes) {
      if (!current.startsWith(prefix)) continue;

      const remainder = current.slice(prefix.length);
      if (remainder.length < MIN_REMAINDER_LENGTH) continue;

      const remainderCount = freq[remainder] ?? 0;
      if (remainderCount < MIN_REMAINDER_COUNT) continue;
      if (remainderCount < (freq[current] ?? 0) * MIN_REMAINDER_SHARE) continue;

      current = remainder;
      stripped = true;
      break;
    }

    if (!stripped) break;
  }

  return current;
}

/** Prefixes longest-first, which is the order the heuristic has to try them in. */
export function prefixesFor(language: LanguageCode): readonly string[] {
  return [...rulesFor(language).prefixes].sort((a, b) => b.length - a.length);
}

/**
 * The words of a string, for counting. Hebrew goes through src/lib/vocab so
 * its tokens are the ones the corpus index was built from; the others use the
 * registry's own pattern. Marks are kept here — the caller folds — because the
 * commonest surface spelling is what `GlossCandidate.display` needs.
 */
export function surfaceTokens(text: string, language: LanguageCode): string[] {
  if (!text) return [];
  if (language === "he") return tokenizeHebrew(text);
  return text.match(rulesFor(language).word) ?? [];
}

/**
 * A surface spelling reduced to the key it is counted under: folded, then
 * prefix-stripped against `freq`.
 *
 * `freq` must be a table of FOLDED forms for this language, counted over the
 * same corpus. scripts/build-gloss.ts builds one per side.
 */
export function glossKeyWith(
  word: string,
  language: LanguageCode,
  freq: FrequencyTable,
): string {
  const bare = fold(word, language);
  if (language === "he") return normalizeHebrewWith(bare, freq);
  const prefixes = prefixesFor(language);
  if (prefixes.length === 0) return bare;
  return stripPrefixes(bare, prefixes, freq);
}
