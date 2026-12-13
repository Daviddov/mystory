/**
 * Per-page validation. The prompt asks the model to keep the structure; this
 * decides whether it did.
 *
 * The split between the two kinds of finding matters:
 *
 *   REJECTION — a structural breach. The page goes to the draft's `rejected`
 *     list with a reason, is NOT written as a row, and is NOT marked done, so
 *     the next run tries it again. Nothing that fails here can be promoted,
 *     because it never reaches a row.
 *   WARNING — a quality smell a human should look at: a leftover tanwīn, an
 *     Egyptian or Gulf word, a line that came back identical to the MSA. The
 *     row is kept and carries the warning, because a machine cannot be
 *     trusted to tell "wrong dialect" from "a word this dialect shares", and
 *     throwing the page away would hide it from the reviewer instead of
 *     showing it to them.
 *
 * Nothing here judges meaning. Meaning is what review is for.
 */

/** Arabic letters, including the extended ranges used for Persian/Urdu forms. */
const ARABIC_LETTER = /[ؠ-يٮ-ۓۺ-ۿ]/g;
/** Hebrew letters. Present in a rewrite means the model answered in the wrong script. */
const HEBREW_LETTER = /[א-ת]/g;
const LATIN_LETTER = /[A-Za-z]/g;
/** Tashkīl, dagger alif and tatweel — the same class src/lib/lang strips for Arabic. */
const ARABIC_MARKS = /[ً-ْٰـ]/g;
/** The three tanwīn marks: case endings the spoken register drops. */
const TANWIN = /[ًٌٍ]/g;
/**
 * Single-character versions for `.test()`. The counting regexes above carry /g,
 * and a /g regex remembers where it stopped: calling .test() on one walks
 * through the string and answers differently each time. These do not.
 */
const ONE_ARABIC_LETTER = /[ؠ-يٮ-ۓۺ-ۿ]/;
const ONE_MARK = /[ً-ْٰـ]/;
/** A mark that says how a consonant is said: fatha, damma, kasra, sukun — or, phonetically, a tanwīn. */
const SAYS_A_VOWEL = /[ً-ِْ]/;
const SHADDA = "ّ";
/** Letters that are a long vowel in their own right and need no mark. */
const LONG_VOWEL_LETTERS = new Set(["ا", "آ", "أ", "إ", "ى"]);
const KASRA = "ِ";
const DAMMA = "ُ";
const YA = "ي";
const WAW = "و";
const HA = "ه";
const LAM = "ل";
const ALIF = "ا";

/** Sentence terminators, Arabic and Latin, plus the line break a poem page uses. */
const SENTENCE_SPLIT = /[.!?؟۔‼⁉\n]+/;

function count(text: string, pattern: RegExp): number {
  return (text.match(pattern) ?? []).length;
}

/** Letters only: the comparison that is not thrown off by vocalization or punctuation. */
function letters(text: string): number {
  return count(text, ARABIC_LETTER);
}

/**
 * How many sentences a page holds. Terminators, not grammar: a page with no
 * terminator at all counts as one sentence, which is what a children's book
 * page usually is.
 */
export function countSentences(text: string): number {
  const parts = text
    .split(SENTENCE_SPLIT)
    .map((part) => part.trim())
    .filter((part) => letters(part) > 0);
  return Math.max(parts.length, 1);
}

export interface Vocalization {
  /** Consonants that must carry a mark. */
  needed: number;
  /** How many do. */
  marked: number;
  /** 0..1. 1 means every consonant that needs one carries a mark. */
  ratio: number;
  /** The words missing at least one, in order, de-duplicated. */
  unmarked: string[];
}

/**
 * How completely a line is pointed — which is not the same question as "does
 * it contain any tashkīl", and that difference is the whole reason this check
 * exists. 78.8% of the corpus's Arabic pages carry a mark; 27.2% can be
 * transliterated whole.
 *
 * A consonant needs a mark unless it is word-final (bare is allowed there), is
 * an alif, or is a و / ي acting as a long vowel after a damma / kasra. A
 * shadda does NOT count: it doubles a consonant and says nothing about the
 * vowel, which is how 114 shadda marks on the narrated pages produced 5
 * transliterable words out of 677.
 *
 * Calibrated against the contract: its gold `spoken` column scores 0.36-0.57
 * and the converter refuses all three lines; the same three lines fully
 * pointed score 0.92-1.00.
 */
export function vocalization(text: string): Vocalization {
  let needed = 0;
  let marked = 0;
  const unmarked: string[] = [];

  for (const word of text.split(/\s+/)) {
    const chars = [...word];
    const letterPositions: number[] = [];
    for (const [index, char] of chars.entries()) if (ONE_ARABIC_LETTER.test(char)) letterPositions.push(index);
    const lastLetter = letterPositions[letterPositions.length - 1];
    for (const index of letterPositions) {
      const char = chars[index];
      if (index === lastLetter) continue;
      if (LONG_VOWEL_LETTERS.has(char)) continue;
      const previous = chars[index - 1] ?? "";
      if ((char === YA && previous === KASRA) || (char === WAW && previous === DAMMA)) continue;
      needed += 1;
      const following = chars.slice(index + 1, index + 3).join("").split(SHADDA).join("");
      if (SAYS_A_VOWEL.test(following)) marked += 1;
      else if (!unmarked.includes(word)) unmarked.push(word);
    }
  }
  return { needed, marked, ratio: needed === 0 ? 1 : marked / needed, unmarked };
}

/** Below this the rewrite cannot be transliterated at all, so it is not a rewrite. */
export const MIN_VOCALIZATION = 0.6;
/** Below this some words are unreadable; the row is kept and the reviewer is told which. */
export const WARN_VOCALIZATION = 0.95;

/**
 * Fused proclitics whose lām carries no mark. عالبيت, بالزاوية, عالراس are how
 * Levantine is really written and the pipeline keeps them fused — but the
 * converter's article rule only fires word-initially, so the lām must carry
 * its own sukun: عالْبَيْت. Flagged only when the lām has no mark at all, which
 * keeps قالَت and every other alif-lām inside an ordinary word out of it.
 */
export function fusedProcliticWithoutSukun(text: string): string[] {
  const offenders: string[] = [];
  for (const word of text.split(/\s+/)) {
    // Punctuation is dropped first, exactly as `unvowelledBeforeFinalHa` does
    // it below, and for the same reason. The scan asks whether a lām has
    // something AFTER it, and a trailing "." answered yes: أَجْيَال. was
    // reported as a fused proclitic while أَجْيَال was not, so an ordinary
    // word ending a sentence raised a warning about a feature it does not
    // have. A reviewer who learns to skip these stops reading the real ones.
    const chars = [...word].filter((char) => ONE_ARABIC_LETTER.test(char) || ONE_MARK.test(char));
    for (let index = 1; index < chars.length - 1; index += 1) {
      if (chars[index] !== LAM || chars[index - 1] !== ALIF) continue;
      const following = chars[index + 1] ?? "";
      if (following === "" || ONE_MARK.test(following)) continue;
      if (!offenders.includes(word)) offenders.push(word);
    }
  }
  return offenders;
}

/**
 * A word ending in a silent ه whose consonant before it carries no vowel —
 * تِمّه, which the converter refuses, because the suffix vowel IS the word.
 */
export function unvowelledBeforeFinalHa(text: string): string[] {
  const offenders: string[] = [];
  for (const raw of text.split(/\s+/)) {
    const chars = [...raw].filter((char) => ONE_ARABIC_LETTER.test(char) || ONE_MARK.test(char));
    if (chars[chars.length - 1] !== HA || chars.length < 3) continue;
    let index = chars.length - 2;
    const marks: string[] = [];
    while (index >= 0 && ONE_MARK.test(chars[index])) {
      marks.push(chars[index]);
      index -= 1;
    }
    if (index < 0) continue;
    if (!marks.some((mark) => SAYS_A_VOWEL.test(mark)) && !offenders.includes(raw)) offenders.push(raw);
  }
  return offenders;
}

/** The terminator a page ends on, so a question does not come back a statement. */
function finalPunctuation(text: string): string {
  const trimmed = text.trimEnd();
  const last = trimmed.slice(-1);
  return /[.!?؟۔]/.test(last) ? last : "";
}

/** A rewrite shorter or longer than this fraction of its source is a retelling, not a rewrite. */
const MIN_LENGTH_RATIO = 0.45;
const MAX_LENGTH_RATIO = 1.9;
/** Below this many letters the ratio is noise, so short pages get an absolute allowance instead. */
const RATIO_FLOOR_LETTERS = 12;
const SHORT_PAGE_SLACK = 8;

/** Words that are not Levantine. Matched as whole words; each is a warning, never a rejection. */
const OFF_DIALECT: readonly { word: RegExp; note: string }[] = [
  { word: /(^|\s)دي(\s|$|[.,!?،؟])/u, note: "Egyptian دي (Levantine: هاي/هاد)" },
  { word: /(^|\s)ايه(\s|$|[.,!?،؟])/u, note: "Egyptian ايه (Levantine: شو)" },
  { word: /عشان/u, note: "Egyptian عشان (Levantine: لأن/لإنه)" },
  { word: /دلوقت/u, note: "Egyptian دلوقتي (Levantine: هلق)" },
  { word: /عاي[زة]/u, note: "Egyptian عايز (Levantine: بدي)" },
  { word: /ازاي/u, note: "Egyptian ازاي (Levantine: كيف)" },
  { word: /خالص/u, note: "Egyptian خالص (Levantine: كتير)" },
  { word: /(^|\s)زي(\s|$|[.,!?،؟])/u, note: "Egyptian زي (Levantine: متل)" },
  { word: /(^|\s)وش(\s|$|[.,!?،؟])/u, note: "Gulf وش (Levantine: شو)" },
  { word: /شلون/u, note: "Gulf/Iraqi شلون (Levantine: كيف)" },
  { word: /أبغى|ابغى/u, note: "Gulf أبغى (Levantine: بدي)" },
];

/** MSA the rewrite was supposed to replace. Warnings: a quotation may legitimately keep one. */
const MSA_RESIDUE: readonly { word: RegExp; note: string }[] = [
  { word: /جدا[ً]?(\s|$)|جِدًّا/u, note: "جداً survived (expected كتير)" },
  { word: /يوجد/u, note: "MSA يوجد (spoken: في/فيه)" },
  { word: /(^|\s)ليس(\s|$)/u, note: "MSA ليس (spoken: ما/مش)" },
  { word: /(^|\s)لم(\s|$)/u, note: "MSA لم (spoken: ما + past)" },
  { word: /(^|\s)هل(\s|$)/u, note: "MSA هل (spoken: no particle, intonation)" },
  { word: /الآن/u, note: "MSA الآن (spoken: هلق)" },
];

export interface PageVerdict {
  ok: boolean;
  /** Set when `ok` is false. The reason that goes in the draft's `rejected` list. */
  reason?: string;
  warnings: string[];
}

/**
 * One page in, one page out. `ar` is the MSA the rewrite came from.
 *
 * The page-count and page-numbering checks are not here: they are properties
 * of a whole book answer and live in the runner, which rejects every page of a
 * book whose answer does not line up.
 */
export function validatePage(ar: string, spoken: unknown): PageVerdict {
  const warnings: string[] = [];

  if (typeof spoken !== "string") return { ok: false, reason: `not a string (${typeof spoken})`, warnings };
  const text = spoken.trim();
  if (text === "") return { ok: false, reason: "empty rewrite", warnings };

  // Hebrew first: an answer written in Hebrew letters has no Arabic at all, and
  // "wrong script" tells the reviewer more than "no Arabic letters".
  const hebrew = count(text, HEBREW_LETTER);
  if (hebrew > 0) {
    return { ok: false, reason: `${hebrew} Hebrew letters in the rewrite — wrong script (transliteration is a later step)`, warnings };
  }

  const arabic = letters(text);
  if (arabic === 0) return { ok: false, reason: "no Arabic letters in the rewrite", warnings };
  // Latin letters are judged against the source, not banned. 11 Arabic pages
  // in this corpus legitimately contain some — an onomatopoeia spelled
  // "Crrraaaaaackkk!", a publisher's name — and a faithful rewrite keeps them.
  // More Latin than the source has is the model talking ("Note:", "page 3").
  const latin = count(text, LATIN_LETTER);
  const sourceLatin = count(ar, LATIN_LETTER);
  if (latin > sourceLatin) {
    return {
      ok: false,
      reason: `${latin} Latin letters in the rewrite where the MSA has ${sourceLatin} — expected Arabic script`,
      warnings,
    };
  }
  if (sourceLatin > 0) {
    // One page of the 2,372 is a credits page rather than story text; this is
    // how a reviewer is told to look at it.
    warnings.push(`the MSA contains ${sourceLatin} Latin letters — check it is story text, not a credits page`);
  }

  const sourceSentences = countSentences(ar);
  const outSentences = countSentences(text);
  if (outSentences !== sourceSentences) {
    return {
      ok: false,
      reason: `sentence count changed: ${sourceSentences} in, ${outSentences} out`,
      warnings,
    };
  }

  const sourceLetters = letters(ar);
  if (sourceLetters >= RATIO_FLOOR_LETTERS) {
    const ratio = arabic / sourceLetters;
    if (ratio < MIN_LENGTH_RATIO || ratio > MAX_LENGTH_RATIO) {
      return {
        ok: false,
        reason: `length ratio ${ratio.toFixed(2)} outside ${MIN_LENGTH_RATIO}-${MAX_LENGTH_RATIO} (${sourceLetters} letters in, ${arabic} out)`,
        warnings,
      };
    }
  } else if (Math.abs(arabic - sourceLetters) > SHORT_PAGE_SLACK) {
    return {
      ok: false,
      reason: `short page changed length by ${Math.abs(arabic - sourceLetters)} letters (allowed ${SHORT_PAGE_SLACK})`,
      warnings,
    };
  }

  const sourceEnd = finalPunctuation(ar);
  const outEnd = finalPunctuation(text);
  if (sourceEnd !== "" && outEnd !== "" && sourceEnd !== outEnd) {
    warnings.push(`ends in "${outEnd}" where the MSA ends in "${sourceEnd}"`);
  }

  if (text.replace(ARABIC_MARKS, "") === ar.replace(ARABIC_MARKS, "")) {
    warnings.push("identical to the MSA once the tashkīl is removed — nothing was rewritten");
  }
  const tanwin = count(text, TANWIN);
  if (tanwin > 0) warnings.push(`${tanwin} tanwīn mark(s) left in (case endings should be gone)`);

  for (const { word, note } of OFF_DIALECT) if (word.test(text)) warnings.push(note);
  for (const { word, note } of MSA_RESIDUE) if (word.test(text)) warnings.push(note);

  // The Hebrew transliteration is derived from this text by rule, so an
  // unpointed rewrite is not a rewrite needing polish — it is one the next
  // step cannot read at all. This is the only vocalization REJECTION.
  const pointing = vocalization(text);
  if (pointing.ratio < MIN_VOCALIZATION) {
    return {
      ok: false,
      reason:
        `not vocalized: ${pointing.marked}/${pointing.needed} consonants carry a mark ` +
        `(${pointing.ratio.toFixed(2)}, floor ${MIN_VOCALIZATION}) — e.g. ${pointing.unmarked.slice(0, 4).join(" ")}`,
      warnings,
    };
  }
  if (pointing.ratio < WARN_VOCALIZATION) {
    warnings.push(
      `partly vocalized (${pointing.ratio.toFixed(2)}): ${pointing.unmarked.slice(0, 6).join(" ")} — untransliterable as written`,
    );
  }
  // The converter refuses both of the next two, so a row carrying one cannot
  // be promoted until it is fixed. They are warnings and not rejections
  // because the text is otherwise sound, and a reviewer adds a missing mark
  // far faster than re-calling a whole book buys a new line.
  const fused = fusedProcliticWithoutSukun(text);
  if (fused.length > 0) {
    warnings.push(`fused proclitic without the sukun on its lām: ${fused.slice(0, 4).join(" ")} (write عالْبَيْت)`);
  }
  const finalHa = unvowelledBeforeFinalHa(text);
  if (finalHa.length > 0) {
    warnings.push(`silent final ه after an unvowelled consonant: ${finalHa.slice(0, 4).join(" ")} (write تِمُّه)`);
  }

  return { ok: true, warnings };
}
