/**
 * Database rows -> domain objects.
 *
 * Pure functions, no imports but the shared contract (type-only, so this file
 * can be unit tested without a bundler alias, a network call or an env var).
 * The row interfaces describe mystory's and our own tables; they are NOT
 * domain types and nothing outside src/lib/data may use them.
 *
 * Columns are snake_case in Postgres and camelCase in src/lib/types.ts; every
 * crossing of that line happens here.
 */
import { mediaUrl } from "@learn/lib/media/url";
import type { AgeGroup, Book, BookLanguage, BookSummary, Learner, LearnerBook, NikudLevel, Page, PageText, TextVariety, WordState, WordTiming } from "@learn/lib/types";

// ---------------------------------------------------------------------------
// Selected columns. Kept next to the row types so the two cannot drift.
// ---------------------------------------------------------------------------

/**
 * Exactly the book columns the domain Book needs. mystory's books table has
 * ~30 columns including `search_text`, which holds every page's text: never
 * select "*" here.
 */
// `translation` is selected for its `language` alone: pages.translation carries
// the translated text but not which language it is in, so without the book-level
// object a page's translation cannot be keyed. See 20261029000000_book_translation.sql.
export const BOOK_COLUMNS =
  "id,slug,title,summary,age_group,reading_minutes,cover_image,language,translation,extra_translations";

/**
 * The seven columns one shelf CARD renders, and not one more.
 *
 * Architecture gap 14. BOOK_COLUMNS also carries `language`, `translation` and
 * `extra_translations`, which /learn never reads: the shelf shows a title, a
 * summary, an age band, a reading time and a cover, and groups the card by a
 * number it computes from the prebuilt vocab index. Measured over the 206
 * published books of the on-disk corpus, the BOOK_COLUMNS projection is
 * 178.6 KB of JSON and this one is 112.0 KB — 37% less across the wire on
 * every render of the one screen that reads the whole library.
 *
 * Kept separate rather than narrowing BOOK_COLUMNS, because /games and
 * /learn/review both need `language` out of the same listing.
 */
export const SHELF_BOOK_COLUMNS = "id,slug,title,summary,age_group,reading_minutes,cover_image";

/** Page text is large, so only getBook() asks for these. */
export const PAGE_COLUMNS =
  "page_index,text,text_nikud,image,image_alt,audio,word_timings,translation,extra_translations";

export const LEARNER_COLUMNS = "id,nikud_level,help_language,ui_language,learning,created_at";

export const WORD_STATE_COLUMNS = "lemma,strength,due_at,seen_at";

/**
 * The one column behind `getKnownLemmas`, which is all /learn needs of a
 * learner's vocabulary.
 *
 * Architecture gap 14. The shelf asks "which lemmas does this learner know",
 * never "when is this one due": `strength`, `due_at` and `seen_at` are three
 * quarters of the payload and none of them reaches the screen. Measured on the
 * real lemma list, a learner placed at the top band (3,000 seeded lemmas)
 * crosses 339.0 KB of WORD_STATE_COLUMNS JSON and 69.4 KB of this — 80% less,
 * on the one screen they land on after every lesson.
 */
export const KNOWN_LEMMA_COLUMNS = "lemma";

export const LEARNER_BOOK_COLUMNS = "book_id,started_at,finished_at";

// ---------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------

/** public.pages (mystory), read-only. */
export interface PageRow {
  page_index: number;
  text: string | null;
  text_nikud: string | null;
  image: string | null;
  /** What the illustration shows. 2,430 corpus pages have one. */
  image_alt: string | null;
  audio: string | null;
  /** jsonb: unvalidated at the database level, so it is narrowed here. */
  word_timings: unknown;
  /** jsonb `{ text, audio?, wordTimings? }`. Carries no language of its own. */
  translation: unknown;
  /** jsonb keyed by language code: `{ "ar": { text, audio?, ... } }`. */
  extra_translations: unknown;
}

/** public.books (mystory), read-only. `pages` is set only by getBook(). */
export interface BookRow {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  age_group: string | null;
  /** numeric in Postgres: a string in some driver versions. */
  reading_minutes: number | string | null;
  cover_image: string | null;
  language: string | null;
  /** jsonb `{ language, title, summary? }`. Read for `language` only. */
  translation: unknown;
  /** jsonb array of `{ language, ... }`. Read for the language codes only. */
  extra_translations: unknown;
  pages?: PageRow[] | null;
}

/** public.learners (ours). */
export interface LearnerRow {
  id: string;
  nikud_level: string | null;
  help_language: string | null;
  /** Added in 0002. Null on a row written before it. */
  ui_language: string | null;
  /** Added in 0002. Null on a row written before it. */
  learning: string | null;
  created_at: string;
}

/** public.learner_words (ours). */
export interface WordStateRow {
  lemma: string;
  strength: number;
  due_at: string;
  seen_at: string;
}

/** A row of KNOWN_LEMMA_COLUMNS. A narrowing of WordStateRow, never a copy. */
export type KnownLemmaRow = Pick<WordStateRow, "lemma">;

/** A learner_words row ready to upsert: the primary key needs learner_id. */
export interface WordStateWriteRow extends WordStateRow {
  learner_id: string;
}

// ---------------------------------------------------------------------------
// Scalars
// ---------------------------------------------------------------------------

/** Postgres timestamptz ("...+00:00") -> ISO 8601 UTC ("...Z"). */
export function iso(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString();
}

/** Same, but an unusable value becomes `fallback` (default: now). */
export function isoOr(value: unknown, fallback: string = new Date().toISOString()): string {
  if (typeof value === "string") {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  return fallback;
}

const AGE_GROUPS: readonly AgeGroup[] = ["0-2", "3-5", "6-8"];
const NIKUD_LEVELS: readonly NikudLevel[] = ["full", "partial", "none"];
const HELP_LANGUAGES = ["en", "ar"] as const;

/**
 * books.age_group is constrained to these three values, so this only guards
 * against a future migration widening it: an unknown value reads as the
 * table's own default rather than breaking the listing.
 */
export function toAgeGroup(value: unknown): AgeGroup {
  return AGE_GROUPS.includes(value as AgeGroup) ? (value as AgeGroup) : "3-5";
}

export function toNikudLevel(value: unknown): NikudLevel {
  return NIKUD_LEVELS.includes(value as NikudLevel) ? (value as NikudLevel) : "full";
}

export function toHelpLanguage(value: unknown): Learner["helpLanguage"] {
  return HELP_LANGUAGES.includes(value as Learner["helpLanguage"])
    ? (value as Learner["helpLanguage"])
    : "en";
}

/** reading_minutes is numeric(1..240); a missing or unparsable value is 1. */
export function toReadingMinutes(value: unknown): number {
  const minutes = typeof value === "string" ? Number(value) : value;
  return typeof minutes === "number" && Number.isFinite(minutes) && minutes > 0 ? minutes : 1;
}

/** Keeps an empty string out of an optional field. */
function optional(value: string | null | undefined): string | undefined {
  if (typeof value !== "string") return undefined;
  return value === "" ? undefined : value;
}

// ---------------------------------------------------------------------------
// Pages and books
// ---------------------------------------------------------------------------

/**
 * pages.word_timings is jsonb and nothing in the database checks its shape,
 * so every element is validated. A malformed array yields undefined, which
 * the reader treats as "no timings" and falls back to TTS.
 */
export function toWordTimings(value: unknown): WordTiming[] | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined;
  const timings: WordTiming[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") return undefined;
    const { word, start, end } = entry as Record<string, unknown>;
    if (typeof word !== "string") return undefined;
    if (typeof start !== "number" || !Number.isFinite(start)) return undefined;
    if (typeof end !== "number" || !Number.isFinite(end)) return undefined;
    timings.push({ word, start, end });
  }
  return timings;
}

/** `bookId` comes from the parent row: embedded pages do not select book_id. */

/** The `TextVariety` keys a page may be stored under. Hebrew is not one. */
const TEXT_VARIETIES = ["en", "ar", "ar-spoken"] as const;

function toTextVariety(value: unknown): TextVariety | undefined {
  return TEXT_VARIETIES.includes(value as TextVariety) ? (value as TextVariety) : undefined;
}

/**
 * One stored variety of a page.
 *
 * `audio` and `wordTimings` belong to *this* variety, not to the Hebrew page.
 * Keeping them together is the point: a consumer that read the Hebrew timings
 * while showing Arabic text would highlight the wrong words.
 */
function toPageText(value: unknown): PageText | undefined {
  if (!value || typeof value !== "object") return undefined;
  const row = value as Record<string, unknown>;
  const text = typeof row.text === "string" ? row.text.trim() : "";
  if (!text) return undefined;

  const variety: PageText = { text };
  const translit = typeof row.translit === "string" ? row.translit.trim() : "";
  if (translit) variety.translit = translit;
  const audio = mediaUrl(optional(typeof row.audio === "string" ? row.audio : null));
  if (audio !== undefined) variety.audio = audio;
  const timings = toWordTimings(row.wordTimings);
  if (timings !== undefined) variety.wordTimings = timings;
  return variety;
}

/**
 * The book-level translation language, which is where it is stored.
 *
 * `pages.translation` holds the translated text and nothing that says what
 * language it is. Only `books.translation.language` does, so a page cannot be
 * keyed without its book. A book translated into Hebrew yields nothing, by
 * design: `Page.translations` has no Hebrew key, because the corpus is Hebrew
 * books with other languages hanging off them.
 */
export function toTranslationLanguage(value: unknown): TextVariety | undefined {
  if (!value || typeof value !== "object") return undefined;
  return toTextVariety((value as Record<string, unknown>).language);
}

/**
 * A page's varieties, from the two channels that store them.
 *
 * The two have different shapes on disk and this is the only place that knows
 * it: `translation` is a bare object whose language comes from the book, while
 * `extra_translations` is keyed by language code and says so itself. Anything
 * downstream reads `Page.translations` and never either column.
 */
function toTranslations(
  row: PageRow,
  translationLanguage: TextVariety | undefined,
): Partial<Record<TextVariety, PageText>> | undefined {
  const out: Partial<Record<TextVariety, PageText>> = {};

  if (translationLanguage) {
    const main = toPageText(row.translation);
    if (main) out[translationLanguage] = main;
  }

  if (row.extra_translations && typeof row.extra_translations === "object" && !Array.isArray(row.extra_translations)) {
    for (const [code, value] of Object.entries(row.extra_translations as Record<string, unknown>)) {
      const variety = toTextVariety(code);
      if (!variety || out[variety]) continue;
      const extra = toPageText(value);
      if (extra) out[variety] = extra;
    }
  }

  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * A page. `translationLanguage` comes from the book (see above); without it
 * the main translation channel cannot be keyed and is left out rather than
 * guessed at.
 */
export function toPage(bookId: string, row: PageRow, translationLanguage?: TextVariety): Page {
  const page: Page = {
    bookId,
    index: row.page_index,
    text: row.text ?? "",
  };
  const textNikud = optional(row.text_nikud);
  if (textNikud !== undefined) page.textNikud = textNikud;
  const image = mediaUrl(optional(row.image));
  if (image !== undefined) page.image = image;
  // Trimmed, unlike the other text fields: alt="   " is not an empty alt, it
  // is a description made of spaces. A screen reader announces a non-empty
  // alt as the picture's meaning, so whitespace is worse than nothing --
  // especially here, where for many words the picture IS the meaning.
  const imageAlt = optional(row.image_alt?.trim() ?? null);
  if (imageAlt !== undefined) page.imageAlt = imageAlt;
  const audio = mediaUrl(optional(row.audio));
  if (audio !== undefined) page.audio = audio;
  const wordTimings = toWordTimings(row.word_timings);
  if (wordTimings !== undefined) page.wordTimings = wordTimings;
  const translations = toTranslations(row, translationLanguage);
  if (translations !== undefined) page.translations = translations;
  return page;
}

/** Pages of a book row, in page_index order and re-indexed from 0. */
export function toPages(row: BookRow): Page[] {
  const translationLanguage = toTranslationLanguage(row.translation);
  return [...(row.pages ?? [])]
    .sort((a, b) => a.page_index - b.page_index)
    .map((page, index) => ({ ...toPage(row.id, page, translationLanguage), index }));
}

/**
 * A Book. `pages` is [] when the row carries no embedded pages, which is how
 * listBooks() keeps page text out of a listing query; see the note in
 * ./books.ts.
 */
/** The database allows only these three; anything else is a row we cannot trust. */
export function toBookLanguage(value: string | null): BookLanguage {
  return value === "en" || value === "ar" ? value : "he";
}

/**
 * A row of SHELF_BOOK_COLUMNS. A narrowing of BookRow, so a column added to
 * one is a column added to the other.
 */
export type ShelfBookRow = Pick<
  BookRow,
  "id" | "slug" | "title" | "summary" | "age_group" | "reading_minutes" | "cover_image"
>;

/**
 * What one shelf card shows. A narrowing of the domain BookSummary and NOT a
 * new shape: it is the same seven fields `ShelfEntry["book"]` already picked
 * out of BookSummary in src/components/learn/types.ts, so a narrowed listing
 * is assignable to the card without a cast or a second mapping.
 */
export type ShelfBook = Pick<
  BookSummary,
  "id" | "slug" | "title" | "summary" | "ageGroup" | "readingMinutes" | "coverImage"
>;

/** The seven fields of a card, mapped once. */
export function toShelfBook(row: ShelfBookRow): ShelfBook {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary ?? "",
    ageGroup: toAgeGroup(row.age_group),
    readingMinutes: toReadingMinutes(row.reading_minutes),
    coverImage: mediaUrl(row.cover_image ?? undefined) ?? "",
  };
}

/**
 * Everything but the pages. The listing path never materializes page text.
 *
 * Built on toShelfBook so the two listings cannot disagree about what an
 * absent summary, a string `reading_minutes` or a bare cover path means.
 */
export function toBookSummary(row: BookRow): BookSummary {
  return {
    ...toShelfBook(row),
    // books.language arrived after the initial migration and defaults to 'he';
    // 15 corpus books carry no value at all.
    language: toBookLanguage(row.language),
  };
}

export function toBook(row: BookRow): Book {
  return { ...toBookSummary(row), pages: toPages(row) };
}

// ---------------------------------------------------------------------------
// Learner
// ---------------------------------------------------------------------------

/**
 * A learner.
 *
 * `uiLanguage` and `learning` default to Hebrew when the column is null,
 * which is every row written before migration 0002. Hebrew is the documented
 * learner (ARABIC-SPOKEN.md), so it is the honest default rather than a
 * neutral-looking one — and a learner who picks otherwise overwrites it on
 * the first choice they make.
 */
export function toLearner(row: LearnerRow): Learner {
  return {
    id: row.id,
    nikudLevel: toNikudLevel(row.nikud_level),
    uiLanguage: toBookLanguage(row.ui_language),
    learning: toBookLanguage(row.learning),
    helpLanguage: toHelpLanguage(row.help_language),
    createdAt: iso(row.created_at),
  };
}

export function fromLearner(learner: Learner): LearnerRow {
  return {
    id: learner.id,
    nikud_level: toNikudLevel(learner.nikudLevel),
    help_language: toHelpLanguage(learner.helpLanguage),
    ui_language: toBookLanguage(learner.uiLanguage),
    learning: toBookLanguage(learner.learning),
    created_at: isoOr(learner.createdAt),
  };
}

export function toWordState(row: WordStateRow): WordState {
  return {
    lemma: row.lemma,
    strength: row.strength,
    dueAt: iso(row.due_at),
    seenAt: iso(row.seen_at),
  };
}

/** learner_words.strength is a smallint checked to 0..9. */
export const STRENGTH_MIN = 0;
export const STRENGTH_MAX = 9;

/** learner_words.lemma is checked to 1..40 characters. */
export const LEMMA_MAX_LENGTH = 40;

export function clampStrength(strength: number): number {
  if (!Number.isFinite(strength)) return STRENGTH_MIN;
  return Math.min(STRENGTH_MAX, Math.max(STRENGTH_MIN, Math.round(strength)));
}

export function isWritableLemma(lemma: unknown): lemma is string {
  return typeof lemma === "string" && lemma.length >= 1 && lemma.length <= LEMMA_MAX_LENGTH;
}

export function fromWordState(learnerId: string, state: WordState): WordStateWriteRow {
  const seenAt = isoOr(state.seenAt);
  return {
    learner_id: learnerId,
    lemma: state.lemma,
    strength: clampStrength(state.strength),
    due_at: isoOr(state.dueAt, seenAt),
    seen_at: seenAt,
  };
}

/**
 * The rows for one upsert statement.
 *
 * Two things the database would otherwise refuse or get wrong:
 *  - a lemma that appears twice makes ON CONFLICT DO UPDATE fail with
 *    "cannot affect row a second time", so the last state for a lemma wins;
 *  - a lemma outside the length check would abort the whole statement, so it
 *    is dropped (a 41-character "lemma" is a tokenizer bug, not learner data).
 */
export function fromWordStates(
  learnerId: string,
  states: readonly WordState[],
): { rows: WordStateWriteRow[]; skipped: number } {
  const byLemma = new Map<string, WordStateWriteRow>();
  let skipped = 0;
  for (const state of states) {
    if (!isWritableLemma(state?.lemma)) {
      skipped += 1;
      continue;
    }
    byLemma.set(state.lemma, fromWordState(learnerId, state));
  }
  return { rows: [...byLemma.values()], skipped };
}

// ---------------------------------------------------------------------------
// learner_books
// ---------------------------------------------------------------------------

export interface LearnerBookRow {
  book_id: string;
  started_at: string | null;
  finished_at: string | null;
}

export function toLearnerBook(row: LearnerBookRow): LearnerBook {
  const book: LearnerBook = { bookId: row.book_id, startedAt: isoOr(row.started_at) };
  // Absent, not null: a book still in progress has no finish time, and an
  // explicit null would read as "finished at an unknown moment".
  if (row.finished_at) book.finishedAt = iso(row.finished_at);
  return book;
}
