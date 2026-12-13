/**
 * Building "השלימו את המשפט" items: take a sentence the learner has read,
 * remove one word, offer four.
 *
 * This is retrieval practice in context — the same exercise the review screen
 * runs, with recognition instead of recall — so it is the one game in this
 * section that the corpus supports with text alone: no glossary, no narration,
 * no translation.
 *
 * Pure. It never fetches: the sentences arrive as props, already reduced to
 * the display variant this learner reads (see `ClozeSentence`).
 *
 * WHICH WORD IS REMOVED, in order of preference:
 *   1. a word the learner has a state for, so the round practises something
 *      they are actually learning;
 *   2. otherwise the longest word in the sentence, which carries the most
 *      meaning and is the least guessable from grammar alone.
 * Either way the word must occur exactly once in the sentence — blanking one
 * of two identical words leaves the answer printed beside the blank.
 *
 * WHICH WORD IS NEVER REMOVED: anything shorter than two characters after
 * marks are stripped. Those are particles and tokenizer artefacts, and a blank
 * for one is a grammar quiz the normalizer is not good enough to set
 * (architecture rule 2).
 *
 * No item is ever repeated and no lemma appears twice in a round: the review
 * module's header is explicit that a word must not be re-asked in the same
 * session after a correct answer.
 */
import type { LanguageCode } from "@learn/lib/lang";
import { CHOICES, CLOZE_MAX_ITEMS } from "./types";
import type { Choice, ClozeItem, ClozeSentence } from "./types";
import { pickDistractors, wordPool } from "./distractors";
import { shuffled } from "./shuffle";
import { wordsOf, type Word } from "./text";

/** Below this many words there is not enough context left to work from. */
export const MIN_CONTEXT_WORDS = 4;

/** A sentence this long is a paragraph; the blank gets lost in it. */
export const MAX_SENTENCE_CHARS = 180;

export interface ClozeOptions {
  /** Answers per item, the right one included. Default CHOICES. */
  choices?: number;
  /** Default CLOZE_MAX_ITEMS. */
  maxItems?: number;
}

/** The word to blank, or undefined when this sentence cannot carry an item. */
function targetWord(words: readonly Word[], practice?: ReadonlySet<string>): Word | undefined {
  const seen = new Map<string, number>();
  for (const word of words) seen.set(word.bare, (seen.get(word.bare) ?? 0) + 1);

  const usable = words.filter((word) => word.bare.length >= 2 && seen.get(word.bare) === 1);
  if (usable.length === 0) return undefined;

  if (practice) {
    const wanted = usable.filter((word) => practice.has(word.bare));
    if (wanted.length > 0) {
      // The longest of the words being learned: most informative of the few.
      return wanted.reduce((a, b) => (b.bare.length > a.bare.length ? b : a));
    }
  }
  return usable.reduce((a, b) => (b.bare.length > a.bare.length ? b : a));
}

/**
 * Items from the sentences supplied, in the order given, skipping every
 * sentence that cannot produce an honest one.
 *
 * The distractor pool is built per language from ALL the sentences supplied,
 * not per sentence: a four-word sentence has nowhere near enough words in it,
 * and a word from another page of the same book is still a real word of the
 * same language, which is the requirement.
 */
export function buildClozeItems(
  sentences: readonly ClozeSentence[],
  { choices = CHOICES, maxItems = CLOZE_MAX_ITEMS }: ClozeOptions = {},
): ClozeItem[] {
  const byLang = new Map<LanguageCode, string[]>();
  for (const sentence of sentences) {
    const texts = byLang.get(sentence.lang) ?? [];
    texts.push(sentence.text);
    byLang.set(sentence.lang, texts);
  }
  const pools = new Map<LanguageCode, ReturnType<typeof wordPool>>();
  for (const [lang, texts] of byLang) pools.set(lang, wordPool(texts, lang));

  const items: ClozeItem[] = [];
  const usedAnswers = new Set<string>();

  for (const sentence of sentences) {
    if (items.length >= maxItems) break;
    if (sentence.text.length > MAX_SENTENCE_CHARS) continue;

    const words = wordsOf(sentence.text, sentence.lang);
    if (words.length < MIN_CONTEXT_WORDS) continue;

    const target = targetWord(words, sentence.practice);
    if (!target) continue;
    if (usedAnswers.has(target.bare)) continue;

    const id = `${sentence.source.bookSlug}:${sentence.source.pageIndex}:${target.offset}`;
    const wrong = pickDistractors(target.text, sentence.lang, pools.get(sentence.lang) ?? [], {
      count: choices - 1,
      exclude: words.map((word) => word.text),
      seed: id,
    });
    // No honest set of wrong answers: the sentence is dropped, not padded.
    if (!wrong) continue;

    const all: Choice[] = [
      { text: target.text, correct: true },
      ...wrong.map((text): Choice => ({ text, correct: false })),
    ];

    const item: ClozeItem = {
      id,
      lang: sentence.lang,
      sentence: sentence.text,
      answer: target.text,
      offset: target.offset,
      choices: shuffled(all, id),
      source: sentence.source,
    };
    // Only an exact match counts as identifying the lemma. Prefix stripping is
    // heuristic (architecture rule 2) and `src/lib/vocab` is Hebrew-only, so a
    // guess here would write the wrong row in learner_words.
    if (sentence.practice?.has(target.bare)) item.lemma = target.bare;

    items.push(item);
    usedAnswers.add(target.bare);
  }

  return items;
}
