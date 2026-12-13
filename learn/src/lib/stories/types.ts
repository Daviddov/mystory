/**
 * The shapes this module emits and reads. Local to src/lib/stories on purpose.
 *
 * PURE: no `node:fs`, no `server-only`. The build script and the tests import
 * these directly; ./index re-exports them for callers.
 *
 * NOTHING HERE REDEFINES A CONTRACT TYPE. `Page` and `Book` in
 * src/lib/types.ts model a corpus row; these model a JOIN between a corpus
 * page and a lesson's word list, which nothing in the contract names. `ThemeId`
 * comes from src/lib/groups, `LanguageCode` from src/lib/lang, both imported
 * and never re-declared. If another module has to name these they belong in
 * the contract — say so rather than copying.
 *
 * WHAT IS DELIBERATELY ABSENT, and the reason this module exists at all:
 *
 *   there is no `readable`, no `level`, no `coverage`, no `ratio` and no
 *   `tokens` field anywhere below.
 *
 * No book in this corpus reaches the 95% known-word coverage that independent
 * reading needs — that was measured earlier in this project and held for no
 * book at any level. So the only claim these shapes can support is the true
 * one: "this page uses N words you have learned." A caller holding a
 * `StoryPage` can count the matched words and show the sentence; it has no
 * field to render as "you can read this now", because such a field would be a
 * lie the learner discovers on the first page.
 *
 * `text` is here and a word count is not. That is not an oversight either: a
 * running-word total sitting beside `matchCount` is a coverage ratio with the
 * division left as an exercise, and a blessed denominator invites exactly the
 * claim above. A caller that genuinely needs the page's length can count the
 * text it was given, and then it owns the claim.
 */
import type { ThemeId } from "@learn/lib/groups/types";
import type { LanguageCode } from "@learn/lib/lang";

/**
 * One book of the corpus, as much as a story card needs.
 *
 * `status` is the corpus's own `books.status`, verbatim, because the UI may
 * want to say *why* a page is not offered. `published` is the one question the
 * app actually asks — /media refuses anything that is not published, so an
 * illustration from a draft book renders as a broken image — and it is derived
 * here, once, rather than re-derived by every caller comparing a string.
 */
export interface StoryBook {
  id: string;
  slug: string;
  /** The book's own title, in the language the library is written in. */
  title: string;
  /** `books.status` as the corpus writes it: "published", "draft", ... */
  status: string;
  /** `status === "published"`. The only books `/media/*` will serve. */
  published: boolean;
}

/**
 * One page of the corpus, in ONE language: the sentence a learner would read.
 *
 * `text` is exactly what the corpus holds for this language — Arabic arrives
 * with its tashkīl, Hebrew arrives unpointed. The pointed Hebrew copy
 * (`Page.textNikud`) is NOT duplicated here; a reader that wants it has the
 * book id and the page index and can ask the data layer for the page itself.
 *
 * `image` is a STORED media path ("books/<bookId>/page-03.webp"), never a URL:
 * `mediaUrl()` turns it into one at render time so the signing route stays the
 * only thing that touches storage.
 */
export interface StoryPageText {
  bookId: string;
  /** `Page.index` where the corpus writes one, else the page's position. */
  pageIndex: number;
  text: string;
  /** Absent on a page with no illustration. */
  image?: string;
  /**
   * The corpus's own `imageAlt`, absent on most pages. Where it is present the
   * picture can be described to a learner with low vision and used by the
   * games; where it is absent the picture is decorative rather than described
   * by a sentence nobody wrote.
   */
  imageAlt?: string;
}

/**
 * One lesson word found on one page, with the evidence for it.
 *
 * `forms` are the spellings AS THE PAGE WRITES THEM, marks and all, so a
 * screen can highlight the exact substring it matched instead of searching for
 * the bare dictionary form and failing on وَالْكَلْبُ.
 */
export interface StoryWordHit {
  /** The lesson word, spelled as `GroupWord.word` spells it. */
  word: string;
  /** `GroupWord.lemma`: the key the knowledge layer stores. */
  lemma: string;
  /** The surface forms of `word` present on this page, as written. Sorted. */
  forms: string[];
  /** Occurrences on this page, summed over `forms`. */
  hits: number;
  /**
   * False when src/lib/groups/function-words names this word, or names the
   * form that matched. See ./rank for what that costs a page and why the rule
   * is a guard rather than a filter on this corpus.
   */
  weightBearing: boolean;
}

/** One matched page inside a lesson, as the artifact stores it. */
export interface StoryMatch {
  /** Key into `StoriesFile.pages`: `${bookId}#${pageIndex}`. */
  page: string;
  /** The lesson words on the page, best evidence first (see ./rank). */
  words: StoryWordHit[];
  /** Distinct lesson words on the page. `words.length`, kept for the log. */
  matchCount: number;
  /** How many of them are not function words. */
  weightBearingCount: number;
  /** ./rank's ordering number. An ordering, never a grade. */
  score: number;
}

/** One lesson's matched pages. */
export interface StoryLesson {
  theme: ThemeId;
  /** 1-based teaching order — the lesson number the learner sees. */
  order: number;
  /** The theme's English name, for logs and an English UI. */
  name: string;
  /**
   * The lesson's words in teaching order, as `GroupWord.word` spells them.
   * `stages()` from src/lib/groups/themes cuts THIS list, so a stage's words
   * are the same here as they are in the lesson screen.
   */
  words: string[];
  /** Pages, best first by ./rank. Every one carries at least one word hit. */
  pages: StoryMatch[];
}

/** The ranking as it was applied, carried into the artifact so it is auditable. */
export interface StoryRanking {
  /** Points per matched content word. */
  word: number;
  /** Points per matched word the function-word list names. */
  glueWord: number;
  /** Points for a page that carries an illustration. */
  illustration: number;
  /** Points for an illustration the corpus describes (`imageAlt`). */
  description: number;
  /** Pages dropped because every word they matched was glue. */
  glueOnlyDropped: number;
}

/** What scripts/build-stories.ts writes to ./data/<lang>.json. */
export interface StoriesFile {
  language: LanguageCode;
  /** ISO day, no clock: the artifact is byte-stable per corpus. */
  builtOn: string;
  /** Everything here was counted from the corpus this build read. */
  corpus: {
    /** Book folders read. */
    books: number;
    /** Of those, books carrying any text in this language. */
    booksWithLanguage: number;
    /** Books whose status is "published": the only ones `/media/*` serves. */
    booksPublished: number;
    /** Pages carrying text in this language. */
    pages: number;
    /** Of those, pages carrying an illustration. */
    pagesIllustrated: number;
    /** Of those, pages whose illustration the corpus describes. */
    pagesDescribed: number;
    /** Pages in this language that belong to a published book. */
    pagesPublished: number;
  };
  ranking: StoryRanking;
  /** Keyed by book id. */
  books: Record<string, StoryBook>;
  /** Keyed by `${bookId}#${pageIndex}`; one entry however many lessons hit it. */
  pages: Record<string, StoryPageText>;
  /** One per theme that matched anything, in teaching order. */
  lessons: StoryLesson[];
}

/**
 * What ./index hands a caller: a matched page with its book and its evidence
 * already joined, so a screen never has to walk two maps.
 *
 * Still no verdict. `matchCount` is a count of words met, `score` is this
 * module's own ordering, and `published` says whether the illustration can be
 * served — none of the three says the learner can read the book.
 */
export interface StoryPage {
  bookId: string;
  bookSlug: string;
  bookTitle: string;
  /** `books.status`, verbatim. */
  status: string;
  /** `/media/*` serves this book's illustration only when this is true. */
  published: boolean;
  pageIndex: number;
  /** The sentence, in the lesson's language, as the corpus writes it. */
  text: string;
  /** Stored media path, not a URL. Absent on a page with no illustration. */
  image?: string;
  imageAlt?: string;
  /** `image !== undefined`. The ranking input, spelled out. */
  illustrated: boolean;
  /** The lesson words on this page, best evidence first. */
  words: StoryWordHit[];
  /** Distinct lesson words on this page. The only number a screen should say. */
  matchCount: number;
  /** How many of them are not function words. */
  weightBearingCount: number;
  /** ./rank's ordering number. */
  score: number;
}
