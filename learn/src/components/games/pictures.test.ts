import { describe, expect, it } from "vitest";

import {
  answerable,
  buildPicturePickItems,
  buildSentencePickItems,
  buildPictureRounds,
  describedPictures,
} from "./pictures";
import type { PicturePage } from "./types";

/**
 * Two rules are under test here, and each decides whether this game measures
 * comprehension at all.
 *
 * 1. THE WRONG PICTURES COME FROM OTHER BOOKS, and from different ones. Four
 *    pictures out of one story share a palette, a line and a cast, so the
 *    learner who reads the sentence is no better off than the one who guesses.
 *
 * 2. EVERY PICTURE ON OFFER IS ONE THE CORPUS DESCRIBES. `Page.imageAlt` is
 *    the only evidence available that an illustration shows something in
 *    particular — the files themselves are not reachable from the server, and
 *    a "quality score" invented here would silently decide which pages a
 *    learner ever sees. It is also the button's accessible name. A page with
 *    no description is dropped rather than shown as one of four answers, even
 *    when that empties the board.
 */

function page(book: string, index: number, text: string, alt: string): PicturePage {
  return {
    id: `${book}:${index}`,
    bookId: book,
    bookSlug: `slug-${book}`,
    bookTitle: `ספר ${book}`,
    pageIndex: index,
    lang: "he",
    text,
    image: `/media/books/${book}/page-${index}.webp`,
    imageAlt: alt,
  };
}

/** The same page with its description taken away: what the corpus often has. */
function undescribed(item: PicturePage): PicturePage {
  return { ...item, imageAlt: "" };
}

const BOOKS = ["a", "b", "c", "d", "e"];

const PAGES: PicturePage[] = BOOKS.flatMap((book) => [
  page(book, 0, `ילד אחד הלך בדרך ${book}`, `ציור של ילד ${book}`),
  page(book, 1, `חתול גדול ישב על גדר ${book}`, `ציור של חתול ${book}`),
]);

describe("buildPicturePickItems", () => {
  it("draws every wrong picture from a different other book", () => {
    const items = buildPicturePickItems(PAGES);
    expect(items.length).toBeGreaterThan(0);

    for (const item of items) {
      const correct = item.options.filter((option) => option.correct);
      expect(correct).toHaveLength(1);

      const answerBook = correct[0].id.split(":")[0];
      const wrongBooks = item.options
        .filter((option) => !option.correct)
        .map((option) => option.id.split(":")[0]);

      expect(wrongBooks).not.toContain(answerBook);
      expect(new Set(wrongBooks).size).toBe(wrongBooks.length);
    }
  });

  it("never shows the same picture twice in one item", () => {
    for (const item of buildPicturePickItems(PAGES)) {
      const images = item.options.map((option) => option.image);
      expect(new Set(images).size).toBe(images.length);
    }
  });

  it("drops every item when there are not four books to draw from", () => {
    const thin = PAGES.filter((item) => ["a", "b", "c"].includes(item.bookId));
    expect(buildPicturePickItems(thin)).toHaveLength(0);
  });

  it("passes alt text through verbatim and invents none", () => {
    for (const item of buildPicturePickItems(PAGES)) {
      for (const option of item.options) {
        const source = PAGES.find((candidate) => candidate.id === option.id);
        expect(option.imageAlt).toBe(source?.imageAlt);
      }
    }
  });

  it("refuses a caption of one or two words", () => {
    const short = BOOKS.map((book) => page(book, 0, "חתול", `ציור ${book}`));
    expect(buildPicturePickItems(short)).toHaveLength(0);
  });

  it("refuses a picture the corpus does not describe", () => {
    const none = PAGES.map(undescribed);
    expect(answerable(none[0])).toBe(false);
    expect(buildPicturePickItems(none)).toHaveLength(0);
    expect(buildSentencePickItems(none)).toHaveLength(0);
    expect(buildPictureRounds(none)).toHaveLength(0);
  });

  it("refuses a description made of spaces, which is not a description", () => {
    expect(answerable({ ...PAGES[0], imageAlt: "   " })).toBe(false);
  });

  it("starves rather than lowering the bar: four described books are needed", () => {
    // Five books, but only three of them have a described page: the other two
    // illustrate the same words and nobody wrote what their pictures show.
    const thin = [
      ...PAGES.filter((item) => ["a", "b", "c"].includes(item.bookId)),
      ...PAGES.filter((item) => ["d", "e"].includes(item.bookId)).map(undescribed),
    ];
    expect(buildPicturePickItems(thin)).toHaveLength(0);
    expect(describedPictures(thin).usable.every((item) => item.imageAlt.length > 0)).toBe(true);
    expect(describedPictures(thin).refused).toBe(4);
  });

  it("every option carries the corpus's own description as its name", () => {
    for (const item of buildPicturePickItems(PAGES)) {
      for (const option of item.options) {
        const source = PAGES.find((candidate) => candidate.id === option.id);
        expect(option.imageAlt).toBe(source?.imageAlt);
        expect(option.imageAlt.length).toBeGreaterThan(0);
      }
    }
  });
});

describe("buildSentencePickItems", () => {
  it("offers one correct sentence and the rest from other books", () => {
    const items = buildSentencePickItems(PAGES);
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(item.choices.filter((choice) => choice.correct)).toHaveLength(1);
      expect(new Set(item.choices.map((choice) => choice.text)).size).toBe(item.choices.length);
    }
  });
});

describe("buildPictureRounds", () => {
  it("mixes both directions without asking about the same page twice", () => {
    const rounds = buildPictureRounds(PAGES, { maxItems: 6 });
    const ids = rounds.map((round) =>
      round.kind === "picture" ? round.item.id : round.item.picture.id,
    );
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(rounds.map((round) => round.kind)).size).toBe(2);
  });
});
