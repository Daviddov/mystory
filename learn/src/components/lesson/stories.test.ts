import { describe, expect, it } from "vitest";
import type { StoryPage } from "@learn/lib/stories/types";
import {
  LESSON_BOOK_PROBE,
  LESSON_BOOK_QUERY,
  LESSON_SENTENCE_CHARS,
  bestPagePerBook,
  pageNumber,
  pictureUrl,
  readHref,
  sentenceOf,
} from "./stories";

/**
 * Three decisions are asserted here, and each of them is one the lesson screen
 * gets WRONG silently if it drifts:
 *
 *  1. THE QUERY. `publishedOnly` is not the default in src/lib/stories, and a
 *     screen that renders the illustration has to ask for it — /media/* serves
 *     nothing else, and `getBook` does not filter by status either, so without
 *     it the section hands out links to draft books with broken pictures. A
 *     flag flipped to false here would not fail to compile and would not throw
 *     at render; it would just quietly start serving broken images.
 *  2. ONE PAGE PER BOOK, keeping the module's order. A book that uses a
 *     lesson's word on one page usually uses it on ten, so an un-deduped list
 *     is one book ten times — and if the dedupe ever REORDERED, the screen
 *     would be showing its own ranking while claiming the module's.
 *  3. THE OFF-BY-ONE. `StoryPage.pageIndex` is 0-based and /read reads
 *     `?page=` as 1-based. Getting it wrong opens the page before the match,
 *     which looks like a plausible page and is the wrong one.
 */

function page(over: Partial<StoryPage> = {}): StoryPage {
  return {
    bookId: "book-a",
    bookSlug: "book-a",
    bookTitle: "A",
    status: "published",
    published: true,
    pageIndex: 0,
    text: "نص",
    illustrated: true,
    image: "books/book-a/page-01.webp",
    words: [],
    matchCount: 1,
    weightBearingCount: 1,
    score: 4,
    ...over,
  };
}

describe("the query a lesson asks the story index", () => {
  it("asks for published AND illustrated, because the rows draw the picture", () => {
    expect(LESSON_BOOK_QUERY.publishedOnly).toBe(true);
    expect(LESSON_BOOK_QUERY.illustratedOnly).toBe(true);
    expect(LESSON_BOOK_QUERY.limit).toBeGreaterThan(0);
  });

  it("probes with the same two filters, so the yes/no matches the list", () => {
    expect(LESSON_BOOK_PROBE.publishedOnly).toBe(LESSON_BOOK_QUERY.publishedOnly);
    expect(LESSON_BOOK_PROBE.illustratedOnly).toBe(LESSON_BOOK_QUERY.illustratedOnly);
  });
});

describe("bestPagePerBook", () => {
  it("keeps the first page of each book and the order they arrived in", () => {
    const kept = bestPagePerBook(
      [
        page({ bookId: "a", pageIndex: 3 }),
        page({ bookId: "a", pageIndex: 7 }),
        page({ bookId: "b", pageIndex: 1 }),
      ],
      4,
    );
    expect(kept.map((entry) => [entry.bookId, entry.pageIndex])).toEqual([
      ["a", 3],
      ["b", 1],
    ]);
  });

  it("stops at the cap", () => {
    const pages = ["a", "b", "c", "d", "e"].map((bookId) => page({ bookId }));
    expect(bestPagePerBook(pages, 2)).toHaveLength(2);
  });

  it("returns nothing for nothing: a lesson with no match gets an empty list", () => {
    expect(bestPagePerBook([], 4)).toEqual([]);
  });
});

describe("the link into the book", () => {
  it("opens the matched page, counting from one", () => {
    expect(pageNumber(page({ pageIndex: 0 }))).toBe(1);
    expect(readHref(page({ bookSlug: "a-tiny-seed", pageIndex: 3 }))).toBe(
      "/learn/read/a-tiny-seed?page=4",
    );
  });

  it("escapes a slug rather than building a broken URL out of it", () => {
    expect(readHref(page({ bookSlug: "a b", pageIndex: 0 }))).toBe("/learn/read/a%20b?page=1");
  });
});

describe("the sentence a row shows", () => {
  it("takes whole sentences, not a character budget's worth of one", () => {
    const text = "جملة أولى. جملة ثانية. " + "ك".repeat(LESSON_SENTENCE_CHARS);
    const shown = sentenceOf({ text });
    expect(shown).toBe("جملة أولى. جملة ثانية.");
  });

  it("returns a single over-long sentence whole rather than dropping the page", () => {
    const text = "ك".repeat(LESSON_SENTENCE_CHARS + 50);
    expect(sentenceOf({ text })).toBe(text);
  });
});

describe("the illustration", () => {
  it("resolves the stored path through the media route", () => {
    expect(pictureUrl(page())).toBe("/learn/media/books/book-a/page-01.webp");
  });

  it("is nothing at all rather than a broken src", () => {
    expect(pictureUrl({ image: undefined })).toBeUndefined();
    expect(pictureUrl({ image: "books/../secret.webp" })).toBeUndefined();
  });
});
