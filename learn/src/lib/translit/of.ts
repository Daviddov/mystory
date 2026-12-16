/**
 * A read-aloud aid in Hebrew letters for a word or a sentence in the language
 * being learned, wherever the screens show one. Client-safe, pure.
 *
 *  - Arabic: the transliteration engine (./arabic-hebrew), which needs the
 *    word vocalized; an unvocalized word gets nothing rather than a guess.
 *  - English: a hand-checked table of how an Israeli reader says each lesson
 *    word (./english-hebrew.json). A word outside it gets nothing.
 *
 * A sentence gets a line only when EVERY word in it has one: half a sentence
 * in Hebrew letters is read aloud wrong.
 */
import type { LanguageCode } from "@learn/lib/lang";
import { transliterateText, transliterateWord } from "./arabic-hebrew";
import ENGLISH from "./english-hebrew.json";

const EN_TABLE = ENGLISH as Readonly<Record<string, string>>;

function englishWord(word: string): string | undefined {
  const clean = word.replace(/^[^A-Za-z']+|[^A-Za-z']+$/g, "");
  if (!clean) return undefined;
  return EN_TABLE[clean] ?? EN_TABLE[clean.toLowerCase()];
}

/** One word's transliteration, or undefined when there is none to trust. */
export function translitOf(word: string, language: LanguageCode): string | undefined {
  if (!word) return undefined;
  if (language === "ar") {
    const out = transliterateWord(word.trim());
    return out.status === "ok" && out.hebrew ? out.hebrew : undefined;
  }
  if (language === "en") return englishWord(word.trim());
  return undefined;
}

/** A whole line, or undefined unless every word in it is covered. */
export function translitLine(text: string, language: LanguageCode): string | undefined {
  if (!text.trim()) return undefined;
  if (language === "ar") {
    const out = transliterateText(text);
    return out.status === "ok" && out.text ? out.text : undefined;
  }
  if (language === "en") {
    const parts = text.split(/(\s+)/);
    const out: string[] = [];
    for (const part of parts) {
      if (/^\s+$/.test(part) || part === "") {
        out.push(part);
        continue;
      }
      const hebrew = englishWord(part);
      if (!hebrew) return undefined;
      const tail = part.match(/[.,!?;:]+$/)?.[0] ?? "";
      out.push(hebrew + tail);
    }
    return out.join("");
  }
  return undefined;
}
