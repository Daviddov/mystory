/**
 * PUBLIC API of the alphabet module: the 28 letters of the Arabic alphabet,
 * each one carrying its four positional forms, its dots, whether it joins the
 * letter after it, and THE HEBREW LETTER IT IS WRITTEN WITH — read from
 * `src/lib/translit/convention.ts` and not decided here.
 *
 * Pure, deterministic, offline, no I/O: the alphabet is a fixed inventory, so
 * this module is a table and two lookups. Safe to import from a server
 * component, from a client component and from a test. It pulls in no
 * `server-only` module, which is why the route's check component can read it
 * directly instead of being handed a serialized copy.
 *
 * ## The Hebrew column is derived, not retyped
 *
 * `convention.ts` is the project's single source of truth for how each Arabic
 * letter is written in Hebrew letters, and the decisions in it are the owner's:
 * ق is א (urban Levantine [ʔ], against both the Hebrew cognate and the
 * contract's gold sample), ث and ذ are merged into ت and د, and ض and ظ are
 * one letter ד׳. This module reads that table. It does not hold a second copy
 * of it, it does not correct it, and if a row there changes the alphabet
 * lessons change with it on the next render.
 *
 * `hebrewFor` composes the base letter with its dagesh and its geresh in NFC
 * order — base, (no vowel here), dagesh, geresh — which is the same order the
 * engine's own `spell()` emits, so a letter shown by these lessons is
 * character-for-character the letter a transliterated word shows. The engine's
 * `spell` is private to it and the brief forbids editing that file to export
 * it, so the composition is three lines here with this paragraph attached to
 * them rather than a copy of a table.
 *
 * A letter the convention has no row for comes back with `hebrew: null`,
 * `name: null` and `levantine: null`. It is not filled in with a guess and the
 * screens say so in words. The convention covers all 28 today and
 * `./alphabet.test.ts` asserts it, so a null is a signal, not a normal state.
 *
 * ## What this module will not do
 *
 * NO AUDIO, and not because it has not been built yet: there is no recording
 * of a single Arabic letter anywhere in this project. `src/lib/pronounce`
 * holds word clips lifted out of narrated pages, and the architecture doc's
 * own figures are per WORD; 22 pages carry Arabic narration in all. So nothing
 * here has an `audio` field, and the route offers no play button rather than a
 * button that answers 501.
 *
 * NO LETTER NAME IN ARABIC SCRIPT. Each letter's name is the convention's own
 * romanization ("bāʾ", "ṣād") because that is the name this project has
 * already decided on and uses in its error messages and on its review screen.
 * Writing بَاء beside it would mean typing 28 vocalized Arabic words that no
 * file in this repository contains, which is invention, so the field is simply
 * not there.
 */
import {
  CONSONANT_BY_CHAR,
  DAGESH,
  GERESH,
  type ConsonantMapping,
} from "@learn/lib/translit/convention";

import { formsOf } from "./forms";
import { LETTER_SHAPES, OFF_ALPHABET } from "./letters";
import type { AlphabetLetter } from "./types";

export type {
  AlphabetLetter,
  AlphabetStage,
  DotPattern,
  DotPosition,
  LetterForms,
  ShapeFamily,
  ShapeFamilyId,
} from "./types";
export { NOTE_LANGUAGE, SCRIPT_LANGUAGE } from "./types";
export {
  POSITIONS,
  ZWJ,
  finalForm,
  formsOf,
  initialForm,
  isolatedForm,
  medialForm,
  withoutJoiners,
  type PositionId,
} from "./forms";
export { NON_JOINING_LETTERS, OFF_ALPHABET } from "./letters";
export type { LetterShape } from "./letters";
export {
  ALPHABET_STAGES,
  FAMILIES,
  FAMILY_BY_ID,
  FAMILY_ORDER,
  STAGE_COUNT,
  stageById,
} from "./stages";

/**
 * How many letters the alphabet has. A constant because it is one, and because
 * a screen that says "28" should say it from the data.
 */
export const ALPHABET_SIZE = 28;

/**
 * The Hebrew letters one Arabic letter is transliterated with: the base letter,
 * then its dagesh, then its geresh, with no vowel point. NFC order, as the
 * engine emits it.
 */
export function hebrewFor(mapping: ConsonantMapping): string {
  return mapping.hebrew + (mapping.dagesh ? DAGESH : "") + (mapping.geresh ? GERESH : "");
}

/** The convention's row for a letter, or undefined if it has none. */
export function conventionFor(letter: string): ConsonantMapping | undefined {
  return CONSONANT_BY_CHAR.get(letter);
}

/**
 * THE ALPHABET. 28 letters, in the standard هجائي order, each one joined to its
 * convention row.
 */
export const ALPHABET: readonly AlphabetLetter[] = LETTER_SHAPES.map((shape) => {
  const mapping = conventionFor(shape.arabic);
  return {
    arabic: shape.arabic,
    name: mapping?.name ?? null,
    order: shape.order,
    family: shape.family,
    forms: formsOf(shape.arabic),
    joinsLeft: shape.joinsLeft,
    // Four shapes when it joins on both sides, two when it joins only on the
    // right. Derived, so it cannot contradict `joinsLeft`.
    shapes: shape.joinsLeft ? 4 : 2,
    dots: shape.dots,
    hebrew: mapping ? hebrewFor(mapping) : null,
    levantine: mapping?.levantine ?? null,
    conventionNote: mapping?.note,
    note: shape.note,
  };
});

export const LETTER_BY_CHAR: ReadonlyMap<string, AlphabetLetter> = new Map(
  ALPHABET.map((letter) => [letter.arabic, letter]),
);

/** One letter, or undefined for anything that is not one of the 28. */
export function letterFor(arabic: string): AlphabetLetter | undefined {
  return LETTER_BY_CHAR.get(arabic);
}

/**
 * The letters that do not join the letter after them, derived from the rows
 * rather than from `NON_JOINING_LETTERS` — which is the documentation of this
 * set, and which the test checks against it.
 */
export const NON_JOINING: ReadonlySet<string> = new Set(
  ALPHABET.filter((letter) => !letter.joinsLeft).map((letter) => letter.arabic),
);

/** The letters of a stage (or of anything else), in alphabet order. */
export function lettersOf(chars: readonly string[]): AlphabetLetter[] {
  const wanted = new Set(chars);
  return ALPHABET.filter((letter) => wanted.has(letter.arabic));
}

/**
 * The off-alphabet spellings — the hamza seats, ة and ى — with their Hebrew
 * from the same table. Named, not taught: see `./letters.ts`.
 */
export const OFF_ALPHABET_ROWS: readonly {
  arabic: string;
  name: string | null;
  hebrew: string | null;
}[] = OFF_ALPHABET.map((arabic) => {
  const mapping = conventionFor(arabic);
  return {
    arabic,
    name: mapping?.name ?? null,
    hebrew: mapping ? hebrewFor(mapping) : null,
  };
});
