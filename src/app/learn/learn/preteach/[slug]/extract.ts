/**
 * Finds, inside the book the learner is about to read, one real occurrence of
 * each word that has to be pre-taught: the surface form, its pointed spelling
 * and the sentence it sits in.
 *
 * This exists so pre-teaching needs no new data source. There is no glossary
 * in the contract — nothing maps a lemma to a pronunciation or a meaning — but
 * the book itself already carries both the pointed spelling (`Page.textNikud`,
 * where present) and a sentence that shows what the word does. A card built
 * from the book is also better teaching than a dictionary entry: the learner
 * meets the word in the shape they are about to read it in.
 *
 * Tokenizing and normalizing are `src/lib/vocab`'s job and are called, never
 * reimplemented. The only local text handling is pointed-form matching, which
 * the vocab API has no entry point for (`tokenize` strips nikud by contract).
 */
import { normalize, tokenize } from "@learn/lib/vocab";
import type { Lemma, Page } from "@learn/lib/types";

export interface Occurrence {
  /** The word as it appears in the book — may still carry a prefix. */
  surface: string;
  /** The pointed spelling, when the page had `textNikud`. */
  nikud?: string;
  sentence: string;
  sentenceNikud?: string;
  pageIndex: number;
}

/** Hebrew combining marks: nikud, dagesh, meteg, cantillation. */
const MARKS = /[֑-ׇ]/g;

/** A Hebrew word, marks and geresh included. */
const HEB_WORD = /[א-ת][א-ת֑-ׇ׳״']*/g;

const SENTENCE_BREAK = /(?<=[.!?…׃:;])\s+|\n+/;

function stripMarks(word: string): string {
  return word.replace(MARKS, "");
}

function sentencesOf(text: string): string[] {
  return text
    .split(SENTENCE_BREAK)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

/** The pointed spelling of `surface` somewhere in `pointed`, if it is there. */
function pointedForm(pointed: string, surface: string): string | undefined {
  for (const match of pointed.matchAll(HEB_WORD)) {
    if (stripMarks(match[0]) === surface) return match[0];
  }
  return undefined;
}

/**
 * One occurrence per requested lemma, keyed by lemma. Lemmas that the book
 * turns out not to contain in a recognizable form are simply absent — the
 * caller renders the word without a sentence rather than inventing one.
 *
 * The shortest sentence wins: a pre-teach card wants the clearest example, not
 * the first one.
 */
export function findOccurrences(pages: Page[], lemmas: Iterable<Lemma>): Map<Lemma, Occurrence> {
  const wanted = new Set<Lemma>(lemmas);
  const found = new Map<Lemma, Occurrence>();
  if (wanted.size === 0) return found;

  for (const page of pages) {
    const plain = sentencesOf(page.text);
    const pointedParts = page.textNikud ? sentencesOf(page.textNikud) : [];
    const aligned = pointedParts.length === plain.length;

    for (let i = 0; i < plain.length; i += 1) {
      const sentence = plain[i];
      const sentenceNikud = aligned ? pointedParts[i] : page.textNikud;

      for (const surface of tokenize(sentence)) {
        const lemma = normalize(surface);
        if (!wanted.has(lemma)) continue;

        const existing = found.get(lemma);
        if (existing && existing.sentence.length <= sentence.length) continue;

        found.set(lemma, {
          surface,
          nikud: sentenceNikud ? pointedForm(sentenceNikud, surface) : undefined,
          sentence,
          sentenceNikud: aligned ? sentenceNikud : undefined,
          pageIndex: page.index,
        });
      }
    }
  }

  return found;
}
