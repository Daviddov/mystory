import { describe, expect, it, vi } from "vitest";
import type { StoryPage } from "@learn/lib/stories/types";

/**
 * FOUR DIFFERENT NOTHINGS, and the screen says which. The lesson's books
 * section renders a sentence per case, and the mapping from fact to sentence is
 * the thing that is easy to get wrong without noticing: every branch below
 * renders *something*, so a wrong branch is not a crash, it is a true-looking
 * sentence about the wrong thing.
 *
 * The story index is mocked because it reads a multi-megabyte artifact off
 * disk; what is under test is the branching, not the matching — src/lib/stories
 * has its own tests for that and this file never second-guesses its ranking.
 */
const index: {
  pages: StoryPage[];
  any: boolean;
  throws: boolean;
} = { pages: [], any: false, throws: false };

vi.mock("@learn/lib/stories", () => ({
  lessonPages: () => {
    if (index.throws) throw new Error("no artifact for this language");
    return index.pages;
  },
  lessonHasPages: () => {
    if (index.throws) throw new Error("no artifact for this language");
    return index.any;
  },
}));

import { lessonBookOffer, lessonBooks, lessonTheme } from "./books";
import type { Lesson } from "@learn/components/lesson/types";

function lesson(slug = "animals"): Lesson {
  return {
    slug,
    number: 11,
    title: "חיות",
    targetLanguage: "ar",
    uiLanguage: "he",
    nikudLevel: "full",
    stages: [],
  };
}

function page(over: Partial<StoryPage> = {}): StoryPage {
  return {
    bookId: "b",
    bookSlug: "b",
    bookTitle: "B",
    status: "published",
    published: true,
    pageIndex: 0,
    text: "نص",
    illustrated: true,
    image: "books/b/page-01.webp",
    words: [],
    matchCount: 1,
    weightBearingCount: 1,
    score: 4,
    ...over,
  };
}

function set(over: Partial<typeof index>): void {
  Object.assign(index, { pages: [], any: false, throws: false }, over);
}

describe("lessonBookOffer", () => {
  it("offers the matched pages, one per book", () => {
    set({ pages: [page({ bookId: "a" }), page({ bookId: "a", pageIndex: 4 }), page({ bookId: "c" })] });
    const offer = lessonBookOffer(lesson());
    expect(offer.kind).toBe("books");
    expect(offer.kind === "books" && offer.pages.map((entry) => entry.bookId)).toEqual(["a", "c"]);
  });

  it("says nothing matched when nothing matched", () => {
    set({ pages: [], any: false });
    expect(lessonBookOffer(lesson())).toEqual({ kind: "none" });
  });

  it("distinguishes 'matched, but not where we can show it'", () => {
    // The filtered query found nothing; the unfiltered question says the words
    // ARE in the corpus — a draft book, or a page with no illustration.
    set({ pages: [], any: true });
    expect(lessonBookOffer(lesson())).toEqual({ kind: "unservable" });
  });

  it("says the index could not be read rather than reporting an empty corpus", () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    set({ throws: true });
    expect(lessonBookOffer(lesson())).toEqual({ kind: "unknown" });
    quiet.mockRestore();
  });

  it("treats a slug that is not a theme as no books, not as a failure", () => {
    set({ pages: [page()], any: true });
    expect(lessonTheme(lesson("not-a-theme"))).toBeUndefined();
    expect(lessonBookOffer(lesson("not-a-theme"))).toEqual({ kind: "none" });
  });

  it("lessonBooks hands back the pages and an empty list for every other case", () => {
    set({ pages: [page()] });
    expect(lessonBooks(lesson(), 1)).toHaveLength(1);
    set({ pages: [], any: true });
    expect(lessonBooks(lesson(), 1)).toEqual([]);
  });
});
