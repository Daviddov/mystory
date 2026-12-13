/**
 * THE ENGINE. Vocalized Arabic in, Hebrew letters with nikud out.
 *
 * Pure and deterministic: no clock, no randomness, no network, no model. The
 * same string in always gives the same string out, which is the only reason
 * any of this is testable. Every letter decision lives in ./convention.ts —
 * this file contains the walk, not the table.
 *
 * ## Vowels are the hard part, so read this before using it
 *
 * Arabic WITH tashkīl can be transliterated mechanically: the vowels are in
 * the input and the job is a transcoding. Arabic WITHOUT tashkīl cannot, by
 * any means, because the vowels are not in the input at all — بيت is "bēt",
 * "bayt" or "buyūt" depending on information the string does not carry. A
 * module that guessed would be wrong often, and a wrong vowel teaches a wrong
 * word, which is worse than teaching nothing.
 *
 * So an unvowelled word comes back with `status: "needs-vowels"`, `hebrew:
 * null` and a list of exactly which letters are missing a vowel. The caller
 * decides what to do (ask the rewrite pipeline for tashkīl, show the Arabic
 * alone, skip the page). Nothing here invents a vowel except the five fixed
 * cases enumerated in `ASSUMPTIONS`, and every one of those is reported in
 * `assumed` so a reviewer can see it.
 *
 * Measured with this module over mystory's 2,301 Arabic-bearing pages (186
 * books, 51,379 running words): 78.8% of pages carry at least one tashkīl
 * mark — the 78% another analysis reported, confirmed — but only 27.2% of
 * pages, and 31.7% of words, are vocalized tightly enough to transliterate at
 * all. Ten books of 186 are transliterable end to end.
 *
 * That gap is the real finding: "has tashkīl" and "has enough tashkīl" are
 * very different numbers. The sharpest case is the 22 Arabic pages that carry
 * narration — the only recorded Arabic in the library. All 22 contain tashkīl
 * marks, and 5 of their 677 words are transliterable, because 114 of their 127
 * marks are shadda, which says nothing about any vowel. So the rewrite
 * pipeline has to PRODUCE tashkīl; there is nothing to inherit.
 *
 * ## Why the diphthongs are the reason the refusal matters
 *
 * The contract's own gold line has بيتُه → בֵּיתֹה (bēto) and كْتير → כְּתִיר
 * (ktīr). Both are a consonant followed by a bare ي. The first is tsere, the
 * second hiriq, and NOTHING in the unvowelled spelling distinguishes them —
 * only the harakah on the preceding letter does (fatha + ي = the Levantine
 * reflex of /ay/, [eː]; kasra + ي = long [iː]). Guess that one wrong and the
 * learner says "bayt" for "bēt" or "ktēr" for "ktīr".
 */
import { rulesFor } from "@learn/lib/lang";
import type { PageText } from "@learn/lib/types";

import {
  ALEF,
  type AssumptionId,
  CONSONANT_BY_CHAR,
  type ConsonantMapping,
  CONVENTION_VERSION,
  DAGESH,
  FINAL_FORMS,
  FINAL_NUN,
  GERESH,
  HE,
  LAMED,
  LONG,
  NIKUD,
  SUN_LETTERS,
  VAV,
  VOWELS,
} from "./convention";

// --------------------------------------------------------------------------
// The language registry is the only place Arabic's shape is declared
// --------------------------------------------------------------------------

const AR = rulesFor("ar");

/**
 * The registry's patterns are `/g`, so they carry a mutable `lastIndex` and
 * are unsafe to share between calls. They are cloned, never redeclared:
 * `src/lib/lang` owns Arabic's mark range and word pattern (ARCHITECTURE rule
 * 1) and this module must not keep a second copy of either.
 */
function clone(re: RegExp, flags: string = re.flags): RegExp {
  return new RegExp(re.source, flags);
}

/** Non-global clone of the registry's mark class, for single-character tests. */
const MARK = AR.marks ? clone(AR.marks, "") : null;

function isMark(ch: string): boolean {
  return MARK !== null && MARK.test(ch);
}

// --------------------------------------------------------------------------
// Tashkīl. Named, because `u.marks.includes("َ")` is unreadable.
// --------------------------------------------------------------------------

const FATHA = "\u064E";
const DAMMA = "\u064F";
const KASRA = "\u0650";
const SHADDA = "\u0651";
const SUKUN = "\u0652";
const FATHATAN = "\u064B";
const DAMMATAN = "\u064C";
const KASRATAN = "\u064D";
/** U+0670, the dagger alif: a long ā written as a mark (هٰذا). */
const DAGGER_ALIF = "\u0670";
/** U+0640, decorative stretching. Carries no sound and is dropped. */
const TATWEEL = "\u0640";

/** Hebrew alef..tav, final forms included — the range `applyFinalForm` scans. */
const HEBREW_FIRST = "א";
const HEBREW_LAST = "ת";

/** Letters that can serve as a mater lectionis rather than a consonant. */
const MATERS = new Set(["ا", "ى", "و", "ي", "ة", "ه"]);

const ALIF = "ا";
const ALIF_MAQSURA = "ى";
const WAW = "و";
const YA = "ي";
const TA_MARBUTA = "ة";
const HA = "ه";
const LAM = "ل";
const ALIF_HAMZA_BELOW = "إ";
const ALIF_MADDA = "آ";

// --------------------------------------------------------------------------
// Public shapes
// --------------------------------------------------------------------------

export type TranslitStatus = "ok" | "needs-vowels";

/** One letter whose vowel is neither written nor deducible. */
export interface MissingVowel {
  /** Position of the letter inside the word, counting letters only (0-based). */
  letterIndex: number;
  letter: string;
  /** The letter's name from the convention table, e.g. "ṣād". */
  name: string;
}

export interface TranslitWord {
  /** The Arabic word exactly as it appeared in the input. */
  arabic: string;
  /** Hebrew with nikud, or null when the word could not be transliterated. */
  hebrew: string | null;
  status: TranslitStatus;
  /** Empty when `status` is "ok". Never partially filled on success. */
  missing: MissingVowel[];
  /** Which of the five fixed vowel assumptions fired. Usually empty. */
  assumed: AssumptionId[];
}

export interface TranslitText {
  status: TranslitStatus;
  /**
   * The whole line with its punctuation, or null if ANY word needs vowels.
   * Null rather than a partial line: half a transliterated sentence read aloud
   * is a mispronounced sentence, and `words` is there for a caller that wants
   * to show what it has.
   */
  text: string | null;
  /**
   * One entry per Arabic word, in input order, so `words[n]` is the nth
   * Arabic word and `words[n].hebrew` is the nth Hebrew word. The reading view
   * highlights and plays single words off this alignment; it is produced by a
   * single pass of the registry's word pattern over the input, so the two
   * sides cannot drift.
   */
  words: TranslitWord[];
  assumed: AssumptionId[];
  /** The convention that produced this. See CONVENTION_VERSION. */
  convention: number;
}

// --------------------------------------------------------------------------
// Parsing: letters, each carrying the marks that follow it
// --------------------------------------------------------------------------

interface Unit {
  letter: string;
  marks: string;
}

function parse(word: string): Unit[] {
  const units: Unit[] = [];
  for (const ch of word) {
    if (ch === TATWEEL) continue;
    if (isMark(ch)) {
      if (units.length > 0) units[units.length - 1].marks += ch;
      continue;
    }
    units.push({ letter: ch, marks: "" });
  }
  return units;
}

type Harakah = "a" | "i" | "u" | null;

function harakahOf(u: Unit): Harakah {
  if (u.marks.includes(FATHA)) return "a";
  if (u.marks.includes(KASRA)) return "i";
  if (u.marks.includes(DAMMA)) return "u";
  return null;
}

function tanwinOf(u: Unit): Harakah {
  if (u.marks.includes(FATHATAN)) return "a";
  if (u.marks.includes(KASRATAN)) return "i";
  if (u.marks.includes(DAMMATAN)) return "u";
  return null;
}

const hasSukun = (u: Unit) => u.marks.includes(SUKUN);
const hasShadda = (u: Unit) => u.marks.includes(SHADDA);
const hasDaggerAlif = (u: Unit) => u.marks.includes(DAGGER_ALIF);
/** No harakah, no tanwīn, no shadda — a letter that is merely spelled. */
const isBare = (u: Unit) => harakahOf(u) === null && tanwinOf(u) === null && !hasShadda(u);

/**
 * Is the kasra on letter `i` in a word-final CLOSED syllable? That is the one
 * context where the convention writes segol rather than hiriq — see
 * VOWELS.kasraFinalClosed for why, and for the risk.
 */
function isFinalClosed(units: Unit[], i: number): boolean {
  if (i + 2 !== units.length) return false;
  const nx = units[i + 1];
  if (MATERS.has(nx.letter)) return false;
  return isBare(nx);
}

/** Base letter, then the vowel point, then dagesh, then geresh: NFC order. */
function spell(m: ConsonantMapping, vowel: string): string {
  return m.hebrew + vowel + (m.dagesh ? DAGESH : "") + (m.geresh ? GERESH : "");
}

/**
 * Swap the word's last Hebrew base letter for its final form. Done on the
 * finished word rather than per letter, because gemination can put the final
 * letter there (أُمّ → אֻמְם) and because a word that ends in a mater keeps a
 * medial letter before it (بيتُه → בֵּיתֹה, not בֵּיתֹם-style nonsense).
 */
function applyFinalForm(word: string): string {
  for (let k = word.length - 1; k >= 0; k -= 1) {
    const ch = word[k];
    if (ch >= HEBREW_FIRST && ch <= HEBREW_LAST) {
      const fin = FINAL_FORMS.get(ch);
      return fin === undefined ? word : word.slice(0, k) + fin + word.slice(k + 1);
    }
  }
  return word;
}

// --------------------------------------------------------------------------
// The walk
// --------------------------------------------------------------------------

interface Conversion {
  hebrew: string;
  missing: MissingVowel[];
  assumed: Set<AssumptionId>;
}

/** ع ب ل ف ك: the one-letter particles that fuse to the article in speech. */
const PROCLITIC_LETTERS = "\u0639\u0628\u0644\u0641\u0643";

/**
 * THE ARTICLE BEHIND A FUSED PROCLITIC, removed from the units before anything
 * else looks at them.
 *
 * عالبيت is عَ + الْبَيْت, and in speech the article's alif is not there at all:
 * ʿal-bēt, never ʿa-al-bēt. Written لـ + الـ the alif is already gone on the
 * page too and only the doubled lām is left (لَلْشَجَرَة). Either way, once the
 * elided alif is dropped — and the lām with it before a sun letter, where it
 * assimilates — the ordinary conversion below produces the right word with no
 * special case anywhere in it: the proclitic keeps its own vowel through the
 * normal path, and the sun letter's own shadda does the gemination.
 *
 * Without this the article rule fires word-initially only, so عَالْرَّاس came
 * out עַאלְרְרַאס — ʿal-rrās, which keeps a lām nobody pronounces and doubles
 * the ر as well.
 */
function elideProcliticArticle(units: Unit[]): { units: Unit[]; found: boolean } {
  if (units.length > 3 && PROCLITIC_LETTERS.includes(units[0].letter) && !hasSukun(units[0])) {
    // عَالْـ : proclitic, the article's bare alif, its bare lām, then the noun.
    if (
      units[1].letter === ALIF && units[1].marks === "" &&
      units[2].letter === LAM && isBare(units[2]) &&
      SUN_LETTERS.includes(units[3].letter)
    ) {
      // Only the lām goes, and only before a sun letter. The alif stays: how
      // long the vowel before the article is, is a question about this
      // dialect that the recorded sample already answered (عَالْبَيْت is
      // transcribed עַאלְבֵּית), and nothing here is entitled to re-answer it.
      // The assimilation is not that kind of question — the lām is simply not
      // pronounced, word-initially or behind a proclitic.
      return { units: [units[0], units[1], ...units.slice(3)], found: true };
    }
  }
  // لَلْـ : the lām proclitic, written without the article's alif.
  if (
    units.length > 2 &&
    units[0].letter === LAM &&
    !hasSukun(units[0]) &&
    units[0].marks !== "" &&
    units[1].letter === LAM &&
    isBare(units[1]) &&
    SUN_LETTERS.includes(units[2].letter)
  ) {
    return { units: [units[0], ...units.slice(2)], found: true };
  }
  return { units, found: false };
}

function convert(input: Unit[]): Conversion {
  const out: string[] = [];
  const missing: MissingVowel[] = [];
  const assumed = new Set<AssumptionId>();
  const elided = elideProcliticArticle(input);
  const units = elided.units;
  const n = units.length;
  let i = 0;
  /** Set by the article's sun-letter assimilation: double the next letter. */
  let geminateNext = false;
  if (elided.found) assumed.add("article");

  // The definite article. Recognized only on a bare alif + a lām with no
  // harakah and no shadda, which excludes إلى, ألف and الّذي.
  if (
    n > 2 &&
    units[0].letter === ALIF &&
    units[0].marks === "" &&
    units[1].letter === LAM &&
    isBare(units[1])
  ) {
    assumed.add("article");
    out.push(ALEF + NIKUD.patah);
    if (SUN_LETTERS.includes(units[2].letter)) geminateNext = true;
    else out.push(LAMED + NIKUD.sheva);
    i = 2;
  }

  // The conjunction: وْ at the head of a word, or و standing alone.
  if (i === 0 && units[0].letter === WAW && (hasSukun(units[0]) || (n === 1 && units[0].marks === ""))) {
    assumed.add("conjunction-u");
    out.push(VAV + DAGESH);
    i = 1;
  }

  while (i < n) {
    const u = units[i];
    const ch = u.letter;
    const map = CONSONANT_BY_CHAR.get(ch);

    // Not an Arabic letter (a digit, a stray Latin character): passed through
    // untouched rather than dropped, so the caller can see what happened.
    if (map === undefined) {
      out.push(ch);
      i += 1;
      continue;
    }

    // A mater reached on its own means the letter before it did not claim it,
    // because that letter's own vowel was already long: حَيَاة, قَالُوا.
    if (ch === TA_MARBUTA) {
      out.push(HE);
      i += 1;
      continue;
    }
    if (i > 0 && (ch === ALIF || ch === ALIF_MAQSURA) && isBare(u) && !hasSukun(u)) {
      const prev = out[out.length - 1] ?? "";
      const afterLongU = prev.endsWith(VAV + DAGESH) || prev.endsWith(VAV + NIKUD.holam);
      if (!(i === n - 1 && afterLongU)) out.push(ALEF);
      i += 1;
      continue;
    }
    if (i > 0 && ch === HA && i === n - 1 && isBare(u) && !hasSukun(u)) {
      out.push(HE);
      i += 1;
      continue;
    }

    const nx = i + 1 < n ? units[i + 1] : undefined;
    let h = harakahOf(u);
    const sukun = hasSukun(u);
    const shadda = hasShadda(u) || geminateNext;
    geminateNext = false;

    let vowel: string | null = null;
    let tail = "";
    let consumed = 0;

    // إ is hamza + kasra by definition, so a missing kasra is not unknown.
    if (ch === ALIF_HAMZA_BELOW && h === null && tanwinOf(u) === null) {
      h = "i";
      assumed.add("hamza-kasra");
    }
    // آ and the dagger alif each carry their own long ā.
    if (ch === ALIF_MADDA || hasDaggerAlif(u)) {
      h = "a";
      tail = ALEF;
    }

    // Tanwīn. The contract says case endings and tanwīn disappear in the
    // rewrite, so this should be dead code on `ar-spoken`; it is here because
    // أبداً survives in the dialect and because silently dropping a mark is
    // never the right answer. Written either on the consonant or on the alif
    // that follows it.
    const tanwin = tanwinOf(u) ?? (nx !== undefined && (nx.letter === ALIF || nx.letter === ALIF_MAQSURA) ? tanwinOf(nx) : null);
    if (tanwin !== null) {
      vowel = tanwin === "a" ? VOWELS.fatha : tanwin === "i" ? VOWELS.kasra : VOWELS.damma;
      tail = FINAL_NUN;
      if (nx !== undefined && (nx.letter === ALIF || nx.letter === ALIF_MAQSURA)) consumed = 1;
    }

    // Long vowels and diphthongs. A mater only counts as one when the letter
    // before it says which vowel it is; a bare ي after a bare consonant is
    // exactly the case this module refuses.
    if (vowel === null && tail === "" && nx !== undefined && isBare(nx)) {
      const nxIsLast = i + 2 === n;
      if ((nx.letter === ALIF || nx.letter === ALIF_MAQSURA) && h === "a") {
        vowel = LONG.aa.vowel;
        tail = LONG.aa.mater;
        consumed = 1;
      } else if (nx.letter === YA && h === "i") {
        vowel = LONG.ii.vowel;
        tail = LONG.ii.mater;
        consumed = 1;
      } else if (nx.letter === YA && h === "a") {
        vowel = LONG.ee.vowel;
        tail = LONG.ee.mater;
        consumed = 1;
      } else if (nx.letter === WAW && h === "u") {
        vowel = LONG.uu.vowel;
        tail = LONG.uu.mater;
        consumed = 1;
      } else if (nx.letter === WAW && h === "a") {
        vowel = LONG.oo.vowel;
        tail = LONG.oo.mater;
        consumed = 1;
      } else if (nx.letter === TA_MARBUTA && nxIsLast) {
        if (h === null) {
          h = "a";
          assumed.add("ta-marbuta");
        }
        tail = HE;
        consumed = 1;
      } else if (nx.letter === HA && nxIsLast && !hasSukun(nx)) {
        // The 3ms possessive suffix. Levantine says -o, not -u (بيتو bēto),
        // and the gold sample writes holam for it twice.
        if (h === "u") vowel = NIKUD.holam;
        tail = HE;
        consumed = 1;
      }
    }

    const endsWord = i + 1 + consumed >= n;

    if (vowel === null) {
      if (h === "a") {
        vowel = VOWELS.fatha;
      } else if (h === "i") {
        vowel = consumed === 0 && isFinalClosed(units, i) ? VOWELS.kasraFinalClosed : VOWELS.kasra;
      } else if (h === "u") {
        vowel = VOWELS.damma;
      } else if (sukun) {
        // Hebrew does not write a silent sheva on a final letter: וּבַּאבּ.
        vowel = endsWord ? "" : VOWELS.sukun;
      } else if (endsWord && tail === "") {
        vowel = "";
        assumed.add("final-sukun");
      } else {
        // Reached with a mater still to come: a silent ה after a vowelless
        // consonant is meaningless, so تِمّه without its damma is refused
        // rather than rendered as תִמְמה. The suffix vowel is the word.
        vowel = "";
        missing.push({ letterIndex: i, letter: ch, name: map.name });
      }
    }

    if (shadda) out.push(spell(map, VOWELS.sukun));
    out.push(spell(map, vowel) + tail);
    i += 1 + consumed;
  }

  return { hebrew: applyFinalForm(out.join("")), missing, assumed };
}

// --------------------------------------------------------------------------
// Public API
// --------------------------------------------------------------------------

/**
 * Transliterate ONE Arabic word. The reading view plays and highlights single
 * words, so this is the unit; `transliterateText` is a walk over it.
 *
 * Input may carry tashkīl in any mark order — it is normalized to NFC first,
 * which is also the order of the output.
 */
export function transliterateWord(word: string): TranslitWord {
  const units = parse(word.normalize("NFC"));
  if (units.length === 0) {
    return { arabic: word, hebrew: "", status: "ok", missing: [], assumed: [] };
  }
  const { hebrew, missing, assumed } = convert(units);
  const ok = missing.length === 0;
  return {
    arabic: word,
    hebrew: ok ? hebrew : null,
    status: ok ? "ok" : "needs-vowels",
    missing,
    assumed: [...assumed],
  };
}

/** Arabic punctuation a Hebrew reader would stumble over. */
const PUNCTUATION: ReadonlyMap<string, string> = new Map([
  ["\u060C", ","],
  ["\u061B", ";"],
  ["\u061F", "?"],
  ["\u066B", "."],
  ["\u066C", ","],
  [TATWEEL, ""],
]);

function betweenWords(gap: string): string {
  let out = "";
  for (const ch of gap) out += PUNCTUATION.get(ch) ?? ch;
  return out;
}

/**
 * Transliterate a line of Arabic, keeping the words aligned: the nth entry of
 * `words` is the nth Arabic word of the input and carries both sides of it.
 * Whitespace and punctuation between words are preserved in `text`.
 *
 * `text` is null if any one word needs vowels — see TranslitText.text.
 */
export function transliterateText(text: string): TranslitText {
  const re = clone(AR.word, AR.word.flags.includes("g") ? AR.word.flags : `${AR.word.flags}g`);
  const words: TranslitWord[] = [];
  const pieces: string[] = [];
  let last = 0;
  let m = re.exec(text);
  while (m !== null) {
    pieces.push(betweenWords(text.slice(last, m.index)));
    const word = transliterateWord(m[0]);
    words.push(word);
    pieces.push(word.hebrew ?? "");
    last = m.index + m[0].length;
    if (m[0].length === 0) re.lastIndex += 1;
    m = re.exec(text);
  }
  pieces.push(betweenWords(text.slice(last)));

  const failed = words.some((w) => w.status !== "ok");
  const assumed = new Set<AssumptionId>();
  for (const w of words) for (const a of w.assumed) assumed.add(a);

  return {
    status: failed ? "needs-vowels" : "ok",
    text: failed ? null : pieces.join(""),
    words,
    assumed: [...assumed],
    convention: CONVENTION_VERSION,
  };
}

/**
 * Does this word carry enough tashkīl to be transliterated? The question the
 * rewrite pipeline and the corpus survey both need, and the honest version of
 * "does it have tashkīl" — a word can carry marks and still be unreadable.
 */
export function isVocalized(word: string): boolean {
  return transliterateWord(word).status === "ok";
}

/**
 * Fill `PageText.translit` for one variety, which is where the contract keeps
 * this module's output (`Page.translations["ar-spoken"].translit`).
 *
 * Returns the input UNCHANGED when the text cannot be transliterated, rather
 * than storing a half line or an empty string: an absent `translit` means "the
 * reader shows the Arabic alone", which is correct, and an empty one would
 * mean "this page has no transliteration", which is a different claim. Use
 * `transliterateText` directly when you need to know why it was refused.
 */
export function withTranslit(variety: PageText): PageText {
  const result = transliterateText(variety.text);
  return result.text === null ? variety : { ...variety, translit: result.text };
}

/** The letters of `text` that stand in the way, word by word. For review. */
export function missingVowels(text: string): { word: string; missing: MissingVowel[] }[] {
  return transliterateText(text)
    .words.filter((w) => w.missing.length > 0)
    .map((w) => ({ word: w.arabic, missing: w.missing }));
}
