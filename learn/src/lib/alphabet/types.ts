/**
 * THE SHAPES of the alphabet module. Data only: no React, no stylesheet, no
 * string of Hebrew, Arabic or English prose.
 *
 * WHAT THIS MODULE IS FOR. A learner of this product is shown Arabic words
 * from the first lesson and is never taught the script they are written in.
 * The transliteration module (`src/lib/translit`) is what makes that bearable
 * — a Hebrew speaker can read the word aloud from Hebrew letters — and
 * docs/ARABIC-SPOKEN.md is explicit that reading the Arabic itself is "a later
 * level". This module is that later level: the 28 letters, as shapes, in the
 * order the script is actually learned.
 *
 * WHAT IT DOES NOT DECIDE. Not one Hebrew letter is written in this folder.
 * The Hebrew column, every letter's name and the Levantine sound all come from
 * `src/lib/translit/convention.ts`, which is the project's single source of
 * truth for them and has already weighed every contested row (notably ق → א
 * and the merger of ث ذ ض ظ into their spoken equivalents). `./index.ts` reads
 * that table; a letter the table does not carry arrives here with
 * `hebrew: null` rather than with a guess.
 *
 * WHAT IT DOES DECIDE, because the convention has nothing to say about it:
 * which letters share a skeleton, where the dots sit, and which letters refuse
 * to join the letter after them. Those are facts about the script, they are in
 * `./letters.ts`, and they are what a reader needs in order to tell ب from ت
 * from ث.
 */
import type { LanguageCode } from "@learn/lib/lang";

/**
 * A SHAPE FAMILY: letters drawn with the same skeleton, told apart by their
 * dots (and, in one case, by nothing else at all).
 *
 * This is how the script is learned, and it is not the alphabetical order. A
 * learner who meets ب, ت and ث together learns one shape and three dot
 * patterns; a learner who meets them eight letters apart learns three letters
 * and then confuses them for a year.
 *
 * Nine families have more than one member — ب ت ث / ج ح خ / د ذ / ر ز / س ش /
 * ص ض / ط ظ / ع غ / ف ق — and the remaining eight letters are families of one,
 * carried here anyway so that every letter has a family and nothing has to
 * special-case "the ones left over".
 *
 * Ids are the family's own letter name, in ASCII, so a file can be read
 * without a bidi-aware editor.
 */
export type ShapeFamilyId =
  | "alif"
  | "baa"
  | "jiim"
  | "daal"
  | "raa"
  | "siin"
  | "saad"
  | "taa"
  | "ayn"
  | "faa"
  | "kaaf"
  | "laam"
  | "miim"
  | "nuun"
  | "haa"
  | "waaw"
  | "yaa";

/** Where a letter's dots sit. `null` where it has none. */
export type DotPosition = "above" | "below";

/**
 * The dots, which are the whole of the difference inside a family.
 *
 * `count` is 0..3 because Arabic has no letter with more than three, and
 * `position` is null exactly when `count` is 0 — an invariant the test pins
 * rather than a convention a reader has to remember.
 */
export interface DotPattern {
  count: 0 | 1 | 2 | 3;
  position: DotPosition | null;
}

/**
 * THE FOUR POSITIONAL FORMS, as text a browser can render.
 *
 * NOT TYPED OUT AS GLYPHS, and not taken from the Arabic Presentation Forms
 * block. Each form here is the letter itself plus ZERO WIDTH JOINER on the
 * side that is meant to be joined (see ./forms.ts), which is the standard way
 * to show one letter in one position: the shaping is done by the font at
 * render time, so nothing in this module can be a mis-typed glyph, and a
 * letter whose shape is rare or unfamiliar is still right because no human
 * chose it.
 *
 * `isolated` is the bare letter, which is also the form a lesson, a keyboard
 * and `convention.ts` all key on.
 */
export interface LetterForms {
  isolated: string;
  initial: string;
  medial: string;
  final: string;
}

/**
 * One letter of the alphabet, as the lessons need it.
 *
 * `hebrew`, `name` and `levantine` are READ FROM the convention table and are
 * not written here; see this file's header and `./index.ts`.
 */
export interface AlphabetLetter {
  /** The letter, one codepoint. Also the key everything else uses. */
  arabic: string;
  /**
   * Its name, from `convention.ts` — "bāʾ", "ṣād", romanized as that file
   * romanizes it, which is also what its error messages and the review screen
   * use. Null where the convention has no row for the letter.
   */
  name: string | null;
  /** 1-based position in the alphabet, in the standard هجائي order. */
  order: number;
  family: ShapeFamilyId;
  forms: LetterForms;
  /**
   * Does it join the letter that FOLLOWS it? In a right-to-left script that is
   * the letter to its left, which is why the six letters below are usually
   * described as "not connecting to the left".
   *
   * False for exactly ا د ذ ر ز و. After one of those the next letter starts
   * again in its initial form, mid-word, which is the single most confusing
   * thing about reading Arabic for someone who has not been told about it.
   */
  joinsLeft: boolean;
  /**
   * How many DIFFERENT shapes the letter has: four for a letter that joins on
   * both sides, two for one that joins only on the right. Derived from
   * `joinsLeft` so the two can never disagree.
   */
  shapes: 2 | 4;
  dots: DotPattern;
  /**
   * The Hebrew letter(s) this is transliterated with, from `convention.ts`:
   * the base letter with its dagesh or geresh, and no vowel point.
   *
   * NULL MEANS THE CONVENTION HAS NO ROW FOR THIS LETTER. It is not a blank to
   * be filled in by a screen: a screen says so (see `labels.noHebrew`). As it
   * happens the convention covers all 28, and the test asserts that, so a null
   * here is a signal that the convention changed under us.
   */
  hebrew: string | null;
  /** What a Levantine speaker says, in IPA, from `convention.ts`. */
  levantine: string | null;
  /**
   * The convention's OWN reasoning for that Hebrew letter, where the row was
   * contested — ق, ث, ذ, ض, ظ, ج, خ, غ, ص, ط, ك, و all carry one. Quoted, not
   * rewritten: this module does not re-argue a decision the owner has made.
   */
  conventionNote?: string;
  /**
   * ONE line for a Hebrew speaker, and only where the letter genuinely needs
   * one: a shape that is identical to another but for its dots, a sound Hebrew
   * does not have, or a Hebrew letter that does not read the way the learner
   * expects. Most letters have none.
   *
   * WRITTEN IN HEBREW, and that is deliberate rather than an oversight: the
   * note compares an Arabic letter with a HEBREW letter, so it says nothing to
   * a reader who does not read Hebrew. `NOTE_LANGUAGE` names the language it
   * is in so a screen can tag it with the right `dir` and `lang` from the
   * language registry instead of assuming the interface's.
   */
  note?: string;
}

/**
 * The language `AlphabetLetter.note` and `ShapeFamily.note` are written in.
 *
 * Taken from the registry's own codes. The documented learner of this product
 * is a Hebrew speaker (docs/ARABIC-SPOKEN.md) and the notes are about Hebrew
 * letters, so there is one language of notes and no table of three; a screen
 * rendering them under an English or Arabic interface marks them as a quotation
 * in another language, which is what `dir`/`lang` are for.
 */
export const NOTE_LANGUAGE: LanguageCode = "he";

/**
 * The language the letters themselves are in, named as a registry code rather
 * than as a direction or a letter range.
 *
 * The Arabic alphabet is Arabic, so this is not a setting; it is here so that
 * no screen in the route writes "ar", "rtl" or a range of its own. A component
 * asks `rulesFor(SCRIPT_LANGUAGE)` and gets the direction, the `lang` a screen
 * reader needs and the Naskh face globals.css hangs off `:lang(ar)`.
 */
export const SCRIPT_LANGUAGE: LanguageCode = "ar";

/** A skeleton and the letters drawn on it. */
export interface ShapeFamily {
  id: ShapeFamilyId;
  /** Its members, in alphabet order. */
  letters: readonly string[];
  /**
   * One line about the family as a whole — what the shared skeleton looks like
   * and what tells its members apart. In `NOTE_LANGUAGE`. Absent on a family
   * of one, which has nothing to be told apart from.
   */
  note?: string;
}

/**
 * ONE STAGE of the alphabet route: one or two shape families, four to six
 * letters.
 *
 * Deliberately NOT `LessonStage` from `src/components/lesson/types.ts`. That
 * shape is 7-8 WORDS with a meaning, a picture and an audio clip each, and a
 * letter has none of those: it has no translation, it is not a lemma,
 * `learner_words` cannot hold it, and there is no recording of it anywhere in
 * this project. Borrowing the word shape would have meant inventing a meaning
 * and a gloss for every letter and showing a play button that cannot play. So
 * the alphabet has its own stage, and the lesson module's screens are reused
 * only where a letter really is like a word — see the route.
 *
 * `title` is absent on purpose: a stage is named on screen by its letters and
 * its position ("שלב 2 מתוך 6"), both of which are language-free, so no name
 * has to be written three times to say what the letters already say.
 */
export interface AlphabetStage {
  /** Stable, in the URL: "1".."6". */
  id: string;
  /** 1-based, and `AlphabetStage[]` is in this order. */
  number: number;
  families: readonly ShapeFamilyId[];
  /** Every letter of those families, in alphabet order. */
  letters: readonly string[];
}
