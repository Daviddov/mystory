/**
 * THE SHAPE FAMILIES, and the six stages built out of them.
 *
 * WHY FAMILIES AND NOT THE ALPHABET. The alphabetical order is the order of a
 * dictionary, not of a hand: it teaches ف on one day and ق nine letters later,
 * although the two are one skeleton and a dot apart, and it introduces ب, ت
 * and ث as three letters when they are one shape with three dot patterns. A
 * learner taught by family learns NINE skeletons and a rule about dots, and
 * the twenty letters in those nine families stop being twenty things to
 * remember. This is how the script is taught by people who teach it, and it is
 * why the route's stages are not slices of `LETTER_SHAPES`.
 *
 * The nine multi-member families are the ones the brief names — ب ت ث / ج ح خ
 * / د ذ / ر ز / س ش / ص ض / ط ظ / ع غ / ف ق — and the other eight letters are
 * families of one so that every letter has a family.
 *
 * THE SIX STAGES. One family group per stage, four to six letters each, 28 in
 * all, in an order that front-loads the families with the most members (where
 * the saving is largest) and ends with the eight singletons, five of which are
 * among the commonest letters in any Arabic text and none of which can be
 * confused with a sibling. No stage splits a family across two screens: the
 * entire point of a family is to be met at once.
 *
 * The group notes are in Hebrew (`NOTE_LANGUAGE`), one line each, and they say
 * only what the shared skeleton is and what tells its members apart.
 */
import { LETTER_SHAPES } from "./letters";
import type { AlphabetStage, ShapeFamily, ShapeFamilyId } from "./types";

/**
 * The families, in alphabet order of their first member. `letters` is derived
 * from `LETTER_SHAPES` at the bottom of this file, so a family cannot claim a
 * letter the letter does not claim back.
 */
const FAMILY_NOTES: Readonly<Partial<Record<ShapeFamilyId, string>>> = {
  baa: "שלוש אותיות על שלד אחד בדיוק: נקודה אחת מתחת, שתי נקודות מעל, שלוש נקודות מעל. הנקודות הן כל ההבדל.",
  jiim: "שלד אחד עם קערה: נקודה מתחת, בלי נקודה, נקודה מעל.",
  daal: "שתי אותיות קטנות שיושבות על השורה, ושתיהן אינן מתחברות לאות שאחריהן.",
  raa: "שתיהן יורדות מתחת לשורה ואינן מתחברות שמאלה, וההבדל ביניהן הוא נקודה אחת מעל.",
  siin: "שלד עם שיניים: בלי נקודות, או עם שלוש נקודות מעל.",
  saad: "שלד עם לופ וקערה: בלי נקודה, או עם נקודה אחת מעל.",
  taa: "שלד עם לופ וקו אנכי: בלי נקודה, או עם נקודה אחת מעל.",
  ayn: "שלד שמשנה צורה מאוד בין תחילת מילה לסופה: בלי נקודה, או עם נקודה אחת מעל.",
  faa: "שלד דומה מאוד, ונקודה אחת מעל מול שתיים. הקערה של האות השנייה עמוקה ויורדת מתחת לשורה.",
};

/** Every family id, in the order the families are first met in the alphabet. */
export const FAMILY_ORDER: readonly ShapeFamilyId[] = [
  "alif",
  "baa",
  "jiim",
  "daal",
  "raa",
  "siin",
  "saad",
  "taa",
  "ayn",
  "faa",
  "kaaf",
  "laam",
  "miim",
  "nuun",
  "haa",
  "waaw",
  "yaa",
];

export const FAMILIES: readonly ShapeFamily[] = FAMILY_ORDER.map((id) => ({
  id,
  letters: LETTER_SHAPES.filter((letter) => letter.family === id).map((letter) => letter.arabic),
  note: FAMILY_NOTES[id],
}));

export const FAMILY_BY_ID: ReadonlyMap<ShapeFamilyId, ShapeFamily> = new Map(
  FAMILIES.map((family) => [family.id, family]),
);

/**
 * Which families each stage teaches. The stages' letters are derived from
 * these, so the two cannot disagree, and the test asserts that these lists
 * between them name every family exactly once.
 */
const STAGE_FAMILIES: readonly (readonly ShapeFamilyId[])[] = [
  // 4 letters. The alif first because it is the first letter of the alphabet
  // and because it is a vowel carrier rather than a consonant, which is the
  // one thing a Hebrew reader has to be told before reading anything at all.
  ["alif", "baa"],
  // 5 letters: the second three-member family, and the first pair that does
  // not join to the left.
  ["jiim", "daal"],
  // 4 letters. ر and ز meet د and ذ one stage after them on purpose: they are
  // the pair most often confused with them, and confusing two letters you met
  // in the same minute is harder to unpick than confusing two you did not.
  ["raa", "siin"],
  // 4 letters: the two emphatic pairs, which are also the two families whose
  // Hebrew spelling (צ, ט) does not sound the way a Hebrew reader will read it.
  ["saad", "taa"],
  // 5 letters: the two gutturals and the ف/ق pair, whose Hebrew is the
  // convention's most contested decision.
  ["ayn", "faa", "kaaf"],
  // 6 letters, every one of them a family of one: nothing to tell apart, which
  // is why six in one stage is not six times the work.
  ["laam", "miim", "nuun", "haa", "waaw", "yaa"],
];

export const ALPHABET_STAGES: readonly AlphabetStage[] = STAGE_FAMILIES.map((families, index) => ({
  id: String(index + 1),
  number: index + 1,
  families,
  letters: LETTER_SHAPES.filter((letter) => families.includes(letter.family)).map(
    (letter) => letter.arabic,
  ),
}));

export const STAGE_COUNT = ALPHABET_STAGES.length;

/** One stage by its id, or undefined — the route renders a notice on undefined. */
export function stageById(id: string): AlphabetStage | undefined {
  return ALPHABET_STAGES.find((stage) => stage.id === id);
}
