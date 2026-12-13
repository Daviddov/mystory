/**
 * Word-by-word alignment of a translated sentence with its Hebrew original,
 * so each Arabic (or English) word can carry the Hebrew word it translates.
 *
 * No model and no network: three passes over ONE sentence pair, each
 * narrower than the last.
 *
 *  1. GLOSSARY. src/lib/gloss knows which Arabic/English forms each Hebrew
 *     word is translated by across the corpus. Inside a single sentence pair
 *     the search space is a dozen words, so every candidate counts, not only
 *     the confident ones.
 *  2. NAMES AND LOANWORDS. تمار is תמר: the Arabic letters spelled in Hebrew,
 *     with the vowel letters dropped, equal the Hebrew word's consonants.
 *  3. ORDER. Between two matched words, if exactly as many Arabic words as
 *     Hebrew words are left, they are paired in order; then, over the whole
 *     sentence, a single leftover on each side. Translations for
 *     children keep the order closely, but this is a guess and is marked so.
 *     Prepositions are never paired by position (Hebrew writes them as ב־ ל־).
 */
import "server-only";
import { glossOf } from "@learn/lib/gloss";
import { fold } from "@learn/lib/gloss/normalize";
import { CONSONANT_BY_CHAR } from "@learn/lib/translit";

export interface Alignment {
  /** The Hebrew word, as written in the sentence (with its nikud). */
  hebrew: string;
  /** True for a pairing by position only. */
  guess?: true;
}

const HEBREW_WORD = /[א-ת][א-ת֑-ׇ"'׳״-]*/g;
const HEBREW_MARKS = /[֑-ׇ]/g;
/** Hebrew letters that are (also) vowels, ignored when comparing names. */
const HEBREW_VOWEL_LETTERS = /[אויה'׳"״-]/g;
const FINALS: Record<string, string> = { ך: "כ", ם: "מ", ן: "נ", ף: "פ", ץ: "צ" };

const ARABIC_PREFIXES = ["وال", "فال", "بال", "كال", "لل", "ال", "و", "ف", "ب", "ل", "ك"];
const HEBREW_PREFIXES = ["וה", "שה", "וב", "ול", "ומ", "וכ", "ה", "ו", "ב", "ל", "מ", "ש", "כ"];
/**
 * Small words that Hebrew usually writes as a prefix (في → ב־) or leaves out.
 * Never paired by position: they would take the place of a real word.
 */
const FUNCTION_WORDS: Record<"ar" | "en", Set<string>> = {
  ar: new Set(["في", "على", "علي", "الى", "إلى", "إلي", "من", "عن", "مع", "ثم", "قد", "ان", "أن", "إن", "يا", "لقد"]),
  en: new Set(["the", "a", "an", "of", "to", "in", "at", "on", "and", "is", "are", "was", "were", "it"]),
};

function bareHebrew(word: string): string {
  return word.replace(HEBREW_MARKS, "").replace(/["'׳״-]+$/g, "");
}

function hebrewVariants(word: string): string[] {
  const bare = bareHebrew(word);
  const out = [bare];
  for (const p of HEBREW_PREFIXES) {
    if (bare.startsWith(p) && bare.length - p.length >= 2) out.push(bare.slice(p.length));
  }
  return out;
}

function targetVariants(word: string, language: "ar" | "en"): string[] {
  const folded = fold(word, language);
  if (language === "en") return [folded];
  const out = [folded];
  for (const p of ARABIC_PREFIXES) {
    if (folded.startsWith(p) && folded.length - p.length >= 2) out.push(folded.slice(p.length));
  }
  return out;
}

/** Everything the glossary says a Hebrew word can be, prefixes stripped too. */
function glossForms(hebrew: string, language: "ar" | "en"): Set<string> {
  const forms = new Set<string>();
  for (const variant of hebrewVariants(hebrew)) {
    for (const candidate of glossOf(variant, "he", language, { minConfidence: 0 }) ?? []) {
      for (const form of targetVariants(candidate.word, language)) forms.add(form);
      for (const form of targetVariants(candidate.display, language)) forms.add(form);
    }
  }
  return forms;
}

/** Consonant skeleton of a Hebrew word: no marks, vowel letters or finals. */
function skeleton(hebrew: string): string {
  return [...bareHebrew(hebrew).replace(HEBREW_VOWEL_LETTERS, "")].map((c) => FINALS[c] ?? c).join("");
}

/** The same skeleton for an Arabic word, spelled with the Hebrew letters. */
function arabicSkeleton(arabic: string): string {
  const letters = [...fold(arabic, "ar")].map((c) => CONSONANT_BY_CHAR.get(c)?.hebrew ?? "").join("");
  return skeleton(letters);
}

/**
 * For each target word (by index), the Hebrew word it translates, where one
 * could be found. `targets` are the words of one sentence, `hebrew` its pair.
 */
export function alignSentence(
  targets: readonly string[],
  hebrew: string,
  language: "ar" | "en",
  /**
   * The same sentence with nikud, to DISPLAY. Matching runs on `hebrew`, the
   * unpointed spelling, because that is what the glossary is keyed by: the
   * pointed בַּבֹּקֶר drops the ו of בבוקר.
   */
  pointed?: string,
): (Alignment | undefined)[] {
  const hebrewWords = hebrew.match(HEBREW_WORD) ?? [];
  const pointedWords = pointed?.match(HEBREW_WORD) ?? [];
  const shown = pointedWords.length === hebrewWords.length ? pointedWords : hebrewWords;
  const result: (Alignment | undefined)[] = targets.map(() => undefined);
  if (hebrewWords.length === 0 || targets.length === 0) return result;

  const owner: (number | undefined)[] = hebrewWords.map(() => undefined);
  const forms = hebrewWords.map((w) => glossForms(w, language));
  const skeletons = hebrewWords.map((w) => skeleton(w));

  // Where in the sentence a word sits, 0..1, to prefer the nearer of two
  // equally good matches (a word that appears twice).
  const at = (i: number, n: number) => (n <= 1 ? 0 : i / (n - 1));

  const take = (t: number, test: (h: number) => boolean) => {
    let best: number | undefined;
    let bestDistance = Infinity;
    for (let h = 0; h < hebrewWords.length; h += 1) {
      if (owner[h] !== undefined || !test(h)) continue;
      const distance = Math.abs(at(t, targets.length) - at(h, hebrewWords.length));
      if (distance < bestDistance) {
        best = h;
        bestDistance = distance;
      }
    }
    if (best !== undefined) {
      owner[best] = t;
      result[t] = { hebrew: bareTrim(shown[best]) };
    }
  };

  const isFunctionWord = (word: string) =>
    FUNCTION_WORDS[language].has(language === "en" ? word.toLowerCase() : fold(word, "ar"));

  // Pass 1: the glossary. Function words are skipped altogether: the
  // glossary pairs them with whatever particle sat nearby (إلى with את).
  targets.forEach((word, t) => {
    if (isFunctionWord(word)) return;
    const variants = targetVariants(word, language);
    take(t, (h) => variants.some((v) => forms[h].has(v)));
  });

  // Pass 2: names and loanwords (Arabic only: English names are not spelled
  // in Hebrew letters by any table here).
  if (language === "ar") {
    targets.forEach((word, t) => {
      if (result[t] || isFunctionWord(word)) return;
      const variants = targetVariants(word, "ar").map(arabicSkeleton).filter((s) => s.length >= 2);
      take(t, (h) => {
        const heb = [skeletons[h], ...hebrewVariants(hebrewWords[h]).map(skeleton)];
        return variants.some((v) => heb.includes(v));
      });
    });
  }

  const positional = (t: number) => !result[t] && !isFunctionWord(targets[t]);

  // Pass 3: order, between anchors, only where the counts agree.
  const anchors: [number, number][] = [[-1, -1]];
  owner.forEach((t, h) => {
    if (t !== undefined) anchors.push([t, h]);
  });
  anchors.sort((a, b) => a[0] - b[0]);
  anchors.push([targets.length, hebrewWords.length]);
  for (let k = 0; k + 1 < anchors.length; k += 1) {
    const [t0, h0] = anchors[k];
    const [t1, h1] = anchors[k + 1];
    if (h1 <= h0) continue; // crossing anchors: the order is not reliable here
    const freeT: number[] = [];
    for (let t = t0 + 1; t < t1; t += 1) {
      if (positional(t)) freeT.push(t);
    }
    const freeH: number[] = [];
    for (let h = h0 + 1; h < h1; h += 1) if (owner[h] === undefined) freeH.push(h);
    if (freeT.length === 0 || freeT.length !== freeH.length) continue;
    freeT.forEach((t, i) => {
      owner[freeH[i]] = t;
      result[t] = { hebrew: bareTrim(shown[freeH[i]]), guess: true };
    });
  }

  // Pass 4: one word left on each side, over the whole sentence. Catches the
  // Arabic verb that opens the sentence where Hebrew puts it second. Two or
  // more leftovers are not paired: Arabic verb-subject order swaps them.
  const restT = targets.map((_, t) => t).filter(positional);
  const restH = hebrewWords.map((_, h) => h).filter((h) => owner[h] === undefined);
  if (restT.length === 1 && restH.length === 1) {
    restT.forEach((t, i) => {
      owner[restH[i]] = t;
      result[t] = { hebrew: bareTrim(shown[restH[i]]), guess: true };
    });
  }

  return result;
}

/** The word as written, without punctuation that the pattern let through. */
function bareTrim(word: string): string {
  return word.replace(/["'׳״-]+$/g, "");
}
