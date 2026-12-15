import { describe, expect, it } from "vitest";
import {
  anchorScore,
  bareForm,
  canAnchor,
  minimumWords,
  rankAnchors,
  storyFirst,
  type BookEvidence,
} from "./anchor";
import { TALES, taleFor, talePieces, taleWords } from "./tales";
import { STORY_PICKS } from "./picks";

function book(partial: Partial<BookEvidence> & { slug: string }): BookEvidence {
  return {
    bookId: partial.slug,
    title: partial.slug,
    pages: 12,
    illustratedPages: 12,
    wordsPerPage: 20,
    words: [],
    hits: 0,
    forms: {},
    ...partial,
  };
}

describe("anchor stories", () => {
  it("asks more of a book the bigger the lesson", () => {
    expect(minimumWords(5)).toBe(2);
    expect(minimumWords(12)).toBe(3);
    expect(minimumWords(40)).toBe(4);
  });

  it("prefers more lesson words, then shorter pages", () => {
    const rich = book({ slug: "rich", words: ["a", "b", "c", "d", "e"], hits: 10, wordsPerPage: 30 });
    const short = book({ slug: "short", words: ["a", "b", "c", "d"], hits: 10, wordsPerPage: 10 });
    const same = book({ slug: "same", words: ["a", "b", "c", "d"], hits: 10, wordsPerPage: 40 });
    expect(rankAnchors([same, short, rich], 16).map((b) => b.slug)).toEqual(["rich", "short", "same"]);
    expect(anchorScore(short)).toBeGreaterThan(anchorScore(same));
  });

  it("refuses a book with too few lesson words or too few pictures", () => {
    expect(canAnchor(book({ slug: "x", words: ["a"] }), 5)).toBe(false);
    expect(canAnchor(book({ slug: "x", words: ["a", "b"], illustratedPages: 2 }), 5)).toBe(false);
    expect(canAnchor(book({ slug: "x", words: ["a", "b"] }), 5)).toBe(true);
  });

  it("puts the story's words first and keeps the order inside each half", () => {
    const words = ["w1", "w2", "w3", "w4"].map((target) => ({ target }));
    expect(storyFirst(words, new Set(["w3", "w1"])).map((w) => w.target)).toEqual(["w1", "w3", "w2", "w4"]);
  });

  it("compares forms without marks", () => {
    expect(bareForm("قُبَّعَة")).toBe("قبعة");
    expect(bareForm("שָׁלוֹם")).toBe("שלום");
    expect(bareForm("Hello")).toBe("hello");
  });
});

describe("written lesson stories", () => {
  it("cuts a page into text and words", () => {
    expect(talePieces("a [[x]] b [[y]]")).toEqual([
      { text: "a " },
      { word: "x" },
      { text: " b " },
      { word: "y" },
    ]);
  });

  it("every tale has pages, a refrain and lesson words, and ids are unique", () => {
    const ids = new Set<string>();
    for (const tale of TALES) {
      expect(ids.has(tale.id)).toBe(false);
      ids.add(tale.id);
      expect(tale.pages.length).toBeGreaterThanOrEqual(4);
      expect(tale.refrain.length).toBeGreaterThan(0);
      expect(taleWords(tale).length).toBeGreaterThanOrEqual(4);
      for (const page of tale.pages) {
        expect(page.art.length).toBeGreaterThan(0);
        // Unclosed brackets would show up as raw markup.
        expect(page.text.replace(/\[\[[^\]]+\]\]/g, "")).not.toMatch(/\[\[|\]\]/);
      }
    }
  });

  it("a pick for a written story has a written story behind it", () => {
    for (const [language, picks] of Object.entries(STORY_PICKS)) {
      for (const [theme, pick] of Object.entries(picks ?? {})) {
        if (pick?.tale) {
          expect(taleFor(language as "ar", "he", theme as "clothes")).toBeDefined();
        }
        expect(pick?.why.length).toBeGreaterThan(10);
      }
    }
  });
});
