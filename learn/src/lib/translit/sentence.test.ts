import { describe, expect, it } from "vitest";
import { sentenceTranslit, sentenceTranslits } from "./sentence";

const BARE = "ذات يوم تلتقي ثلاث قطط صغيرة بكلب كبير.";

describe("sentenceTranslit", () => {
  it("reads a sentence without vowel marks, and says it is approximate", () => {
    const reading = sentenceTranslit(BARE, "ar");
    expect(reading?.approximate).toBe(true);
    expect(reading?.text).not.toMatch(/[\u0600-\u06FF]/);
    expect(reading?.text.split(" ")).toHaveLength(8);
    expect(reading?.text.endsWith(".")).toBe(true);
  });

  it("turns Arabic punctuation into Hebrew punctuation", () => {
    expect(sentenceTranslit("أين قطط؟", "ar")?.text.endsWith("?")).toBe(true);
  });

  it("is exact when every word is vocalized or in the table", () => {
    expect(sentenceTranslit("أَنَا", "ar")?.approximate).toBe(false);
    expect(sentenceTranslit("my dog.", "en")).toEqual({ text: "מַאי דוֹג.", approximate: false });
  });

  it("leaves out what it cannot read", () => {
    expect(Object.keys(sentenceTranslits(["my dog.", "my zzzz."], "en"))).toEqual(["my dog."]);
    expect(sentenceTranslit("my zzzz.", "en")).toBeUndefined();
    expect(sentenceTranslit("שלום לכם", "he")).toBeUndefined();
  });
});
