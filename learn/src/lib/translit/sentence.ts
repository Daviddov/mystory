/**
 * A Hebrew-letter reading for a whole sentence of a book, for screens that let
 * the learner ask for one.
 *
 * `translitLine` (./of) refuses a line when one word has too few vowel marks,
 * which is most of the library's Arabic. Here every Arabic word gets the best
 * reading there is, in the order the book reader uses: the exact engine, the
 * dictionary form, then letters only. The last two are not exact for this
 * spelling or carry no vowels, so a line with letters-only words says so.
 *
 * Reads the meaning table, which is large: call it on the server and pass the
 * result down.
 */
import type { LanguageCode } from "@learn/lib/lang";
import { wordMeaning } from "@learn/lib/meaning";
import { CONSONANT_BY_CHAR, transliterateWord } from "@learn/lib/translit";
import { FINAL_FORMS, GERESH } from "@learn/lib/translit/convention";
import { translitLine } from "./of";

/** Short vowels, shadda, sukun, dagger alif, tatweel. */
const ARABIC_MARKS = /[\u064B-\u0652\u0670\u0640]/g;
const ARABIC_WORD = /[\u0621-\u064A][\u0621-\u064A\u064B-\u0652\u0670\u0640]*/g;
const ARABIC_PUNCTUATION: Readonly<Record<string, string>> = { "،": ",", "؛": ";", "؟": "?" };

export interface SentenceTranslit {
  text: string;
  /** Some words are letters only, without vowels. */
  approximate: boolean;
}

/**
 * Letters only, the way Judeo-Arabic has always been written: each Arabic
 * letter as its Hebrew counterpart from the convention table, no vowels. A
 * Hebrew reader sounds it out the way they read unpointed Hebrew.
 */
export function lettersOnly(plain: string): string | undefined {
  const letters = [...plain]
    .map((ch) => {
      const mapping = CONSONANT_BY_CHAR.get(ch);
      if (!mapping) return "";
      return mapping.geresh ? `${mapping.hebrew}${GERESH}` : mapping.hebrew;
    })
    .join("");
  if (!letters) return undefined;
  // The last real letter takes its final form (ן ם ך ף ץ), skipping a geresh.
  const chars = [...letters];
  for (let i = chars.length - 1; i >= 0; i -= 1) {
    if (chars[i] === GERESH) continue;
    chars[i] = FINAL_FORMS.get(chars[i]) ?? chars[i];
    break;
  }
  return chars.join("");
}

/** One Arabic word as it stands on the page: exact where possible. */
export function arabicWordTranslit(word: string): SentenceTranslit | undefined {
  const plain = word.replace(ARABIC_MARKS, "");
  // The engine first: it works off the marks actually on this word. The
  // meaning table's reading is the dictionary form, used only without them.
  const engine = transliterateWord(word);
  const exact =
    engine.status === "ok" && engine.hebrew ? engine.hebrew : wordMeaning("ar", plain)?.translit;
  if (exact) return { text: exact, approximate: false };
  const letters = lettersOnly(plain);
  return letters ? { text: letters, approximate: true } : undefined;
}

export function sentenceTranslit(text: string, language: LanguageCode): SentenceTranslit | undefined {
  const whole = translitLine(text, language);
  if (whole) return { text: whole, approximate: false };
  if (language !== "ar") return undefined;

  let approximate = false;
  let complete = true;
  let words = 0;
  const line = text
    .replace(ARABIC_WORD, (word) => {
      words += 1;
      const reading = arabicWordTranslit(word);
      if (!reading) {
        complete = false;
        return word;
      }
      if (reading.approximate) approximate = true;
      return reading.text;
    })
    .replace(/[،؛؟]/g, (mark) => ARABIC_PUNCTUATION[mark] ?? mark);
  return words > 0 && complete ? { text: line, approximate } : undefined;
}

/** Readings by sentence; a sentence without one is simply not in the record. */
export type SentenceTranslits = Readonly<Record<string, SentenceTranslit>>;

export function sentenceTranslits(
  texts: Iterable<string>,
  language: LanguageCode,
): SentenceTranslits {
  const out: Record<string, SentenceTranslit> = {};
  for (const text of new Set(texts)) {
    const reading = sentenceTranslit(text, language);
    if (reading) out[text] = reading;
  }
  return out;
}
