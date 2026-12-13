/**
 * The shared domain contract of mystory-learn.
 *
 * EVERY module depends on this file and nothing in it may be redefined
 * locally. If a type here is wrong for your module, change it HERE and say so
 * — do not shadow it.
 *
 * Books and pages are read from the same Supabase project as mystory and keep
 * that schema's shape (see supabase/migrations in the mystory repo). The
 * learner-side types below are new and live in the tables created by
 * supabase/migrations/0001_learn.sql.
 */

// --------------------------------------------------------------------------
// Read from mystory (books, pages). Mirrors public.books / public.pages.
// --------------------------------------------------------------------------

export type AgeGroup = "0-2" | "3-5" | "6-8";

/** The languages a book may be written in. The database constrains the column. */
/**
 * The language a book is written in.
 *
 * Deliberately the same three values as `LanguageCode` in `src/lib/lang`,
 * which also carries each one's direction, word pattern and vowel marks. The
 * two are not merged only because this module must not import the registry
 * (the registry holds RegExps, which do not cross the server boundary). A
 * fourth language has to be added in both places; nothing enforces that.
 */
export type BookLanguage = "he" | "en" | "ar";

/** The languages a learner can read a parallel version in. */
export type HelpLanguage = "en" | "ar";

/**
 * A written variety of a page beyond the book's own language.
 *
 * `ar` is the corpus's Modern Standard Arabic, as the books were translated.
 * `ar-spoken` is the Levantine rewrite: a different variety, not a different
 * encoding of the same text, so it is a sibling of `ar` and never replaces it.
 * A learner reading spoken Arabic and a learner reading MSA are reading two
 * different sentences, and a reader that silently swapped one for the other
 * would teach a register nobody asked for.
 */
export type TextVariety = "en" | "ar" | "ar-spoken";

/**
 * One variety of a page: its text, and whatever helps a learner read or hear it.
 *
 * Beyond `text` every field is optional because the corpus fills them unevenly
 * — 5% of Arabic pages have narration, and transliteration exists only where a
 * learner cannot yet read the script. A consumer that assumes any of them is
 * present will break on most of the library.
 *
 * There is deliberately no `reviewed` flag here. Machine-generated varieties
 * live in their draft file until a person checks them; only checked rows are
 * promoted into a Page. A flag on this type would invite rendering unchecked
 * text behind a badge, and a learner cannot tell a badge from a fact.
 */
export interface PageText {
  /** The text in its own script. */
  text: string;
  /**
   * Hebrew-letter transliteration, for a variety whose script the learner
   * cannot read yet. It is scaffolding: the reader fades it, it never
   * substitutes for `text`.
   */
  translit?: string;
  /** Narration of this variety specifically, not of the Hebrew page. */
  audio?: string;
  /** Word-level timings into this variety's own `audio`. */
  wordTimings?: WordTiming[];
}

/** One word of a page's narration, in seconds from the start of the audio. */
export interface WordTiming {
  word: string;
  start: number;
  end: number;
}

export interface Page {
  bookId: string;
  index: number;
  /** Unpointed Hebrew. Always present. */
  text: string;
  /** Pointed (vocalized) Hebrew. Missing on some pages. */
  textNikud?: string;
  image?: string;
  /**
   * What the illustration shows. For a learner with low vision the picture is
   * comprehension support, not decoration, so a page without this renders the
   * image as decorative rather than inventing a description.
   */
  imageAlt?: string;
  audio?: string;
  /**
   * The same page in other varieties, keyed by variety.
   *
   * Read from mystory's `pages.translation` and `pages.extraTranslations`.
   * Those two differ in shape on disk — the book-level field is an array,
   * the page-level field is an object keyed by language code — so only the
   * mapping layer touches them and everything else reads this. Absent means
   * the reader says so rather than showing an empty panel.
   */
  translations?: Partial<Record<TextVariety, PageText>>;
  /** Present on ~18% of pages. Lets a tap on a word seek into the page audio. */
  wordTimings?: WordTiming[];
}

export interface Book {
  id: string;
  slug: string;
  title: string;
  summary: string;
  ageGroup: AgeGroup;
  readingMinutes: number;
  coverImage: string;
  language: BookLanguage;
  pages: Page[];
}

/**
 * A book without its pages, for listings.
 *
 * `Book.pages` is required, so a listing that returns `Book` has to invent an
 * empty array for every row — a lie the type permits and the next caller walks
 * into. A listing returns this instead.
 */
export type BookSummary = Omit<Book, "pages">;

// --------------------------------------------------------------------------
// Vocabulary. Built offline by scripts/build-vocab.ts, read at runtime.
// --------------------------------------------------------------------------

/**
 * A normalized Hebrew form, at most MAX_LEMMA_LENGTH characters: the database
 * constrains the column, and a longer value aborts the whole batch write.
 *
 * NOT a true lemma: produced by stripping the
 * attachable prefixes (ו ה ב ל כ מ ש and common pairs) when the remainder is
 * itself a frequent corpus word. Treat it as an approximation; the morphology
 * work that replaces it is tracked in docs/ARCHITECTURE.md.
 */
export type Lemma = string;

/** `learner_words.lemma` is `check (char_length(lemma) between 1 and 40)`. */
export const MAX_LEMMA_LENGTH = 40;

export interface VocabEntry {
  /** 1 = most frequent in the corpus. */
  rank: number;
  lemma: Lemma;
  /** Occurrences across the whole corpus. */
  count: number;
}

/** Per-book index, precomputed. Keyed by book id. */
export interface BookVocab {
  bookId: string;
  /** Running-word count of the book, after tokenizing. */
  tokens: number;
  /** Distinct lemmas in the book, with how often each appears in it. */
  lemmas: Record<Lemma, number>;
}

// --------------------------------------------------------------------------
// The learner. New tables; see supabase/migrations/0001_learn.sql.
// --------------------------------------------------------------------------

/**
 * How well the learner knows one lemma. `strength` drives spaced review and
 * rises on a correct recall, falls on a miss.
 */
export interface WordState {
  lemma: Lemma;
  /**
   * 0 = never met, 1 = met in text, 2 = pre-taught, 3 = recalled once,
   * 4 and above = progressively more solid, capped at MAX_STRENGTH.
   *
   * The cap is not advisory: `learner_words.strength` is
   * `check (strength between 0 and 9)`, so writing 10 fails the whole
   * statement at the database boundary, not just that row.
   */
  strength: number;
  /** ISO timestamp. When review should next surface it. */
  dueAt: string;
  /** ISO timestamp of the last time the learner saw or answered it. */
  seenAt: string;
}

/** A lemma counts as "known" for coverage once it reaches this strength. */
export const KNOWN_THRESHOLD = 2;

/** The database's ceiling on `WordState.strength`. Clamp before writing. */
export const MAX_STRENGTH = 9;

export type NikudLevel = "full" | "partial" | "none";

export interface Learner {
  id: string;
  /** Chosen at placement, adjusted as the learner progresses. */
  nikudLevel: NikudLevel;
  /**
   * The language the app speaks to this learner in.
   *
   * Separate from everything else here because it is the one thing that must
   * work before the learner can choose anything: a Hebrew speaker who cannot
   * read the interface cannot get as far as picking a language to learn.
   */
  uiLanguage: BookLanguage;
  /**
   * The language this learner is learning.
   *
   * Never came up while the product was a shelf of books, because a book
   * carries its own language. A lesson does not, so it has to live here.
   * It is not derivable from `uiLanguage`: the same Hebrew speaker may be
   * learning Arabic this month and English next.
   */
  learning: BookLanguage;
  /**
   * Which parallel text to show beside a story, as a key into
   * `Page.translations`.
   *
   * Cannot be `"he"`, and that is not an oversight: the corpus is Hebrew
   * books with translations hanging off them, so there is no Hebrew entry in
   * `translations` to point at. When a learner reads a translated page as the
   * target text, the Hebrew help is the page's own `text` field.
   *
   * This duplicates `uiLanguage` for every learner who reads the interface in
   * the language they want help in, which is most of them. Collapsing the two
   * needs the translations keying settled first, so they stay separate and
   * honest rather than merged on a guess.
   */
  helpLanguage: HelpLanguage;
  createdAt: string;
}

/** One row of `learner_books`: a book this learner has opened. */
export interface LearnerBook {
  bookId: string;
  startedAt: string;
  /** Absent while the book is still in progress. */
  finishedAt?: string;
}

// --------------------------------------------------------------------------
// Coverage. The number the whole product turns on.
// --------------------------------------------------------------------------

/**
 * Lexical coverage of one book for one learner: the share of the book's
 * running words whose lemma the learner knows.
 *
 * Research thresholds (see the plan doc): 0.95 is the minimum for reading with
 * help, 0.98 the level at which reading is independent and fluent.
 */
export interface Coverage {
  bookId: string;
  /** Running words in the book, so a caller can say "you know 55 of 59". */
  tokens: number;
  /** The threshold this was computed against. Without it a cached 0.95 and a
   *  cached 0.98 are indistinguishable even though `preTeachCount` differs. */
  target: number;
  /** 0..1 */
  ratio: number;
  /** Lemmas in the book the learner does not yet know, most frequent first. */
  unknown: Lemma[];
  /** How many of `unknown` must be pre-taught to clear `target`. */
  preTeachCount: number;
}

export const COVERAGE_MIN = 0.95;
export const COVERAGE_FLUENT = 0.98;
