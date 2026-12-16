import { describe, expect, it } from "vitest";
import { translitLine, translitOf } from "./of";

describe("transliteration lookup", () => {
  it("reads lesson English words from the table", () => {
    expect(translitOf("she", "en")).toBe("שִׁי");
    expect(translitOf("She!", "en")).toBe("שִׁי");
    expect(translitOf("zzzz", "en")).toBeUndefined();
  });

  it("gives a line only when every word is covered", () => {
    expect(translitLine("she zzzz", "en")).toBeUndefined();
    expect(translitLine("my dog.", "en")).toBe("מַאי דוֹג.");
  });

  it("transliterates vocalized Arabic and refuses bare letters", () => {
    expect(translitOf("أَنَا", "ar")).toBeTruthy();
    expect(translitOf("انا", "ar")).toBeUndefined();
  });

  it("has nothing for Hebrew", () => {
    expect(translitOf("שלום", "he")).toBeUndefined();
  });
});
