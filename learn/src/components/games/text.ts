/**
 * Cutting text up for a game, in whatever language the book is written in.
 *
 * Everything language-specific is asked of `src/lib/lang`: which characters
 * form a word (`LanguageRules.word`), which marks are optional reading aids
 * (`LanguageRules.marks`), and which direction it runs. No letter range and no
 * "rtl" appears in this module.
 *
 * NOT `src/lib/vocab`'s `tokenize`: that one is Hebrew-only by contract, drops
 * everything it does not count, and loses offsets — its own header says it
 * cannot be used to render words or line text up. A game shows the learner the
 * exact characters of the book, so it needs offsets and it needs Arabic and
 * English to work. Counting is still vocab's job and is never duplicated here.
 */
import { rulesFor, type LanguageCode } from "@learn/lib/lang";

/**
 * Where one sentence ends. Punctuation only — Latin stops, the Arabic comma
 * and question mark, the Hebrew sof pasuq, ellipsis, and any line break.
 * Deliberately not letters, so the same rule holds for all three languages.
 */
const SENTENCE_BREAK = /(?<=[.!?…׃:;؟۔])[\s]+|\n+/u;

/** One word of running text, with where it starts. */
export interface Word {
  /** Exactly as it appears, marks included. */
  text: string;
  /** Marks stripped: what two spellings are compared on. */
  bare: string;
  /** Char offset in the string it came from. */
  offset: number;
}

/** Drops a language's optional reading marks. Other languages are unchanged. */
export function stripMarks(text: string, lang: LanguageCode): string {
  const { marks } = rulesFor(lang);
  return marks ? text.replace(marks, "") : text;
}

/** Sentences of a passage, trimmed, empties dropped. Order preserved. */
export function sentencesOf(text: string): string[] {
  return text
    .split(SENTENCE_BREAK)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

/** Words of a string in order, with offsets, using the language's own rule. */
export function wordsOf(text: string, lang: LanguageCode): Word[] {
  const { word } = rulesFor(lang);
  const found: Word[] = [];
  // matchAll works on a copy of the regex, so the shared LANGUAGES object
  // never carries a lastIndex from one call into the next.
  for (const match of text.matchAll(word)) {
    if (match.index === undefined) continue;
    found.push({ text: match[0], bare: stripMarks(match[0], lang), offset: match.index });
  }
  return found;
}

/** How many words a passage has. Used to refuse a sentence with no context. */
export function wordCount(text: string, lang: LanguageCode): number {
  return wordsOf(text, lang).length;
}

/**
 * A passage shortened to whole sentences, up to `maxChars`.
 *
 * Never cuts mid-sentence: a half sentence asks the learner to match something
 * that was never written. A single sentence longer than the budget is returned
 * whole, because the alternative is dropping the page.
 */
export function firstSentences(text: string, maxChars: number): string {
  const parts = sentencesOf(text);
  if (parts.length === 0) return "";
  let out = parts[0];
  for (let i = 1; i < parts.length; i += 1) {
    const next = `${out} ${parts[i]}`;
    if (next.length > maxChars) break;
    out = next;
  }
  return out;
}
