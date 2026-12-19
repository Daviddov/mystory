/**
 * PUBLIC API of the story-pages module. Everyone else imports only what is
 * listed here.
 *
 * WHAT THIS MODULE IS FOR. src/lib/groups decides which ~820 words a language
 * teaches and in which of 19 themed lessons; the library holds illustrated
 * picture books, which is the whole reason the product exists. Nothing joined
 * the two, so a learner finished a stage and there was nothing to read. This
 * module answers one question:
 *
 *   FOR A GIVEN LESSON, WHICH CORPUS PAGES USE THAT LESSON'S WORDS?
 *
 * Ranked, with the evidence attached: which words the page used, the spellings
 * it used them in, whether it carries an illustration and whether that
 * illustration can be served.
 *
 * THE ONE CLAIM IT SUPPORTS, and the reason its shapes look the way they do.
 * These are not graded readers. No book in this corpus reaches the 95%
 * known-word coverage independent reading needs — measured earlier in this
 * project, and it held for no book at any level — so NOTHING HERE MAY SAY OR
 * IMPLY "you can read this now". What is true, and valuable from lesson 1, is
 * narrower:
 *
 *   "this page uses N words you have learned."
 *
 * Meeting a known word inside a real sentence, beside its illustration, is
 * retrieval practice in context. Claiming readability would be a lie the
 * learner discovers on the first page. So this API hands back the matched
 * words and their count and never a `readable` flag, a level or a coverage
 * ratio: a caller has nothing to render as the false claim. ./types sets out
 * every field that is deliberately missing and why.
 *
 * IT NEVER PADS. A lesson whose pages are thin gets a short list, and a lesson
 * with nothing gets an empty array — `lessonPages` returning `[]` means "no
 * page of this corpus uses this lesson's words well enough to offer", and a
 * screen should say so rather than show a weak match. `lessonHasPages` is
 * there so a menu can tell that in advance.
 *
 * PUBLISHED IS ABOUT THE PICTURE, NOT THE SENTENCE. `/media/*` 404s anything
 * that is not a published book, so a draft book's illustration renders broken —
 * but its TEXT is perfectly readable and the match is perfectly real. The
 * default is therefore unfiltered, with `published` and `status` on every page
 * so a screen that must render the picture can ask for `publishedOnly` and
 * `illustratedOnly` together.
 *
 * SERVER ONLY — ./load reads the artifacts off disk with `node:fs`. Call these
 * from a server component, a server action or a script and pass the result to
 * the client.
 *
 * PURE, and safe in a client bundle, but NOT through this file, which pulls in
 * ./load and therefore `server-only`. Import those from their own modules:
 *
 *   import { RANKING, DEFAULT_PAGE_LIMIT } from "@learn/lib/stories/rank";
 *   import { matchPage, textWords } from "@learn/lib/stories/match";
 */
import "server-only";
import { STAGE_SIZE, stages } from "@learn/lib/groups/themes";
import type { ThemeId } from "@learn/lib/groups/types";
import type { LanguageCode } from "@learn/lib/lang";

import { isPublishedNow } from "./live";
import { storiesFile } from "./load";
import { restrictHits } from "./match";
import {
  DEFAULT_PAGE_LIMIT,
  MIN_MATCHES,
  pageKey,
  rankPages,
  scoreOf,
  weightBearingCount,
} from "./rank";
import type { StoriesFile, StoryBook, StoryLesson, StoryPage, StoryPageText } from "./types";

export type {
  StoriesFile,
  StoryBook,
  StoryLesson,
  StoryMatch,
  StoryPage,
  StoryPageText,
  StoryRanking,
  StoryWordHit,
} from "./types";

/** The ranking's weights and the API's default cap. Pure; see ./rank. */
export { DEFAULT_PAGE_LIMIT, MIN_MATCHES, RANKING } from "./rank";

/** What a caller may narrow the list by. Every field is optional. */
export interface StoryPageQuery {
  /**
   * How many pages at most. Defaults to `DEFAULT_PAGE_LIMIT`; pass `0` for
   * every match the artifact holds, which a revision screen or a game may
   * genuinely want and a lesson card never does.
   */
  limit?: number;
  /**
   * The fewest lesson words a page must use to be offered. Defaults to
   * `MIN_MATCHES` (one), which ./rank argues for at length. Raising it is how
   * a caller asks for a denser list; it is never lowered below one, because a
   * page that matched nothing is not a match.
   */
  minMatches?: number;
  /**
   * Only pages from a published book. Ask for this when the screen must render
   * the illustration: `/media/*` serves nothing else. It is NOT the default —
   * see the header.
   */
  publishedOnly?: boolean;
  /** Only pages that carry an illustration at all. */
  illustratedOnly?: boolean;
}

function lessonOf(file: StoriesFile, theme: ThemeId): StoryLesson | undefined {
  return file.lessons.find((lesson) => lesson.theme === theme);
}

/** The artifact's two maps joined onto one page. */
function toPage(
  page: StoryPageText,
  book: StoryBook,
  words: StoryPage["words"],
  score: number,
): StoryPage {
  return {
    bookId: book.id,
    bookSlug: book.slug,
    bookTitle: book.title,
    status: book.status,
    published: isPublishedNow(book.id, book.published),
    pageIndex: page.pageIndex,
    text: page.text,
    ...(page.image ? { image: page.image } : {}),
    ...(page.imageAlt ? { imageAlt: page.imageAlt } : {}),
    illustrated: Boolean(page.image),
    words,
    matchCount: words.length,
    weightBearingCount: weightBearingCount(words),
    score,
  };
}

/**
 * The matched pages of one lesson, best first.
 *
 * `allowed`, when given, narrows each page's hits to a subset of the lesson's
 * words — that is how a stage reuses the lesson's matches instead of
 * re-reading the corpus — and the page is re-scored on what survives, so a
 * stage's order is the stage's own and not the lesson's.
 *
 * An unknown theme and a theme with no pages both yield `[]`. A caller should
 * treat the first as "not a lesson" and the second as "nothing to read yet";
 * `lessonHasPages` tells them apart without loading a page.
 */
function pagesFor(
  language: LanguageCode,
  theme: ThemeId,
  query: StoryPageQuery,
  allowed?: ReadonlySet<string>,
): StoryPage[] {
  const file = storiesFile(language);
  const lesson = lessonOf(file, theme);
  if (!lesson) return [];

  const floor = Math.max(query.minMatches ?? MIN_MATCHES, MIN_MATCHES);
  const out: StoryPage[] = [];

  for (const match of lesson.pages) {
    const page = file.pages[match.page];
    if (!page) continue;
    const book = file.books[page.bookId];
    if (!book) continue;
    if (query.publishedOnly && !isPublishedNow(book.id, book.published)) continue;
    if (query.illustratedOnly && !page.image) continue;

    const words = allowed ? restrictHits(match.words, allowed) : match.words;
    if (weightBearingCount(words) < floor) continue;

    // Re-scored rather than reused when the hits were narrowed: `match.score`
    // was earned by words this stage has not taught.
    const score = allowed
      ? scoreOf(words, {
          illustrated: Boolean(page.image),
          described: Boolean(page.imageAlt),
        })
      : match.score;
    out.push(toPage(page, book, words, score));
  }

  const ranked = rankPages(out, (candidate) => pageKey(candidate.bookId, candidate.pageIndex));
  const limit = query.limit ?? DEFAULT_PAGE_LIMIT;
  return limit > 0 ? ranked.slice(0, limit) : ranked;
}

/**
 * The published books that carry a DESCRIBED illustration, most first.
 *
 * WHY A CALLER NEEDS THIS. A picture game asks a learner what a picture shows,
 * so it needs pages whose picture has an `imageAlt` — the corpus's own
 * description, written by whoever made the book. Measured on this corpus:
 * 6,373 pages are illustrated but only 2,430 carry a description, and they are
 * concentrated in 204 books, 140 of them published. A caller that opens six
 * books sampled from the whole library therefore finds almost none, and
 * reports "no material" about a corpus that has plenty — which is the bug this
 * function exists to end. The index already knows which pages those are; this
 * just turns that into a book order.
 *
 * Returns ids, not books: the caller owns reading them, and this module never
 * touches the database.
 */
export function describedBookIds(language: LanguageCode): string[] {
  const file = storiesFile(language);
  const counts = new Map<string, number>();
  for (const page of Object.values(file.pages)) {
    if (!page.image || !page.imageAlt) continue;
    const book = file.books[page.bookId];
    if (!book || !isPublishedNow(book.id, book.published)) continue;
    counts.set(page.bookId, (counts.get(page.bookId) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

/**
 * The pages a lesson can offer, best first and capped.
 *
 * Empty means empty: no page of this corpus uses this lesson's words. On the
 * corpus this artifact was built from, that is the honest answer for some
 * lessons and a screen must say so rather than reach for a weaker match.
 */
export function lessonPages(
  language: LanguageCode,
  theme: ThemeId,
  query: StoryPageQuery = {},
): StoryPage[] {
  return pagesFor(language, theme, query);
}

/**
 * The pages for ONE STAGE of a lesson: the same matches, narrowed to the eight
 * words that stage teaches (`STAGE_SIZE` in src/lib/groups/themes, applied to
 * the same word order the lesson screen uses) and re-ranked on them.
 *
 * `stage` is 0-based, matching `stages()`. Out of range yields `[]`.
 */
export function stagePages(
  language: LanguageCode,
  theme: ThemeId,
  stage: number,
  query: StoryPageQuery = {},
): StoryPage[] {
  const file = storiesFile(language);
  const lesson = lessonOf(file, theme);
  if (!lesson) return [];
  const words = stages(lesson.words, STAGE_SIZE)[stage];
  if (!words || words.length === 0) return [];
  return pagesFor(language, theme, query, new Set(words));
}

/**
 * The words a stage teaches, in teaching order, as this artifact recorded
 * them. Lets a caller label a stage's reading list without loading the groups
 * artifact as well.
 */
export function stageWords(language: LanguageCode, theme: ThemeId, stage: number): string[] {
  const lesson = lessonOf(storiesFile(language), theme);
  if (!lesson) return [];
  return stages(lesson.words, STAGE_SIZE)[stage] ?? [];
}

/** How many stages a lesson's word list breaks into. 0 for an unknown theme. */
export function stageCount(language: LanguageCode, theme: ThemeId): number {
  const lesson = lessonOf(storiesFile(language), theme);
  if (!lesson) return 0;
  return Math.ceil(lesson.words.length / STAGE_SIZE);
}

/**
 * Has this lesson anything to read at all, under these conditions? Cheaper
 * than `lessonPages(...).length > 0` for a menu, and it is the question a
 * screen has to ask before it offers the learner a button.
 */
export function lessonHasPages(
  language: LanguageCode,
  theme: ThemeId,
  query: StoryPageQuery = {},
): boolean {
  return pagesFor(language, theme, { ...query, limit: 1 }).length > 0;
}

/** One lesson's shape without its pages: enough for a menu row. */
export interface LessonStories {
  theme: ThemeId;
  /** 1-based teaching order: the lesson number the learner sees. */
  order: number;
  /** The theme's English name. */
  name: string;
  wordCount: number;
  /** Matched pages in the artifact, before any of this query's filters. */
  pageCount: number;
  /** Of those, how many a published book would let `/media/*` illustrate. */
  servableCount: number;
}

/**
 * Every lesson of a language with how much it has to read, in teaching order.
 *
 * Lessons with NO pages are included, with zeroes. A menu needs to know which
 * lessons starve in order to say so; dropping them here would make a thin
 * lesson indistinguishable from a lesson that does not exist.
 */
export function listLessonStories(language: LanguageCode): LessonStories[] {
  const file = storiesFile(language);
  return file.lessons
    .map((lesson) => {
      let servable = 0;
      for (const match of lesson.pages) {
        const page = file.pages[match.page];
        const book = page ? file.books[page.bookId] : undefined;
        if (page?.image && book && isPublishedNow(book.id, book.published)) servable += 1;
      }
      return {
        theme: lesson.theme,
        order: lesson.order,
        name: lesson.name,
        wordCount: lesson.words.length,
        pageCount: lesson.pages.length,
        servableCount: servable,
      };
    })
    .sort((a, b) => a.order - b.order);
}

/**
 * What the artifact was built from, and the ranking it was built with. For
 * diagnostics and an about screen — and so a reader of a page list can check
 * that the corpus behind it is the whole library and not a subset.
 */
export function storiesCorpus(language: LanguageCode): StoriesFile["corpus"] {
  return storiesFile(language).corpus;
}

export function storiesRanking(language: LanguageCode): StoriesFile["ranking"] {
  return storiesFile(language).ranking;
}

/** The day the artifact was built, as an ISO date. */
export function storiesBuiltOn(language: LanguageCode): string {
  return storiesFile(language).builtOn;
}
