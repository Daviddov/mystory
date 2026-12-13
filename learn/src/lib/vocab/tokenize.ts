/**
 * Hebrew tokenizing FOR THE CORPUS INDEX.
 *
 * NOT A GENERAL-PURPOSE WORD SPLITTER, and not safe for anything the learner
 * looks at. It answers one question — "which lemmas does this text count
 * towards?" — and throws away everything that does not bear on it. In
 * particular it does not preserve the text: offsets, order of non-Hebrew
 * material, spacing and the characters between words are all lost, so it
 * cannot be used to render words, to lay out a line, or to line text up with
 * `Page.wordTimings`. The reading view has its own display-level splitter for
 * that (`splitDisplayWords` in src/components/reader/nikud.ts). Use that one
 * for anything on screen; use this one only to count.
 *
 * Two steps, in this order:
 *  1. strip every combining mark / cantillation sign in U+0591..U+05C7 (nikud,
 *     dagesh, meteg, the te'amim, and the Hebrew punctuation that lives in that
 *     block: maqaf U+05BE, paseq U+05C0, sof pasuq U+05C3);
 *  2. keep runs of Hebrew letters U+05D0..U+05EA (alef..tav, final forms
 *     included) and drop everything else — Latin, digits, geresh/gershayim
 *     (U+05F3/U+05F4), punctuation and whitespace.
 *
 * Consequences worth knowing, both pinned in tokenize.test.ts:
 *
 *  - step 1 removes maqaf, so a maqaf-joined pair is welded into one token:
 *    בית־ספר becomes ביתספר, כל־כך becomes כלכך. Right for the index, which
 *    wants a stable count, and wrong for anything that displays the words.
 *  - an apostrophe or geresh is not a Hebrew letter, so it splits a word in
 *    two: ג'ובה yields ג and ובה. That is where the stray one-letter entries
 *    in the index come from.
 *
 * Both behaviours are what the validated Python heuristic did, and the corpus
 * figures in docs/ARCHITECTURE.md depend on them. Changing either one rebuilds
 * every number in that table, so do not tune this to make a display bug go
 * away — fix the display splitter instead.
 */

/** Combining marks, cantillation and in-block punctuation. */
const NIKUD = /[֑-ׇ]/gu;

/** Runs of alef..tav, final forms included. */
const HEBREW_RUN = /[א-ת]+/gu;

/** Drops nikud from a string without otherwise changing it. */
export function stripNikud(text: string): string {
  return text.replace(NIKUD, "");
}

/**
 * Hebrew words of a string, nikud stripped. Punctuation and Latin dropped.
 * For counting, not for display — see this file's header.
 */
export function tokenize(text: string): string[] {
  if (!text) return [];
  return stripNikud(text).match(HEBREW_RUN) ?? [];
}
