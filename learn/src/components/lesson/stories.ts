/**
 * WHAT THE LESSON SHOWS OF A MATCHED BOOK PAGE. Pure: no corpus, no `node:fs`,
 * no `server-only`, so the components and the tests both import it directly.
 * The matching itself belongs to src/lib/stories and NOTHING here reorders,
 * re-scores or pads what that module returns — `lessonPages` is the ranking
 * and this file is three presentation decisions on top of it.
 *
 * 1. WHICH QUERY A LESSON ASKS. `LESSON_BOOK_QUERY` is `publishedOnly` and
 *    `illustratedOnly` together, and the reason is in that module's header:
 *    `/media/*` serves published books only, so a draft book's illustration
 *    renders as a broken picture. The books section draws the picture — it is
 *    the whole value of the offer on this corpus — so it must ask for both.
 *    The cost is real and is accepted knowingly: on the Arabic artifact lesson
 *    1 has 883 matched pages and 147 of them survive these two filters. The
 *    886-page version would be a list of pages whose picture 404s.
 *
 *    AND THE LINK NEEDS IT TOO, not only the picture. `getBook` does not
 *    filter by status, so /read will happily open a draft book — with every
 *    illustration broken. `publishedOnly` is what keeps this section from
 *    handing out those links.
 *
 * 2. ONE PAGE PER BOOK. `lessonPages` ranks PAGES, and a book that uses a
 *    lesson's words on one page usually uses them on ten, so an un-deduped top
 *    ten is one book ten times. `bestPagePerBook` keeps the module's order and
 *    drops the later pages of a book already shown: it chooses nothing, it
 *    only hides a repeat. That is why the section asks for a POOL
 *    (`LESSON_BOOK_POOL`) and shows at most `LESSON_BOOKS` of it.
 *
 * 3. WHERE THE LINK GOES: /read/<slug>?page=<n>, and NOT through
 *    /learn/preteach/<slug>. The lesson has just taught these words, so
 *    pre-teaching them again is at best redundant — but the real reason is
 *    that pre-teach answers a different question. It computes coverage over
 *    the WHOLE book and refuses it when more than `PRETEACH_MAX` (10) words
 *    are unknown; measured on this corpus, 15 books of 505 open with 8 or
 *    fewer new words (docs/ARCHITECTURE.md). Sending these links through it
 *    would turn almost every one into "this book is not ready" and bounce the
 *    learner to the shelf — a dead end dressed as a lesson. The lesson's offer
 *    is not "read this book independently", which src/lib/stories refuses to
 *    let any screen claim; it is "meet these words in a real sentence". /read
 *    is the screen that does that: it opens AT the matched page and marks the
 *    words this learner knows inside it.
 *
 *    THE PAGE NUMBER IS OFF BY ONE, in the one place it has to be. A
 *    `StoryPage.pageIndex` is 0-based (the data layer re-indexes a book's
 *    pages from 0 and the artifact copies that), and /read reads `?page=` as
 *    1-based — `initialPage = page - 1`. `readHref` and `pageNumber` are the
 *    only two places in this folder that know it.
 */
import { firstSentences } from "@learn/components/games/text";
import { mediaUrl } from "@learn/lib/media/url";
import type { StoryPage } from "@learn/lib/stories/types";

/**
 * How many ranked pages the lesson asks for before deduping by book. Enough
 * that four different books survive on a lesson whose matches cluster in one
 * or two of them, and small enough to stay a slice of an in-memory array.
 */
export const LESSON_BOOK_POOL = 24;

/** How many books the section shows. A shelf, not a catalogue. */
export const LESSON_BOOKS = 4;

/**
 * What a screen that renders the illustration has to ask for. See 1 above —
 * this is not the module's default and it is not an oversight that it is not.
 */
export const LESSON_BOOK_QUERY = {
  publishedOnly: true,
  illustratedOnly: true,
  limit: LESSON_BOOK_POOL,
} as const;

/** The same question with nothing loaded: `lessonHasPages` takes this. */
export const LESSON_BOOK_PROBE = {
  publishedOnly: true,
  illustratedOnly: true,
} as const;

/**
 * WHAT THE LESSON FOUND, as four different facts rather than one empty list.
 *
 * An empty list is ambiguous and the four cases call for four different
 * sentences, which is why this is a union and not `StoryPage[]`:
 *
 *   books        there is something to offer.
 *   none         no page of this corpus uses this lesson's words. The honest
 *                answer for some lessons, and a screen must say it rather than
 *                reach for a weaker match (src/lib/stories's own words).
 *   unservable   pages DO use them, but none of them is a page this screen can
 *                show — a book that is not published, or a page with no
 *                illustration. `lessonHasPages` answers that without loading a
 *                page, and it is a different statement from "nothing uses
 *                these words".
 *   unknown      the story index could not be read at all. Not the same as an
 *                empty corpus, exactly as `GameMaterial.libraryError` is not
 *                the same as no material.
 */
export type LessonBookOffer =
  | { kind: "books"; pages: StoryPage[] }
  | { kind: "none" }
  | { kind: "unservable" }
  | { kind: "unknown" };

/**
 * The best page of each distinct book, in the order `lessonPages` gave them,
 * at most `max` of them. Keeps the module's ranking; only hides a repeat.
 */
export function bestPagePerBook(
  pages: readonly StoryPage[],
  max: number = LESSON_BOOKS,
): StoryPage[] {
  const seen = new Set<string>();
  const out: StoryPage[] = [];
  for (const page of pages) {
    if (max > 0 && out.length >= max) break;
    if (seen.has(page.bookId)) continue;
    seen.add(page.bookId);
    out.push(page);
  }
  return out;
}

/** The page number a person counts from one. */
export function pageNumber(page: Pick<StoryPage, "pageIndex">): number {
  return page.pageIndex + 1;
}

/**
 * Opens the book at its first page. The "open the book" step at the end of a
 * lesson mode uses this: the learner asked for the book, not for one page of
 * it, and opening on the last page of a 21-page book reads as a bug.
 */
export function bookHref(page: Pick<StoryPage, "bookSlug">): string {
  return `/learn/read/${encodeURIComponent(page.bookSlug)}`;
}

/**
 * Opens the book AT the matched page. See 3 above for why not pre-teach.
 * The lesson's book rows use this: each row shows a sentence of that page.
 */
export function readHref(page: Pick<StoryPage, "bookSlug" | "pageIndex">): string {
  return `/learn/read/${encodeURIComponent(page.bookSlug)}?page=${pageNumber(page)}`;
}

/**
 * How much of a page's text a row shows. The median matched page is 120
 * characters and the longest is 1,341 — a row cannot carry that, and the
 * learner is being shown WHICH page to open, not given the page.
 */
export const LESSON_SENTENCE_CHARS = 180;

/**
 * The page's opening, cut to WHOLE SENTENCES.
 *
 * `firstSentences` is borrowed from the games rather than written again here:
 * it already knows every sentence break the three languages use, and its
 * contract is the one that matters — never cut mid-sentence, because half a
 * sentence shows the learner words that were never written that way. On this
 * corpus 21 of 2,286 Arabic pages have a first sentence longer than the budget
 * and are returned whole, which is the right failure: the link opens the full
 * page either way.
 */
export function sentenceOf(page: Pick<StoryPage, "text">): string {
  return firstSentences(page.text, LESSON_SENTENCE_CHARS);
}

/**
 * The illustration as something a browser can fetch, or nothing.
 *
 * `StoryPage.image` is a STORED PATH, never a URL, and `mediaUrl` returns
 * undefined for a path it will not serve — so a malformed one renders as no
 * picture rather than as a broken one.
 */
export function pictureUrl(page: Pick<StoryPage, "image">): string | undefined {
  return mediaUrl(page.image);
}
