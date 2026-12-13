/**
 * WHICH MATCHED PAGE TO OFFER FIRST. PURE — no corpus, no `node:fs`, no
 * `server-only`, so the build script and the tests both import it directly.
 *
 * THIS FILE IS A JUDGEMENT, not a measurement, and here is the judgement and
 * the argument for it.
 *
 * What the learner is being offered is never "a book you can read". No book in
 * this corpus reaches the 95% known-word coverage independent reading needs;
 * that was measured earlier in this project and held for no book at any level.
 * What is on offer is one true, narrower thing: a real sentence, beside its
 * illustration, that uses words the learner has just learned. Meeting a known
 * word in context is retrieval practice, and it is worth having from lesson 1.
 * So the question this file answers is "which page gives the best encounter",
 * and the ranking is built out of the three things that bear on it:
 *
 *  1. HOW MANY LESSON WORDS THE PAGE USES — `word: 4` points each. This is the
 *     ranking. Two words met in one sentence is twice the practice of one, and
 *     it is also the only quantity in the whole module that the product's
 *     honest claim is phrased in ("this page uses N words you have learned").
 *     Counted over DISTINCT words, not occurrences: a page that says كلب three
 *     times is one word met three times, which is worth less than two words
 *     met once, because the second sentence has twice the retrieval cues.
 *
 *  2. WHETHER THE PAGE CARRIES AN ILLUSTRATION — `illustration: 2`, half a
 *     word. These are picture books, and the picture is what turns a sentence
 *     a learner only half understands into a comprehensible one; it is also
 *     the thing a text-only competitor cannot copy. Half a word, and not more,
 *     because the picture is not itself a word met: a page with two lesson
 *     words and no picture still beats a page with one lesson word and a
 *     picture. On the Arabic subset 263 of lesson 1's 274 matched pages are
 *     illustrated, so in practice this separates a thin tail rather than
 *     reordering the list — which is the right size of effect for a tie-break
 *     dressed as a weight.
 *
 *     A DESCRIBED illustration (`imageAlt`) takes a further `description: 1`.
 *     An alt text is the difference between a picture a learner with low
 *     vision can use and one they cannot, and it is what lets the picture
 *     games use the page at all. Only 12 of 661 pages in the subset carry one,
 *     so this weight does almost nothing today and will do more as the library
 *     is described; it is a quarter of a word because a described picture is
 *     better than an undescribed one and is still not a word met.
 *
 *  3. WHETHER THE WORDS ARE GRAMMATICAL GLUE — `glueWord: 1` instead of 4, and
 *     a page with nothing BUT glue is dropped outright by `isGlueOnly`. "This
 *     page uses 2 words you have learned" is close to worthless when the two
 *     are ו and את: the learner meets those in every sentence of every book,
 *     they are not what any lesson drilled, and offering such a page as
 *     practice is padding.
 *
 *     THE LINE BETWEEN GLUE AND A WORD IS NOT DRAWN HERE. It is drawn in
 *     src/lib/groups/function-words.ts, by hand, with its reasoning written
 *     out, and this file asks that list rather than inventing a second one
 *     that would disagree with it. The consequence is that the rule is nearly
 *     INERT on today's artifacts, and that is worth stating plainly rather
 *     than discovering later: scripts/build-groups.ts already excludes the
 *     function-word list from every group, so a lesson word is almost never
 *     glue, and the pages this drops are the handful whose only match is a
 *     prefixed spelling that the list happens to name. The build prints the
 *     count every run (`ranking.glueOnlyDropped` in the artifact). The rule
 *     stays because the groups data can change and because a reader of this
 *     file should not have to guess whether anyone thought about it.
 *
 * WHY A SINGLE NUMBER AND NOT A LEXICOGRAPHIC SORT. Because the trade-offs
 * above are real and have to be committed to: "two lesson words beat one
 * lesson word plus a picture" is a claim, and a weighted sum is where a claim
 * like that can be read off, argued with and changed in one place. Every
 * weight is a small integer, every one is a fraction of `word`, and
 * rank.test.ts pins each comparison the header asserts. The alternative — a
 * chain of tie-breaks — hides the same decisions in the order of the chain.
 *
 * WHAT THE SCORE IS NOT. It is an ORDERING, not a grade, not a difficulty and
 * not a readability. It is not comparable between lessons (a 122-word lesson
 * scores higher everywhere than a 15-word one, which says nothing about the
 * pages), and nothing may render it to a learner. ./types explains at length
 * why there is no field here that could be shown as one.
 */
import type { StoryWordHit } from "./types";

/**
 * The weights, in points. `word` is the unit; everything else is a fraction of
 * it, which is the whole argument above in four numbers.
 */
export const RANKING = {
  /** A distinct lesson word met in the sentence. The unit. */
  word: 4,
  /** A matched word the function-word list names. A quarter of a word. */
  glueWord: 1,
  /** The page carries an illustration. Half a word. */
  illustration: 2,
  /** The corpus describes that illustration (`imageAlt`). A quarter. */
  description: 1,
} as const;

/** What the page itself contributes, beyond its words. */
export interface PageEvidence {
  illustrated: boolean;
  described: boolean;
}

/**
 * The ordering number for one matched page. Integer, deterministic, and
 * reproducible from the artifact: every input is a field the artifact carries.
 */
export function scoreOf(words: readonly StoryWordHit[], evidence: PageEvidence): number {
  let score = 0;
  for (const hit of words) {
    score += hit.weightBearing ? RANKING.word : RANKING.glueWord;
  }
  if (evidence.illustrated) score += RANKING.illustration;
  if (evidence.described) score += RANKING.description;
  return score;
}

/** Distinct lesson words on the page that are not glue. */
export function weightBearingCount(words: readonly StoryWordHit[]): number {
  return words.reduce((total, hit) => total + (hit.weightBearing ? 1 : 0), 0);
}

/**
 * Did this page match nothing but grammatical glue? Such a page is dropped,
 * not down-ranked: see point 3 of the header. A page with no matches at all is
 * not glue-only — it is not a match, and never reaches this function.
 */
export function isGlueOnly(words: readonly StoryWordHit[]): boolean {
  return words.length > 0 && weightBearingCount(words) === 0;
}

/**
 * The stable identity of a corpus page, and the ranking's last tie-break.
 *
 * Two pages with identical evidence have to come out in the same order on
 * every machine or the artifact is not byte-stable, and a book id with a page
 * index is the only key available that does not depend on iteration order.
 */
export function pageKey(bookId: string, pageIndex: number): string {
  return `${bookId}#${pageIndex}`;
}

/** The minimum a comparable page carries. Both artifact and public shapes do. */
export interface Rankable {
  score: number;
  matchCount: number;
}

/**
 * Score first, then the raw number of words matched, then the page's key.
 *
 * `matchCount` sits between the score and the key because it is the quantity
 * the learner is shown: where two pages score the same, the one that can
 * honestly say "3 words" beats the one that says "2 words and a described
 * picture". The key is last and breaks every remaining tie, so the sort is
 * total and a rebuild of an unchanged corpus is byte-identical.
 */
export function compareBy<T extends Rankable>(
  keyOf: (item: T) => string,
): (a: T, b: T) => number {
  return (a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    if (a.matchCount !== b.matchCount) return b.matchCount - a.matchCount;
    const keyA = keyOf(a);
    const keyB = keyOf(b);
    return keyA < keyB ? -1 : keyA > keyB ? 1 : 0;
  };
}

/** A sorted copy, best first. Never sorts the caller's array in place. */
export function rankPages<T extends Rankable>(
  pages: readonly T[],
  keyOf: (item: T) => string,
): T[] {
  return [...pages].sort(compareBy(keyOf));
}

/**
 * HOW MANY PAGES A SCREEN IS GIVEN BY DEFAULT.
 *
 * Twelve, and the number is a product judgement like everything else here. A
 * lesson that has just taught eight words should offer a handful of real
 * sentences, not a reading list: the tail of a lesson's matches is pages whose
 * single hit is the commonest word of the theme, and a learner scrolling to
 * page 180 of "pages that use a word you know" has been handed a corpus dump.
 * Twelve is two rows of six on a wide screen and leaves room for the
 * published-only filter to take some away without emptying the list.
 */
export const DEFAULT_PAGE_LIMIT = 12;

/**
 * THE FLOOR FOR OFFERING A PAGE AT ALL: one matched content word.
 *
 * One, not two, and this was the one threshold here worth arguing about. On
 * the Arabic subset lesson 1 matches 274 pages and only 112 of them carry two
 * or more of its words, so a floor of two throws away 59% of the feature's
 * first lesson — and throws away the right pages for the wrong reason, because
 * "this page uses 1 word you have learned", said beside the illustration and
 * the sentence, is both true and useful practice. The guard against padding is
 * not a higher floor; it is `isGlueOnly` plus the ranking, which puts the
 * one-word pages behind every richer page a lesson has. A caller that wants a
 * denser list asks for one with `minMatches`.
 *
 * It is a floor on CONTENT words. A page matching one glue word and nothing
 * else is already gone.
 */
export const MIN_MATCHES = 1;
