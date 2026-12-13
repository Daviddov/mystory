/**
 * PUBLIC API of the knowledge module (word state, coverage, review).
 * Pure functions where possible; persistence lives in src/lib/data.
 *
 * The five signatures below are the fixed contract. Implementations:
 *   - ./coverage — knownLemmas, coverageOf, rankBooks
 *   - ./review   — review, due   (read the header there before touching the
 *                  interval ladder: spacing is measured on DELAYED recall)
 */

/**
 * knownLemmas(states) — lemmas at or above KNOWN_THRESHOLD.
 *
 * coverageOf(book, known, target?) — coverage of one book for one learner over
 * its RUNNING words, plus the pre-teach list. `target` defaults to
 * COVERAGE_MIN (0.95).
 *
 * rankBooks(books, known, target?) — books sorted by how ready the learner is
 * for them: smallest pre-teach first, then the shorter book.
 *
 * readinessOf / rankReadiness — the same figures and the same order WITHOUT
 * the pre-teach word list, for a caller that ranks the whole library and
 * renders a few cards of it. Added for architecture gap 14; the four
 * signatures above are unchanged. Read the header of ./coverage before
 * choosing between a pair: the rule is that the word list is built only where
 * the words are going to be taught or shown.
 */
export { knownLemmas, coverageOf, rankBooks, readinessOf, rankReadiness } from "./coverage";
export type { Readiness } from "./coverage";

/**
 * review(state, correct, now?) — new state after the learner met or answered a
 * lemma. Pure; returns a copy.
 *
 * due(states, now?) — the lemmas due for review at `now`, soonest first.
 */
export { review, due } from "./review";
