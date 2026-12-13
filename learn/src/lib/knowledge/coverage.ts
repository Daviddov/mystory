/**
 * Lexical coverage — the number the whole product turns on.
 *
 * Coverage is measured over RUNNING WORDS, not distinct lemmas. A book with
 * 300 distinct lemmas in 1,200 running words is readable when the learner
 * knows the lemmas behind 95% of those 1,200 tokens, however few distinct
 * entries that takes. Counting distinct lemmas instead would systematically
 * under-report readiness, because the words a learner meets first are exactly
 * the ones that repeat.
 *
 * Why `preTeachCount` matters more than `ratio`: measured on this corpus (505
 * books, 139,388 running words) NO book clears 0.95 from a 500-, 800- or even
 * 1,200-word starter list. Children's picture books are not graded readers.
 * The product is therefore not "find the book the learner can already read" —
 * it is "find the book that opens with the fewest new words". `preTeachCount`
 * is that number, and `rankBooks` is what turns a 505-book library into a
 * sequence.
 *
 * TWO SHAPES OF THE SAME ARITHMETIC, and which one a caller wants.
 * `coverageOf` returns the pre-teach WORD LIST as well as the figure, because
 * /learn/preteach has to teach those words. `readinessOf` returns the figure
 * alone. The shelf sorts the whole library and renders a few dozen cards, and
 * a card shows `preTeachCount` and `ratio` and never one lemma of the list —
 * so building the list for every book in the library was 30,641 two-element
 * arrays and a comparator sort over them, measured on the 204 ranked books of
 * this corpus for a learner at placement, to render twelve cards. Same
 * numbers, same order, no list: see `rankReadiness`.
 */
import {
  COVERAGE_MIN,
  KNOWN_THRESHOLD,
  type BookVocab,
  type Coverage,
  type Lemma,
  type WordState,
} from "@learn/lib/types";

/**
 * Floating-point slack for the `covered >= target * tokens` test.
 *
 * Without it a book needing exactly 19 of 20 tokens at target 0.95 can fail
 * its own boundary, because neither 0.95 nor the product is exact in binary.
 * One billionth of a word is far below anything a corpus can express, so this
 * only ever resolves exact ties in the learner's favour.
 */
const EPSILON = 1e-9;

/** Lemmas at or above KNOWN_THRESHOLD. */
export function knownLemmas(states: WordState[]): Set<Lemma> {
  const known = new Set<Lemma>();
  for (const state of states) {
    if (state.strength >= KNOWN_THRESHOLD) known.add(state.lemma);
  }
  return known;
}

/** A target outside 0..1, or not a number at all, reads as COVERAGE_MIN. */
function wantedRatio(target: number): number {
  return Number.isFinite(target) ? Math.min(Math.max(target, 0), 1) : COVERAGE_MIN;
}

/**
 * The smallest number of unknown words that lifts `covered` to `needed`.
 *
 * `countsDesc` must be the unknown words' in-book counts, largest first:
 * pre-teaching the commonest unknown word buys the most running words per word
 * taught. Shared by `coverageOf` and `readinessOf` so the two cannot drift,
 * and it is the reason `readinessOf` may sort bare numbers — equal counts
 * contribute the same sum in any order, so the lemma tie-break `coverageOf`
 * applies for a stable WORD ORDER cannot change this COUNT.
 */
function smallestPreTeach(covered: number, countsDesc: readonly number[], needed: number): number {
  let running = covered;
  let taught = 0;
  while (running + EPSILON < needed && taught < countsDesc.length) {
    running += countsDesc[taught];
    taught += 1;
  }
  return taught;
}

/**
 * Everything `Coverage` says except which words are missing: exactly what a
 * shelf card shows. Declared as an Omit so a field added to the contract's
 * `Coverage` cannot quietly fail to appear here.
 */
export type Readiness = Omit<Coverage, "unknown">;

/**
 * `coverageOf` without the word list, for a caller ranking the whole library.
 *
 * Identical `bookId`, `tokens`, `target`, `ratio` and `preTeachCount` to
 * `coverageOf` on the same inputs — coverage.test.ts pins that over the real
 * shapes, including the zero-token book. The difference is all allocation: one
 * number per unknown lemma instead of a `[lemma, count]` pair, a numeric sort
 * instead of a comparator over tuples, and no mapped array of lemmas at the
 * end.
 *
 * Use `coverageOf` when the words themselves are going to be taught or shown.
 */
export function readinessOf(book: BookVocab, known: Set<Lemma>, target: number = COVERAGE_MIN): Readiness {
  const wanted = wantedRatio(target);

  let coveredRunning = 0;
  const unknownCounts: number[] = [];

  for (const lemma of Object.keys(book.lemmas)) {
    const count = book.lemmas[lemma];
    if (known.has(lemma)) coveredRunning += count;
    else unknownCounts.push(count);
  }

  const tokens = book.tokens;
  // The no-divide-by-zero branch, and the same answer coverageOf gives: a book
  // with no running words has none left uncovered.
  if (!(tokens > 0)) {
    return { bookId: book.bookId, tokens, target: wanted, ratio: 1, preTeachCount: 0 };
  }

  unknownCounts.sort((a, b) => b - a);

  return {
    bookId: book.bookId,
    tokens,
    target: wanted,
    ratio: Math.min(Math.max(coveredRunning / tokens, 0), 1),
    preTeachCount: smallestPreTeach(coveredRunning, unknownCounts, wanted * tokens),
  };
}

/**
 * Coverage of one book for one learner, plus the pre-teach list.
 * `target` defaults to COVERAGE_MIN (0.95).
 *
 * Contract details worth knowing before you read the result:
 *
 * - A book with zero tokens is reported as `ratio: 1`, `preTeachCount: 0`.
 *   There are no running words left uncovered, so it is covered vacuously.
 *   This is the no-divide-by-zero branch; a zero-token book is a vocab-build
 *   bug, and the caller — not this function — should decide whether to offer
 *   it. Note that it sorts FIRST in `rankBooks`.
 * - `ratio` is clamped to 0..1. `BookVocab.lemmas` counts and `BookVocab.tokens`
 *   come from the same build step but are not guaranteed to agree: tokens the
 *   tokenizer kept but normalization dropped would otherwise push the ratio
 *   past 1.
 * - `preTeachCount` can be as large as `unknown.length`. If the lemma counts
 *   sum to less than `tokens` then even knowing every lemma in the book may
 *   not reach a high `target`; in that case the honest answer is "all of
 *   them", not an unreachable number.
 * - `unknown` is sorted by in-book frequency descending, ties broken by lemma
 *   so the order is stable across runs (it reaches a UI and a database).
 */
export function coverageOf(book: BookVocab, known: Set<Lemma>, target: number = COVERAGE_MIN): Coverage {
  const wanted = wantedRatio(target);

  let coveredRunning = 0;
  const unknownCounts: Array<[Lemma, number]> = [];

  for (const lemma of Object.keys(book.lemmas)) {
    const count = book.lemmas[lemma];
    if (known.has(lemma)) {
      coveredRunning += count;
    } else {
      unknownCounts.push([lemma, count]);
    }
  }

  // Most frequent in THIS book first — pre-teaching the commonest unknown word
  // buys the most running words per word taught. Ties by lemma for stability.
  unknownCounts.sort((a, b) => (b[1] - a[1]) || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const unknown = unknownCounts.map(([lemma]) => lemma);

  const tokens = book.tokens;
  if (!(tokens > 0)) {
    return { bookId: book.bookId, tokens, target: wanted, ratio: 1, unknown, preTeachCount: 0 };
  }

  const ratio = Math.min(Math.max(coveredRunning / tokens, 0), 1);
  const preTeachCount = smallestPreTeach(
    coveredRunning,
    unknownCounts.map(([, count]) => count),
    wanted * tokens,
  );

  return { bookId: book.bookId, tokens, target: wanted, ratio, unknown, preTeachCount };
}

/**
 * Books sorted by how ready the learner is for them: smallest pre-teach first.
 *
 * Tie-break is the shorter book, then the book id. Shorter first because when
 * two books cost the same handful of new words the cheaper one to finish is
 * the better next step — a learner who finishes a book comes back.
 *
 * `Coverage` carries no token count, so the length used for the tie-break is
 * read from the input `BookVocab` and is not recoverable from the result.
 */
export function rankBooks(books: BookVocab[], known: Set<Lemma>, target: number = COVERAGE_MIN): Coverage[] {
  const scored = books.map((book) => ({ book, coverage: coverageOf(book, known, target) }));

  scored.sort((a, b) =>
    (a.coverage.preTeachCount - b.coverage.preTeachCount) ||
    (a.book.tokens - b.book.tokens) ||
    (a.book.bookId < b.book.bookId ? -1 : a.book.bookId > b.book.bookId ? 1 : 0),
  );

  return scored.map((entry) => entry.coverage);
}

/**
 * `rankBooks` without the word lists: the whole library in shelf order, for
 * the cost of the figures alone.
 *
 * Same order as `rankBooks` on the same inputs, by the same three keys —
 * smallest pre-teach, then the shorter book, then the book id. It needs no
 * second array to sort because `Readiness` carries `tokens` itself, which is
 * the one thing `Coverage` could not express before gap 10 was closed.
 *
 * The caller's array is not reordered.
 */
export function rankReadiness(
  books: readonly BookVocab[],
  known: Set<Lemma>,
  target: number = COVERAGE_MIN,
): Readiness[] {
  const ranked = books.map((book) => readinessOf(book, known, target));

  ranked.sort((a, b) =>
    (a.preTeachCount - b.preTeachCount) ||
    (a.tokens - b.tokens) ||
    (a.bookId < b.bookId ? -1 : a.bookId > b.bookId ? 1 : 0),
  );

  return ranked;
}
