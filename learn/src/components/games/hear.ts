/**
 * Builds the rounds of "שמעו ובחרו ציור" (./HearPick). Pure.
 *
 * Only words with a picture can be asked, and only pictures can be options, so
 * every item is four DIFFERENT pictures: a word whose picture another word
 * already uses is skipped as a target and as a distractor.
 */
import type { LessonWord } from "@learn/components/lesson/types";
import { shuffled } from "./shuffle";
import { CHOICES, HEAR_MAX_ITEMS } from "./types";
import type { HearItem } from "./types";

/** Words with a picture of their own, first one wins a shared picture. */
export function pictureWords(words: readonly LessonWord[]): LessonWord[] {
  const seen = new Set<string>();
  const out: LessonWord[] = [];
  for (const word of words) {
    const src = word.picture?.src;
    if (!src || seen.has(src)) continue;
    seen.add(src);
    out.push(word);
  }
  return out;
}

/**
 * One round.
 *
 * `targets` are the words to ask, in order of preference (a stage's words, or
 * the learner's lesson and the next ones); `pool` is where the wrong pictures
 * may come from, and defaults to the targets. A target is asked only when the
 * pool holds three other pictures for it.
 */
export function buildHearItems(
  targets: readonly LessonWord[],
  seed: string,
  options: { pool?: readonly LessonWord[]; max?: number } = {},
): HearItem[] {
  const asked = pictureWords(targets).slice(0, options.max ?? HEAR_MAX_ITEMS);
  const pool = pictureWords([...targets, ...(options.pool ?? [])]);
  const items: HearItem[] = [];
  for (const word of shuffled(asked, `${seed}:order`)) {
    const others = shuffled(
      pool.filter((other) => other.id !== word.id && other.picture?.src !== word.picture?.src),
      `${seed}:${word.id}`,
    ).slice(0, CHOICES - 1);
    if (others.length < CHOICES - 1 || !word.picture) continue;
    const opts = [word, ...others].map((w) => ({
      id: w.id,
      image: w.picture!.src,
      ...(w.picture!.alt ? { imageAlt: w.picture!.alt } : {}),
      correct: w.id === word.id,
    }));
    items.push({
      id: word.id,
      lemma: word.lemma,
      word: word.target,
      ...(word.targetMarked ? { marked: word.targetMarked } : {}),
      ...(word.translit ? { translit: word.translit } : {}),
      ...(word.meaning ? { meaning: word.meaning } : {}),
      options: shuffled(opts, `${seed}:${word.id}:options`),
    });
  }
  return items;
}
