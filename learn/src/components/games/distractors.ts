/**
 * Choosing the WRONG answers for a word item.
 *
 * The rule from the brief, and it is the one rule in this module that cannot
 * bend: never show a learner a wrong answer as if it were right. A generated
 * distractor must therefore be
 *
 *   1. a real word of the same language — so it is drawn from the corpus
 *      itself, from the very sentences the learner is being shown, and never
 *      assembled, transliterated, inflected or translated by this module;
 *   2. not the answer, and not another spelling of the answer: a candidate
 *      that contains the answer or is contained by it is refused, which is how
 *      an attached particle (ה־, ו־, ال) is kept from being offered as a
 *      "wrong" answer that is actually the same word;
 *   3. not a word already visible in the same sentence, which would be both a
 *      hint and, where the sentence repeats a word, arguably correct;
 *   4. close enough in length that the blank's width is not the answer.
 *
 * When the pool cannot satisfy that, `pickDistractors` returns undefined and
 * the caller DROPS the item. Skipping an item costs nothing; a fabricated
 * distractor costs the learner's trust in every other answer.
 *
 * Nothing here is language-specific: the pool arrives already split by
 * `./text`, which asks `src/lib/lang` what a word is.
 */
import type { LanguageCode } from "@learn/lib/lang";
import { stripMarks, wordsOf } from "./text";
import { seeded } from "./shuffle";

/** One candidate word, with how often the material uses it. */
export interface PooledWord {
  /** As it appears in the material, marks included. */
  text: string;
  /** Marks stripped. Comparisons happen on this. */
  bare: string;
  /** Occurrences across the pooled material. */
  count: number;
}

/** A one-letter token is an index artefact or a particle, never an answer. */
export const MIN_WORD_LENGTH = 2;

/** How much longer or shorter than the answer a distractor may be. */
export const LENGTH_SLACK = 2;

/**
 * The words of some material, most frequent first.
 *
 * Frequency is the only ranking: a common word is a plausible wrong answer,
 * while a rare one narrows the choice by being odd rather than by being wrong.
 * The first spelling seen wins for display, so the marks the learner is
 * reading are the marks on the buttons.
 */
export function wordPool(texts: Iterable<string>, lang: LanguageCode): PooledWord[] {
  const byBare = new Map<string, PooledWord>();
  for (const text of texts) {
    for (const word of wordsOf(text, lang)) {
      if (word.bare.length < MIN_WORD_LENGTH) continue;
      const existing = byBare.get(word.bare);
      if (existing) existing.count += 1;
      else byBare.set(word.bare, { text: word.text, bare: word.bare, count: 1 });
    }
  }
  return [...byBare.values()].sort((a, b) => b.count - a.count || a.bare.localeCompare(b.bare));
}

/** Is one of these two strings the other one with something glued on? */
function overlapping(a: string, b: string): boolean {
  return a.includes(b) || b.includes(a);
}

export interface DistractorOptions {
  /** How many are needed. Fewer available means the item is dropped. */
  count: number;
  /** Words visible in the same item, which must not be offered. Any spelling. */
  exclude?: Iterable<string>;
  /** Seeds the pick, so the server and the client agree. */
  seed: string;
}

/**
 * `count` wrong answers for `answer`, or undefined when the pool cannot
 * supply that many honestly.
 *
 * Candidates are taken in frequency order within the length band, then the
 * band is widened once, and only then does the pick reach for anything. The
 * seeded generator breaks ties so two items built from the same pool do not
 * both offer the same three commonest words.
 */
export function pickDistractors(
  answer: string,
  lang: LanguageCode,
  pool: readonly PooledWord[],
  { count, exclude, seed }: DistractorOptions,
): string[] | undefined {
  if (count <= 0) return [];

  const answerBare = stripMarks(answer, lang);
  const banned = new Set<string>([answerBare]);
  for (const word of exclude ?? []) banned.add(stripMarks(word, lang));

  const usable = pool.filter(
    (candidate) =>
      !banned.has(candidate.bare) &&
      !overlapping(candidate.bare, answerBare) &&
      candidate.bare.length >= MIN_WORD_LENGTH,
  );

  const near = usable.filter(
    (candidate) => Math.abs(candidate.bare.length - answerBare.length) <= LENGTH_SLACK,
  );

  const random = seeded(seed);
  const picked: string[] = [];

  for (const tier of [near, usable]) {
    // A little jitter on top of frequency order: still plausible words, but
    // not the same three on every item built from this pool.
    const ordered = [...tier].sort((a, b) => b.count - a.count || random() - 0.5);
    for (const candidate of ordered) {
      if (picked.length >= count) break;
      if (picked.some((text) => stripMarks(text, lang) === candidate.bare)) continue;
      picked.push(candidate.text);
    }
    if (picked.length >= count) break;
  }

  return picked.length >= count ? picked.slice(0, count) : undefined;
}
