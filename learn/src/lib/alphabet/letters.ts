/**
 * THE 28 LETTERS as shapes: what they are drawn like, where their dots sit,
 * and which of them refuse to join the letter after them.
 *
 * WHAT IS HERE AND WHAT IS NOT. This file carries only facts about the SCRIPT,
 * which `src/lib/translit/convention.ts` has no opinion about. Every letter's
 * name, its Hebrew spelling and its Levantine sound are in that table and are
 * read from it by `./index.ts` — none of them is retyped here, and a reviewer
 * comparing the two files will find no second copy to drift.
 *
 * THE ORDER is the standard هجائي order the convention's own table follows, so
 * `order` below and the rows of `CONSONANTS` run the same way. It is NOT the
 * teaching order: that is `./stages.ts`, which goes by shape family, because
 * the alphabetical order puts ب, ت and ث together but splits ف from ق and
 * sends س and ش past five unrelated letters.
 *
 * THE 28, AND WHAT IS DELIBERATELY ABSENT. The convention's table has 35 rows:
 * the 28 letters plus the six hamza seats (ء آ أ ؤ إ ئ) and ة and ى. Those
 * seven are spellings of a letter or of a glottal stop, not letters of the
 * alphabet — "the alphabet is a fixed inventory" and it is 28 — so they are
 * not taught as letters here. ة and the hamza seats are things a reader meets
 * in the first week, which is why `OFF_ALPHABET` names them and the route
 * mentions them once in a line rather than silently pretending the learner
 * will never see them.
 *
 * THE NOTES are in Hebrew (`NOTE_LANGUAGE`) and there is at most one line per
 * letter. A letter gets one only where it needs one: where its skeleton is
 * another letter's, where the Hebrew letter does not read the way a Hebrew
 * reader expects it to, or where the sound does not exist in Hebrew at all.
 * م has none, because nothing about it surprises a Hebrew reader; the rule
 * is "only where the line is earned", not "one line each".
 */
import type { DotPattern, ShapeFamilyId } from "./types";

/** The shape facts for one letter. The rest of the row is derived. */
export interface LetterShape {
  arabic: string;
  order: number;
  family: ShapeFamilyId;
  /** Joins the FOLLOWING letter. False for exactly ا د ذ ر ز و. */
  joinsLeft: boolean;
  dots: DotPattern;
  /** One line for a Hebrew speaker, in Hebrew. Absent where none is needed. */
  note?: string;
}

const NO_DOTS: DotPattern = { count: 0, position: null };

/**
 * The letters, in alphabet order. One row per letter, 28 rows.
 *
 * Every `note` names something a Hebrew reader cannot see for themselves: a
 * shared skeleton, a dot that is the entire difference, a Hebrew letter whose
 * reading is not the Arabic sound, or a sound Hebrew has no letter for.
 */
export const LETTER_SHAPES: readonly LetterShape[] = [
  {
    arabic: "ا",
    order: 1,
    family: "alif",
    joinsLeft: false,
    dots: NO_DOTS,
    note: "אליף היא בדרך כלל לא עיצור אלא תנועת a ארוכה, כמו אלף בכתיב מלא. גם היא אינה מתחברת לאות שאחריה.",
  },
  {
    arabic: "ب",
    order: 2,
    family: "baa",
    joinsLeft: true,
    dots: { count: 1, position: "below" },
    note: "נקודה אחת מתחת לשלד. בעברית בּ עם דגש, כי ב בלי דגש נקראת v.",
  },
  {
    arabic: "ت",
    order: 3,
    family: "baa",
    joinsLeft: true,
    dots: { count: 2, position: "above" },
    note: "אותו שלד בדיוק, עם שתי נקודות מעל במקום אחת מתחת.",
  },
  {
    arabic: "ث",
    order: 4,
    family: "baa",
    joinsLeft: true,
    dots: { count: 3, position: "above" },
    note: "שלוש נקודות מעל. במדוברת היא נשמעת כמו ת רגילה, ולכן שתי האותיות נכתבות אותו דבר בעברית.",
  },
  {
    arabic: "ج",
    order: 5,
    family: "jiim",
    joinsLeft: true,
    dots: { count: 1, position: "below" },
    note: "הנקודה יושבת בתוך הבטן של האות. בעברית ג׳, כי ג לבד נקראת g.",
  },
  {
    arabic: "ح",
    order: 6,
    family: "jiim",
    joinsLeft: true,
    dots: NO_DOTS,
    note: "אותו שלד, בלי אף נקודה. זו ח גרונית, כמו בשם אחמד.",
  },
  {
    arabic: "خ",
    order: 7,
    family: "jiim",
    joinsLeft: true,
    dots: { count: 1, position: "above" },
    note: "נקודה אחת מעל, ובעברית ח׳. ח׳ ו-ח הן שני צלילים נפרדים בשפה ולא שתי צורות של אותו צליל.",
  },
  {
    arabic: "د",
    order: 8,
    family: "daal",
    joinsLeft: false,
    dots: NO_DOTS,
    note: "יושבת על השורה, ואינה מתחברת לאות שאחריה.",
  },
  {
    arabic: "ذ",
    order: 9,
    family: "daal",
    joinsLeft: false,
    dots: { count: 1, position: "above" },
    note: "אותה אות עם נקודה מעל, ובמדוברת היא נשמעת כמו ד ממש — שתיהן נכתבות ד.",
  },
  {
    arabic: "ر",
    order: 10,
    family: "raa",
    joinsLeft: false,
    dots: NO_DOTS,
    note: "יורדת מתחת לשורה, וזה כל ההבדל מהאות הקודמת שיושבת עליה. גם היא אינה מתחברת שמאלה.",
  },
  {
    arabic: "ز",
    order: 11,
    family: "raa",
    joinsLeft: false,
    dots: { count: 1, position: "above" },
    note: "אותה צורה עם נקודה מעל, ובעברית ז.",
  },
  {
    arabic: "س",
    order: 12,
    family: "siin",
    joinsLeft: true,
    dots: NO_DOTS,
    note: "שלוש שיניים ובלי נקודות. בעברית ס.",
  },
  {
    arabic: "ش",
    order: 13,
    family: "siin",
    joinsLeft: true,
    dots: { count: 3, position: "above" },
    note: "אותו שלד עם שלוש נקודות מעל, ובעברית ש בלי נקודת שין — ש נקראת sh כברירת מחדל.",
  },
  {
    arabic: "ص",
    order: 14,
    family: "saad",
    joinsLeft: true,
    dots: NO_DOTS,
    note: "נכתבת צ, אבל צ בעברית נקראת ts: ההדגשה של האות נשמרת בכתיב ולא בצליל.",
  },
  {
    arabic: "ض",
    order: 15,
    family: "saad",
    joinsLeft: true,
    dots: { count: 1, position: "above" },
    note: "אותו שלד עם נקודה מעל, ובעברית ד׳ — ד לבד שמורה לאות אחרת.",
  },
  {
    arabic: "ط",
    order: 16,
    family: "taa",
    joinsLeft: true,
    dots: NO_DOTS,
    note: "נכתבת ט. ההדגשה לא נשמעת בעברית, שקוראת ט כ-t רגילה, אבל הכתיב שומר עליה.",
  },
  {
    arabic: "ظ",
    order: 17,
    family: "taa",
    joinsLeft: true,
    dots: { count: 1, position: "above" },
    note: "אותו שלד עם נקודה מעל. במדוברת הפלסטינית היא התמזגה עם ض, ושתיהן נכתבות ד׳.",
  },
  {
    arabic: "ع",
    order: 18,
    family: "ayn",
    joinsLeft: true,
    dots: NO_DOTS,
    note: "ע גרונית. העברית כותבת אותה ע, והצליל עצמו הוא מה שכדאי לתרגל כאן.",
  },
  {
    arabic: "غ",
    order: 19,
    family: "ayn",
    joinsLeft: true,
    dots: { count: 1, position: "above" },
    note: "אותו שלד עם נקודה מעל, ובעברית ע׳ ולא ר — ר שמורה לאות אחרת.",
  },
  {
    arabic: "ف",
    order: 20,
    family: "faa",
    joinsLeft: true,
    dots: { count: 1, position: "above" },
    note: "נקודה אחת מעל. בעברית פ בלי דגש, שנקראת f, וזה בדיוק הצליל.",
  },
  {
    arabic: "ق",
    order: 21,
    family: "faa",
    joinsLeft: true,
    dots: { count: 2, position: "above" },
    note: "שתי נקודות מעל, והקערה שלה יורדת מתחת לשורה. בעברית היא נכתבת א, כמו המזה, כי בערבית העירונית של האזור זה הצליל שלה.",
  },
  {
    arabic: "ك",
    order: 22,
    family: "kaaf",
    joinsLeft: true,
    dots: NO_DOTS,
    note: "בעברית כּ עם דגש, כי כ בלי דגש היא כבר אות אחרת, ח׳.",
  },
  {
    arabic: "ل",
    order: 23,
    family: "laam",
    joinsLeft: true,
    dots: NO_DOTS,
    note: "ל. כשאחריה באה אליף, שתיהן נכתבות יחד בצורה אחת מחוברת.",
  },
  {
    arabic: "م",
    order: 24,
    family: "miim",
    joinsLeft: true,
    dots: NO_DOTS,
  },
  {
    arabic: "ن",
    order: 25,
    family: "nuun",
    joinsLeft: true,
    dots: { count: 1, position: "above" },
    note: "נ, ובסוף מילה ן. באמצע מילה השלד שלה זהה לשלד של ب, והנקודה שלמעלה היא כל ההבדל.",
  },
  {
    arabic: "ه",
    order: 26,
    family: "haa",
    joinsLeft: true,
    dots: NO_DOTS,
    note: "בעברית ה. באמצע מילה היא נראית כמו לופ סגור, וזה מה שמבדיל אותה מהאותיות הפתוחות של משפחת ج.",
  },
  {
    arabic: "و",
    order: 27,
    family: "waaw",
    joinsLeft: false,
    dots: NO_DOTS,
    note: "בעברית ו, אבל לעברית אין בכלל את הצליל w ו-ו נקראת v. היא גם תנועת u או o ארוכה, ואינה מתחברת שמאלה.",
  },
  {
    arabic: "ي",
    order: 28,
    family: "yaa",
    joinsLeft: true,
    dots: { count: 2, position: "below" },
    note: "בעברית י, וגם תנועת i או e ארוכה. שתי הנקודות שלה הן מתחת לשלד.",
  },
];

/**
 * The six that do not join the letter after them, written out so a reader can
 * check the list against the rows above at a glance. `./index.ts` derives the
 * set from `joinsLeft` and the test asserts the two agree, so this constant is
 * documentation that cannot go stale.
 */
export const NON_JOINING_LETTERS = ["ا", "د", "ذ", "ر", "ز", "و"] as const;

/**
 * SPELLINGS A READER MEETS IN THE FIRST WEEK that are not letters of the
 * alphabet, named once so the route can say what they are instead of leaving
 * them to be discovered.
 *
 * Each one is in the convention's table, which is where its Hebrew comes from;
 * none of them is taught here as a 29th letter, because the alphabet has 28.
 */
export const OFF_ALPHABET = ["ء", "آ", "أ", "ؤ", "إ", "ئ", "ة", "ى"] as const;
