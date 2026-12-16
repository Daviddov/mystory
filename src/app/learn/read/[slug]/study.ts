/**
 * Builds the target-language pages for StudyReader: the page's Arabic or
 * English text split into words, each with its transliteration and meaning
 * where the project already knows them. An Arabic word with too few vowel
 * marks for the exact engine gets a letters-only transliteration, flagged
 * `approximate` so the reader can say so.
 */
import "server-only";
import type { StudyPage, StudySegment, StudyToken } from "@learn/components/reader/study-types";
import type { LanguageCode } from "@learn/lib/lang";
import { meaningOf, wordMeaning } from "@learn/lib/meaning";
import { CONSONANT_BY_CHAR, transliterateWord } from "@learn/lib/translit";
import { FINAL_FORMS, GERESH } from "@learn/lib/translit/convention";
import { translitOf } from "@learn/lib/translit/of";
import type { Book, Page, PageText } from "@learn/lib/types";
import { alignSentence } from "./align";
import { wordGlosses } from "@learn/lib/word-gloss";
import { isWord } from "@learn/components/reader/study-types";

/** Arabic word (with its marks) or English word, as src/lib/lang defines them. */
const WORD: Record<"ar" | "en", RegExp> = {
  ar: /[ء-ي][ء-يً-ْٰـ]*/g,
  en: /[A-Za-z]+(?:['’][A-Za-z]+)?/g,
};

/** Arabic short vowels, shadda, sukun, dagger alif, tatweel. */
const ARABIC_MARKS = /[ً-ْٰـ]/g;

export type StudyLanguage = "ar" | "en";

export function isStudyLanguage(code: string | undefined): code is StudyLanguage {
  return code === "ar" || code === "en";
}

/**
 * The variety a learner of `language` reads. For Arabic the reviewed spoken
 * (Levantine) rewrite wins where it exists: it is what the lessons teach and
 * what the transliteration convention was written for. Otherwise the book's
 * Standard Arabic translation.
 */
function varietyOf(page: Page, language: StudyLanguage): PageText | undefined {
  const t = page.translations;
  if (!t) return undefined;
  if (language === "ar") return t["ar-spoken"]?.text ? t["ar-spoken"] : t.ar?.text ? t.ar : undefined;
  return t.en?.text ? t.en : undefined;
}

function plainOf(word: string, language: StudyLanguage): string {
  return language === "ar" ? word.replace(ARABIC_MARKS, "") : word;
}

/**
 * Letters only, the way Judeo-Arabic has always been written: each Arabic
 * letter as its Hebrew counterpart from the convention table, no vowels. Used
 * when the page's Arabic carries too few vowel marks for the exact engine —
 * which is most of the library. A Hebrew reader sounds it out the way they read
 * unpointed Hebrew, and the card says it is approximate.
 */
function lettersOnly(plain: string): string | undefined {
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

function helpFor(
  word: string,
  plain: string,
  language: StudyLanguage,
  help: LanguageCode,
): { translit?: string; approximate?: true; meaning?: string } {
  const key = language === "en" ? plain.toLowerCase() : plain;
  const entry = wordMeaning(language, key);
  const out: { translit?: string; approximate?: true; meaning?: string } = {};

  if (language === "ar") {
    // The engine first: it works off the marks actually on this word. The
    // meaning table's transliteration is the dictionary form and is used only
    // when the page's spelling carries too few vowels to read.
    const fromEngine = transliterateWord(word);
    const exact = fromEngine.status === "ok" && fromEngine.hebrew ? fromEngine.hebrew : entry?.translit;
    if (exact) out.translit = exact;
    else {
      const approx = lettersOnly(plain);
      if (approx) {
        out.translit = approx;
        out.approximate = true;
      }
    }
  }

  if (language === "en") {
    // How an Israeli reader says it; only the lesson words have one so far.
    const english = translitOf(plain, "en");
    if (english) out.translit = english;
  }

  if (help !== language) {
    const meaning = meaningOf(language, key, help)?.text;
    if (meaning) out.meaning = meaning;
  }
  return out;
}

/** Punctuation between words, without the spaces: the layout spaces words. */
function pushGap(tokens: StudyToken[], gap: string): void {
  const trimmed = gap.trim();
  if (trimmed) tokens.push({ gap: trimmed });
}

function tokenize(line: string, language: StudyLanguage, help: LanguageCode): StudyToken[] {
  const pattern = new RegExp(WORD[language].source, "g");
  const tokens: StudyToken[] = [];
  let last = 0;
  for (const match of line.matchAll(pattern)) {
    const at = match.index ?? 0;
    pushGap(tokens, line.slice(last, at));
    const word = match[0];
    const plain = plainOf(word, language);
    tokens.push({ word, plain, ...helpFor(word, plain, language, help) });
    last = at + word.length;
  }
  pushGap(tokens, line.slice(last));
  return tokens;
}

function linesOf(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/** Sentences with their closing punctuation and quotes kept on them. */
function sentencesOf(text: string): string[] {
  const out = text.replace(/\s+/g, " ").match(/[^.!?؟…]+(?:[.!?؟…]+["'״”»)\]]*)?/g) ?? [];
  return out.map((s) => s.trim()).filter((s) => /[\p{L}]/u.test(s));
}

/**
 * Pairs the target text with the Hebrew original, piece by piece, so the
 * Hebrew can sit right under the Arabic it translates. Sentences when both
 * sides have the same number of them (the finest pairing), else lines, else
 * the whole page as one piece.
 */
function pair(target: string, hebrew: string): [string, string | undefined][] {
  const ts = sentencesOf(target);
  const hs = sentencesOf(hebrew);
  if (ts.length > 1 && ts.length === hs.length) return ts.map((t, i) => [t, hs[i]]);
  const tl = linesOf(target);
  const hl = linesOf(hebrew);
  if (tl.length === hl.length) return tl.map((t, i) => [t, hl[i]]);
  return [[tl.join(" "), hebrew.trim() ? hl.join(" ") : undefined]];
}

/** One entry per page of the book; null where the page has no such translation. */
export function studyPages(book: Book, language: StudyLanguage, help: LanguageCode): (StudyPage | null)[] {
  return book.pages.map((page) => {
    const variety = varietyOf(page, language);
    if (!variety) return null;
    const text = variety.text.trim();
    // The pointed Hebrew when it splits the same way as the plain text; it is
    // the version a learner reads most easily.
    const plainPairs = pair(text, page.text);
    const pointed = page.textNikud ? pair(text, page.textNikud) : null;
    const pointedOk = pointed !== null && pointed.length === plainPairs.length;
    const segments = plainPairs.map(([target, plainHebrew], i) => {
      const segment: StudySegment = { tokens: tokenize(target, language, help) };
      const shown = pointedOk ? pointed[i][1] : plainHebrew;
      if (shown) segment.hebrew = shown;
      if (plainHebrew) {
        const words = segment.tokens.filter(isWord);
        const aligned = alignSentence(
          words.map((w) => w.plain),
          plainHebrew,
          language,
          pointedOk ? pointed[i][1] : undefined,
        );
        words.forEach((word, k) => {
          const match = aligned[k];
          if (!match) return;
          word.gloss = match.hebrew;
          if (match.guess) word.glossGuess = true;
        });
      }
      // The written glosses (learn/src/lib/word-gloss) were checked word by
      // word against the sentence, the aligner's pairings included, so they
      // win; a blank entry leaves the aligner's answer.
      const words = segment.tokens.filter(isWord);
      const written = wordGlosses(words.map((w) => w.plain));
      if (written) {
        words.forEach((word, k) => {
          if (!written[k]) return;
          word.gloss = written[k];
          delete word.glossGuess;
        });
      }
      return segment;
    });
    const study: StudyPage = { segments, plainText: plainOf(text, language) };
    if (variety.audio) study.audio = variety.audio;
    return study;
  });
}
