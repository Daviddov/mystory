/**
 * Nikud levels: the per-word merge that makes `partial` possible.
 *
 * WHY THIS EXISTS. Full nikud shown to an advanced reader measurably slows
 * reading down — the vowel points are a support for a reader who still needs
 * them and visual noise for one who does not. So the amount of nikud follows
 * the LEARNER and fades as they progress. It is never a property of the book,
 * and it is deliberately NOT a permanent toggle the reader flips: a toggle
 * puts the decision in the hands of exactly the person who cannot yet judge it
 * and freezes them at whatever they first chose. `partial` is the whole reason
 * the three levels exist: the page is unpointed except on the words this
 * learner has not learned yet, so the support sits exactly where it is still
 * needed and nowhere else, and it disappears word by word as the learner
 * progresses.
 *
 * HOW. The pointed and unpointed texts are two renderings of the same page, so
 * their words are aligned POSITIONALLY: word i of `textNikud` is word i of
 * `text`. That is the same assumption `wordTimings` makes (timing i belongs to
 * word i, see ./timings.ts), so a merged line keeps the timing indexes valid.
 *
 * FALLBACK — the documented choice. When the two sequences do not have the
 * same number of words, there is no way to know which pointed word belongs to
 * which plain one. Merging anyway would put the vowels of one word onto
 * another: garbled, unreadable Hebrew that also mis-aims word-level audio. So
 * the merge is abandoned and the page falls back to `full` — the pointed text
 * verbatim. Too much nikud costs an advanced reader some reading speed;
 * nonsense costs trust in the whole product, which is the more expensive of
 * the two. The fallback is reported in `fellBack`/`reason` so the caller can
 * surface or log it rather than silently losing the learner's level.
 *
 * This module is pure: no React, no I/O, no imports from the data or vocab
 * modules. Whether a word is already known is the caller's business and comes
 * in as `isKnown`, which keeps this file testable on its own.
 */
import type { NikudLevel } from "@learn/lib/types";

/**
 * Hebrew vowel points and cantillation marks (U+0591..U+05C7), except the
 * maqaf U+05BE, which joins words and is part of the spelling.
 */
const NIKUD_MARKS = /[֑-ֽֿ-ׇ]/u;
const NIKUD_MARKS_GLOBAL = /[֑-ֽֿ-ׇ]/gu;

/** True when the text actually carries vowel points, not just Hebrew letters. */
export function hasNikudMarks(text: string): boolean {
  return NIKUD_MARKS.test(text);
}

/** The same text with its vowel points removed. */
export function stripNikudMarks(text: string): string {
  return text.replace(NIKUD_MARKS_GLOBAL, "");
}

/**
 * The page's words: whitespace separated, punctuation kept attached, a
 * maqaf-joined pair counted as one word. THE tokenization of the reading view
 * — `wordTimings[i]` belongs to word i of this split, and the nikud merge
 * aligns on the same indexes.
 */
export function splitDisplayWords(text: string): string[] {
  return text.split(/\s+/u).filter((word) => word.length > 0);
}

/**
 * The page's pointed text when it is usable, else null. A `textNikud` that is
 * empty, or that carries no vowel points at all, is no better than the plain
 * text and is treated as absent.
 */
export function pointedTextOf(page: { textNikud?: string }): string | null {
  const pointed = page.textNikud;
  if (!pointed || pointed.trim().length === 0) return null;
  return hasNikudMarks(pointed) ? pointed : null;
}

/**
 * The comparison key of a word: no vowel points, no attached punctuation.
 * Two spellings of the same word in different punctuation contexts ("בגן," and
 * "בגן") share one key, which is what both the known-word lookup and the
 * per-word audio cache want.
 */
export function wordKey(word: string): string {
  return stripNikudMarks(word)
    .replace(/^[^\p{L}\p{N}]+/u, "")
    .replace(/[^\p{L}\p{N}]+$/u, "")
    .trim();
}

/** One rendered word of a page. */
export interface ReaderWord {
  /** Position in the page's word sequence — the index `wordTimings` uses. */
  index: number;
  /** What is rendered for this word at the learner's level. */
  display: string;
  /** The unpointed form. Used for lemma lookup and for per-word TTS. */
  plain: string;
  /** The pointed form, when the page has a usable aligned one. */
  pointed?: string;
  /** What `isKnown` said about this word. Drives the `partial` merge. */
  known: boolean;
}

/** Why `partial` could not be rendered as asked. */
export type NikudFallbackReason = "no-pointed-text" | "length-mismatch";

export interface ResolvedPageText {
  /** Every word of the page, in reading order. */
  words: ReaderWord[];
  /** The same words grouped by the source text's line breaks. */
  lines: ReaderWord[][];
  /** The level actually rendered. Differs from the requested one on a fallback. */
  level: NikudLevel;
  /** True when the requested level could not be honoured for this page. */
  fellBack: boolean;
  reason?: NikudFallbackReason;
}

export interface ResolveNikudInput {
  /** The learner's level, never the book's. */
  level: NikudLevel;
  /** Unpointed Hebrew. Always present on a page. */
  text: string;
  /** Pointed Hebrew. Missing on some pages. */
  textNikud?: string;
  /**
   * True when the learner already knows this word, given its unpointed form
   * exactly as it appears on the page (punctuation attached). The caller maps
   * it to a lemma — this module does no linguistics. Absent means "knows
   * nothing yet", which renders `partial` as full nikud.
   */
  isKnown?: (plainWord: string) => boolean;
}

/**
 * The words of one page at one nikud level.
 *
 * `full`    the pointed text when the page has one, else the plain text.
 * `none`    the plain text.
 * `partial` the plain text, with nikud kept on the words `isKnown` rejects.
 *           Falls back to `full` when the two sequences cannot be aligned.
 */
export function resolveNikud(input: ResolveNikudInput): ResolvedPageText {
  const { level, text, textNikud, isKnown } = input;
  const known = (word: string) => (isKnown ? isKnown(word) : false);

  const plainWords = splitDisplayWords(text);
  const pointed = pointedTextOf({ textNikud });
  const pointedWords = pointed === null ? [] : splitDisplayWords(pointed);
  const aligned = pointed !== null && pointedWords.length === plainWords.length && plainWords.length > 0;

  // The pointed text verbatim: used by `full`, and by `partial` when the two
  // sequences disagree in length and a merge would garble the page.
  const renderPointedVerbatim = (fellBack: boolean, reason?: NikudFallbackReason): ResolvedPageText => {
    const source = pointed as string;
    const words = pointedWords.map<ReaderWord>((word, index) => ({
      index,
      display: word,
      plain: stripNikudMarks(word),
      pointed: word,
      known: known(stripNikudMarks(word)),
    }));
    return { words, lines: groupIntoLines(source, words), level: "full", fellBack, reason };
  };

  // Words whose display comes from the plain sequence, optionally re-pointed
  // word by word. `pick` chooses what is shown for each position.
  const renderFromPlain = (
    pick: (plain: string, pointedWord: string | undefined, isKnownWord: boolean) => string,
    effective: NikudLevel,
    fellBack = false,
    reason?: NikudFallbackReason,
  ): ResolvedPageText => {
    const words = plainWords.map<ReaderWord>((plain, index) => {
      const pointedWord = aligned ? pointedWords[index] : undefined;
      const isKnownWord = known(plain);
      return { index, display: pick(plain, pointedWord, isKnownWord), plain, pointed: pointedWord, known: isKnownWord };
    });
    return { words, lines: groupIntoLines(text, words), level: effective, fellBack, reason };
  };

  if (level === "none") return renderFromPlain((plain) => plain, "none");

  if (level === "full") {
    // Nothing pointed to show is not a fallback: `full` simply has no vowels
    // available for this page.
    if (pointed === null) return renderFromPlain((plain) => plain, "full");
    if (!aligned) return renderPointedVerbatim(false);
    return renderFromPlain((plain, pointedWord) => pointedWord ?? plain, "full");
  }

  // partial
  if (pointed === null) {
    // No vowels exist for this page, so there is nothing to keep on the
    // unknown words. The plain text is all there is; say so rather than
    // pretending the level was honoured.
    return renderFromPlain((plain) => plain, "none", true, "no-pointed-text");
  }
  if (!aligned) return renderPointedVerbatim(true, "length-mismatch");
  return renderFromPlain(
    (plain, pointedWord, isKnownWord) => (isKnownWord ? plain : (pointedWord ?? plain)),
    "partial",
  );
}

/**
 * Splits a flat word list back into the lines of the text it came from.
 * `words` must be `splitDisplayWords(source)` in order, which is how
 * resolveNikud builds it. Lines with no words are dropped.
 */
export function groupIntoLines(source: string, words: readonly ReaderWord[]): ReaderWord[][] {
  const lines: ReaderWord[][] = [];
  let cursor = 0;
  for (const rawLine of source.split(/\r?\n/u)) {
    const count = splitDisplayWords(rawLine).length;
    if (count === 0) continue;
    lines.push(words.slice(cursor, cursor + count));
    cursor += count;
  }
  // Anything left over (a source/word mismatch a caller passed in) still gets
  // shown rather than silently dropped.
  if (cursor < words.length) lines.push(words.slice(cursor));
  return lines.filter((line) => line.length > 0);
}
