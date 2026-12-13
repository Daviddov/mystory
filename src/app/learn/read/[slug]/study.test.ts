import { describe, expect, it, vi } from "vitest";
import { isWord, type StudyWord } from "@learn/components/reader/study-types";
import type { Book } from "@learn/lib/types";

// The written table for this one sentence: every word, the last one blank.
vi.mock("@learn/lib/word-gloss", () => ({
  wordGlosses: (plain: readonly string[]) =>
    plain.join(" ") === "كان يحدث كل صباح شيء مهم" ? ["היה", "קורה", "כל", "בוקר", "דבר", ""] : undefined,
}));

const { studyPages } = await import("./study");

function book(arabic: string, hebrew: string): Book {
  return {
    slug: "b",
    pages: [{ index: 0, text: hebrew, translations: { ar: { text: arabic } } }],
  } as unknown as Book;
}

describe("studyPages written glosses", () => {
  it("puts the written gloss under every word, over the aligner's", () => {
    const [page] = studyPages(book("كان يحدث كل صباح شيء مهم.", "קרה כל בוקר דבר חשוב."), "ar", "he");
    const words = page!.segments[0].tokens.filter(isWord) as StudyWord[];
    const glosses = Object.fromEntries(words.map((w) => [w.plain, w.gloss]));
    expect(glosses["كان"]).toBe("היה");
    expect(glosses["يحدث"]).toBe("קורה");
    expect(glosses["صباح"]).toBe("בוקר");
    // A blank written gloss leaves the aligner's answer.
    expect(words.every((w) => w.plain === "مهم" || w.gloss)).toBe(true);
    expect(words.filter((w) => w.plain !== "مهم").some((w) => w.glossGuess)).toBe(false);
  });

  it("leaves a sentence the table does not know to the aligner", () => {
    const [page] = studyPages(book("الولد يأكل.", "הילד אוכל."), "ar", "he");
    const words = page!.segments[0].tokens.filter(isWord) as StudyWord[];
    expect(words.find((w) => w.plain === "كان")).toBeUndefined();
  });
});
