/**
 * Word-level matching, against the glossary API that does not exist yet.
 *
 * `glossOf(word, from, to)` is injected — this module never imports
 * `src/lib/gloss`, never reaches into its internals and never implements a
 * fallback. src/app/games/gloss.ts is the one place that knows whether the
 * module has landed; until it has, `buildMatchPairs` is simply never called
 * with a lookup and the card says plainly what it is waiting for.
 *
 * Two refusals, both of them the "never show a wrong answer as if it were
 * right" rule applied to a ranked list:
 *
 *  - a word whose best candidate is below GLOSS_MIN_CONFIDENCE is SKIPPED, not
 *    shown with its best guess. A shaky gloss on a matching board is taught as
 *    fact, and the learner has no way to tell.
 *  - a meaning that belongs to two words on the same board is dropped from it.
 *    Two cards that are both right makes one of the learner's correct answers
 *    get marked wrong, which is the same lie from the other direction.
 *
 * THE TWO LANGUAGES. `lang` is the language being LEARNED and `help` is the
 * language the learner reads the app in — the word on one side, its meaning on
 * the other. `help` used to be `HelpLanguage` ("en" | "ar"), the parallel-text
 * key, which cannot say "a Hebrew speaker learning Arabic" at all.
 */
import type { LanguageCode } from "@learn/lib/lang";
import { GLOSS_MIN_CONFIDENCE, MATCH_PAIRS } from "./types";
import type { GlossOf, MatchPair } from "./types";

export interface MatchOptions {
  /** Default MATCH_PAIRS. */
  maxPairs?: number;
  /** Default GLOSS_MIN_CONFIDENCE. */
  minConfidence?: number;
}

export interface MatchBoard {
  pairs: MatchPair[];
  /** Words the glossary could not place confidently. Counted, never shown. */
  skipped: number;
}

/**
 * A matching board for `words`, in the order given, plus how many words were
 * dropped for want of a confident meaning. The caller reports the count — a
 * board that quietly shrinks from six pairs to two looks broken.
 */
export function buildMatchPairs(
  words: readonly string[],
  lang: LanguageCode,
  help: LanguageCode,
  glossOf: GlossOf,
  { maxPairs = MATCH_PAIRS, minConfidence = GLOSS_MIN_CONFIDENCE }: MatchOptions = {},
): MatchBoard {
  const pairs: MatchPair[] = [];
  const usedGlosses = new Set<string>();
  const usedWords = new Set<string>();
  let skipped = 0;

  for (const word of words) {
    if (pairs.length >= maxPairs) break;
    if (usedWords.has(word)) continue;

    const candidates = glossOf(word, lang, help);
    const best = candidates?.[0];
    if (!best || best.confidence < minConfidence) {
      skipped += 1;
      continue;
    }
    if (usedGlosses.has(best.text) || best.text === word) {
      skipped += 1;
      continue;
    }

    usedWords.add(word);
    usedGlosses.add(best.text);
    pairs.push({ id: `${lang}:${word}`, word, lemma: word, lang, gloss: best.text, help });
  }

  return { pairs, skipped };
}
