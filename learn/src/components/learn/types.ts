/**
 * PRESENTATION types for the learn module only.
 *
 * Nothing here redefines anything from `@learn/lib/types` — these are the shapes the
 * learn screens need in order to RENDER, and they are composed of contract
 * types. Two of them (`WordGloss`, `ReviewExample`) describe data the shared
 * contract has no API for yet; see the module report. If/when a glossary API
 * lands in `src/lib/vocab` (or a new `src/lib/gloss`), these should move into
 * `src/lib/types.ts` and this file should shrink to nothing.
 */
import type { LanguageCode } from "@learn/lib/lang";
import type { Readiness } from "@learn/lib/knowledge";
import type { BookSummary, Lemma, WordTiming } from "@learn/lib/types";

/**
 * Everything needed to teach one word on a pre-teach card.
 *
 * `nikud` and `sentence` are lifted out of the book the learner is about to
 * read, so no new data source is required for them. `meaning` and `translit`
 * have no source in the contract yet and are therefore optional: the card
 * degrades to word + context sentence rather than showing an empty field.
 */
export interface WordGloss {
  lemma: Lemma;
  /** The surface form as it actually appears in the book (may carry a prefix). */
  surface: string;
  /** Pointed form of `surface`, taken from the page's `textNikud` when present. */
  nikud?: string;
  /** Latin transliteration. No source yet. */
  translit?: string;
  /** Short meaning in the learner's `helpLanguage`. No source yet. */
  meaning?: string;
  /** The sentence from the book that the word was found in. */
  sentence?: string;
  /** The same sentence, pointed. */
  sentenceNikud?: string;
  /** Page the sentence came from, for the "see it in the book" link. */
  pageIndex?: number;
}

/**
 * One candidate example sentence for review: a sentence from a book the learner
 * has ALREADY READ. The architecture doc forbids bare flashcards, so a due word
 * with no example is skipped rather than shown alone.
 *
 * Review receives these as props and never fetches them.
 */
export interface ReviewExample {
  lemma: Lemma;
  /**
   * The language of the BOOK this sentence came out of, which is the language
   * of every string in this object but `bookId` and `bookSlug`.
   *
   * It is here because the review screen shows it inside an interface that may
   * be in another language, and `lang`/`dir` on the sentence have to be the
   * sentence's own: a Hebrew sentence in an English interface that inherits
   * `lang="en"` is read aloud with English phonics and laid out left to right.
   * `Review` used to hard-code `lang="he"`, which was true only of the Hebrew
   * corpus. A `LanguageCode` rather than `BookLanguage` because the consumer
   * passes it to `rulesFor`; src/lib/types.ts explains why those are two names
   * for the same three values.
   */
  language: LanguageCode;
  /** Unpointed sentence, exactly as it runs in the book. */
  sentence: string;
  /** The same sentence pointed, when the page had `textNikud`. Same word order. */
  sentenceNikud?: string;
  /** The surface form of the target word inside `sentence`. */
  surface: string;
  /** Pointed surface form, matching a word inside `sentenceNikud`. */
  surfaceNikud?: string;
  /** Char offset of `surface` in `sentence`. Omit and the component searches. */
  offset?: number;
  /** Char offset of `surfaceNikud` in `sentenceNikud`. */
  offsetNikud?: number;
  bookId: string;
  bookSlug: string;
  bookTitle: string;
  pageIndex: number;
  /** Page audio, when the page has it. */
  audio?: string;
  /** Timing of the target word within `audio`, on the ~18% of pages that have it. */
  timing?: WordTiming;
}

/**
 * One row of the shelf: a book plus how ready the learner is for it.
 *
 * `Readiness`, not `Coverage`, and the difference is a measured one. Coverage
 * carries the LIST of words the learner does not know yet; readiness carries
 * only the figures a card prints. No card on this shelf has ever read one word
 * of that list — /learn/preteach builds its own, from `coverageOf`, for the one
 * book the learner opened. While this said `Coverage`, every rendered card was
 * walked a second time to build a list nothing displayed: for a learner who
 * knows the whole corpus that was 3.9 ms of the shelf's 7.8. Narrowing the type
 * is what actually deletes the work, because the type is what demanded it.
 */
export interface ShelfEntry {
  book: Pick<BookSummary, "id" | "slug" | "title" | "summary" | "ageGroup" | "readingMinutes" | "coverImage">;
  coverage: Readiness;
}

/** The three shelf groups. Ordering inside each is smallest pre-teach first. */
export interface ShelfGroups {
  ready: ShelfEntry[];
  soon: ShelfEntry[];
  later: ShelfEntry[];
}

/** 1-8 new words is "a few words away"; more than that is "later". */
export const SOON_MAX_PRETEACH = 8;

/** A single lesson never asks the learner to swallow more than this. */
export const PRETEACH_MAX = 10;

/** The placement test never asks more than this many items. */
export const PLACEMENT_MAX_ITEMS = 40;

/**
 * The five frequency bands of the placement test, by name rather than by the
 * words that name them.
 *
 * `src/app/learn/placement/estimate.ts` used to carry a Hebrew `label` on each
 * band, which is a string shown to a learner living in a file of arithmetic.
 * The band now carries this id and `PlacementLabels.band` says it in the
 * language the learner reads, so adding a band breaks the three tables in
 * `src/components/learn/labels.ts` until all three name it.
 */
export type PlacementBandId = "commonest" | "veryCommon" | "common" | "middling" | "rarer";
