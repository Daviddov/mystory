/**
 * PUBLIC API of the meaning module: given a word of the language being
 * learned, what can honestly be put in front of a learner beside it.
 *
 * WHY THIS EXISTS AND src/lib/gloss DOES NOT ANSWER IT. `src/lib/gloss` was
 * built and calibrated in one direction, `he -> ar` and `he -> en`: given a
 * HEBREW word it offers foreign candidates. Its own header says a reverse
 * direction "needs an Arabic frequency table shipped alongside the artifact".
 * A Hebrew speaker learning Arabic needs exactly that reverse direction, and
 * it is the whole brief.
 *
 * This module is the reverse, resolved OFFLINE instead of at request time, so
 * no frequency table has to ship: scripts/build-meanings.ts has the corpus in
 * front of it, inverts the shipped tables, corroborates the result against the
 * hand-written theme lists, and writes one small artifact per language keyed by
 * the exact spellings `src/lib/groups` teaches. At request time this is a map
 * lookup and nothing else.
 *
 * WHAT IS AND IS NOT IN HERE
 * --------------------------
 * In: `he -> ar` and `he -> en` (forward, as calibrated) and `ar -> he` and
 * `en -> he` (inverted, measured in docs/ARCHITECTURE.md). NOT in: `ar -> en`
 * and `en -> ar`, because the corpus has no Arabic-English page pairs to align
 * — every pair runs through the Hebrew. `teachablePairs()` reports what
 * exists, so a chooser offers the pairs that have content instead of offering
 * a combination that would render an empty lesson.
 *
 * THE RULE THIS MODULE SERVES. A wrong meaning is worse than a missing word:
 * the learner memorizes it and stops trusting the app when they find out. So a
 * word with no meaning this module would defend is not returned at all, and
 * `teachable()` is the only entry point a lesson should use.
 *
 * SERVER ONLY (Node) — ./load reads the artifacts off disk. Resolve on the
 * server, hand the client plain data, exactly as src/lib/vocab/load.ts says.
 */
import "server-only";
import type { LanguageCode } from "@learn/lib/lang";
import { LANGUAGES } from "@learn/lib/lang";

import { meaningFile } from "./load";
import type { Meaning, MeaningFile, WordMeaning } from "./types";

export type { Meaning, MeaningFile, MeaningSource, WordMeaning, WordPicture } from "./types";

/** One (target, help) direction that has content. */
export interface MeaningPair {
  /** The language being learned. */
  learning: LanguageCode;
  /** The language the meanings are written in. */
  help: LanguageCode;
  /** Words with a meaning in `help`, OR with a picture and no meaning needed. */
  teachable: number;
}

/** Everything known about one word, or undefined where it is not taught. */
export function wordMeaning(language: LanguageCode, word: string): WordMeaning | undefined {
  return meaningFile(language)?.words[word];
}

/** The meaning of one word in one help language, or undefined. */
export function meaningOf(
  language: LanguageCode,
  word: string,
  help: LanguageCode,
): Meaning | undefined {
  return wordMeaning(language, word)?.meanings[help];
}

/**
 * Can this word be put in front of a learner whose help language is `help`?
 *
 * TWO WAYS TO QUALIFY, and the second is the product. A meaning in the help
 * language is one. A corpus ILLUSTRATION is the other: a picture carries the
 * meaning of a concrete noun with no detour through the learner's first
 * language at all, which is both better teaching and the one thing a
 * text-only competitor structurally cannot copy (docs/ARCHITECTURE.md,
 * "Illustrations"). A word with a picture and no gloss is therefore shippable
 * and a word with neither is not.
 */
export function isTeachable(entry: WordMeaning, help: LanguageCode): boolean {
  return entry.meanings[help] !== undefined || entry.picture !== undefined;
}

/**
 * The teachable words of one language for one help language, in the artifact's
 * order — which is the order `src/lib/groups` put them in: theme by theme in
 * teaching order, commonest in the corpus first inside each theme.
 */
export function teachable(language: LanguageCode, help: LanguageCode): WordMeaning[] {
  const file = meaningFile(language);
  if (!file) return [];
  return Object.values(file.words).filter((entry) => isTeachable(entry, help));
}

/** The teachable words of one theme, same order. */
export function teachableInTheme(
  language: LanguageCode,
  help: LanguageCode,
  theme: string,
): WordMeaning[] {
  return teachable(language, help).filter((entry) => entry.theme === theme);
}

/**
 * Every (learning, help) direction that has at least one teachable word.
 *
 * The language chooser reads this rather than listing the registry's three
 * languages squared: a pair with no content must not be offerable, because the
 * learner would pick it and land on an empty screen. Help language never
 * equals the language being learned.
 */
export function teachablePairs(): MeaningPair[] {
  const codes = Object.keys(LANGUAGES) as LanguageCode[];
  const pairs: MeaningPair[] = [];
  for (const learning of codes) {
    for (const help of codes) {
      if (help === learning) continue;
      const count = teachable(learning, help).length;
      if (count > 0) pairs.push({ learning, help, teachable: count });
    }
  }
  return pairs;
}

/** What the artifact was built from. For diagnostics and the about screen. */
export function meaningStats(language: LanguageCode): MeaningFile["counts"] | undefined {
  return meaningFile(language)?.counts;
}
