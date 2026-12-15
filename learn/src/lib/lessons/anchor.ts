/**
 * Choosing a lesson's ANCHOR STORY: the one story a lesson opens with.
 *
 * Pure. No corpus, no `node:fs`: ./story.ts feeds it the story-page index and
 * the tests feed it fixtures.
 *
 * WHY A LESSON OPENS WITH A STORY. A word met inside a story, next to a
 * picture, is easier to learn than the same word on a card. So every lesson is
 * story → word review → games → more stories to read → quiz, and the words it
 * reviews are, first of all, the words of its story. The model is the library
 * book "מילה ועוד מילה": a short illustrated story whose text itself teaches
 * the words, with a refrain that repeats.
 *
 * WHICH STORY. An existing library book whenever one fits, and a written
 * lesson story (./tales) only where none does. A book fits when it is
 * published (the reader serves nothing else), illustrated, uses several of the
 * lesson's words, and is simple: short pages, words that come back more than
 * once. The score below says exactly that and nothing cleverer; a hand pick in
 * ./picks overrides it where a person knows better.
 */

/** One book's evidence for one lesson, summed over its pages. */
export interface BookEvidence {
  bookId: string;
  slug: string;
  title: string;
  /** Pages of the book carrying text in the lesson's language. */
  pages: number;
  /** Of those, pages with an illustration. */
  illustratedPages: number;
  /** Mean running words per page: the simplicity measure. */
  wordsPerPage: number;
  /** Distinct lesson words (by `target`) the book uses. */
  words: string[];
  /** Occurrences of lesson words over the whole book. */
  hits: number;
  /** The first illustrated page, as a stored media path: the book's face. */
  image?: string;
  /** Lesson word → the surface forms it takes in this book. */
  forms: Record<string, string[]>;
}

/** Points per distinct lesson word: the main thing a story is chosen for. */
export const WORD_POINTS = 3;
/** Repetition is rewarded, but only up to a point, so a long book cannot win on bulk. */
export const HIT_CAP = 30;
export const HIT_DIVISOR = 3;
/** Every 15 running words per page costs a point: shorter pages read easier. */
export const LENGTH_DIVISOR = 15;
/** A book longer than this is a lot to open a lesson with. */
export const LONG_BOOK_PAGES = 16;
export const LONG_BOOK_PENALTY = 2;

/** An ordering number, never shown to a learner. */
export function anchorScore(book: BookEvidence): number {
  return (
    book.words.length * WORD_POINTS +
    Math.min(book.hits, HIT_CAP) / HIT_DIVISOR -
    book.wordsPerPage / LENGTH_DIVISOR -
    (book.pages > LONG_BOOK_PAGES ? LONG_BOOK_PENALTY : 0)
  );
}

/**
 * The fewest lesson words a book must use to open the lesson. A lesson of
 * five words is opened by a story that uses two of them; a lesson of forty
 * needs four. Below this the lesson gets a written story or none.
 */
export function minimumWords(lessonWords: number): number {
  return Math.max(2, Math.min(4, Math.ceil(lessonWords / 4)));
}

/** Can this book carry a lesson at all? */
export function canAnchor(book: BookEvidence, lessonWords: number): boolean {
  return (
    book.words.length >= minimumWords(lessonWords) &&
    book.illustratedPages > 0 &&
    book.illustratedPages >= book.pages / 2
  );
}

/** Best first; ties broken by slug so the choice is stable between builds. */
export function rankAnchors(books: readonly BookEvidence[], lessonWords: number): BookEvidence[] {
  return books
    .filter((book) => canAnchor(book, lessonWords))
    .map((book) => ({ book, score: anchorScore(book) }))
    .sort((a, b) => b.score - a.score || a.book.slug.localeCompare(b.book.slug))
    .map(({ book }) => book);
}

/**
 * The lesson's words, reordered so the words of its story come first, in the
 * order the lesson already had them. Stage 1 is then the story's own words —
 * the review right after the story reviews what the story just taught.
 */
export function storyFirst<T extends { target: string }>(
  words: readonly T[],
  inStory: ReadonlySet<string>,
): T[] {
  const first: T[] = [];
  const rest: T[] = [];
  for (const word of words) (inStory.has(word.target) ? first : rest).push(word);
  return [...first, ...rest];
}

const MARKS = /[֑-ׇً-ٰٟـ]/g;

/** A surface form as the reader compares it: no nikud, no tashkil, lower case. */
export function bareForm(form: string): string {
  return form.replace(MARKS, "").toLowerCase();
}
