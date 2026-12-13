import { describe, expect, it } from "vitest";

import { stripNikud, tokenize } from "./tokenize";

describe("stripNikud", () => {
  it("removes points and cantillation but keeps the letters", () => {
    expect(stripNikud("בְּרֵאשִׁ֖ית")).toBe("בראשית");
  });

  it("leaves unpointed text alone", () => {
    expect(stripNikud("שלום עולם")).toBe("שלום עולם");
  });
});

describe("tokenize", () => {
  it("returns the Hebrew words of pointed text, unpointed", () => {
    expect(tokenize("בְּרֵאשִׁית בָּרָא אֱלֹהִים")).toEqual(["בראשית", "ברא", "אלהים"]);
  });

  it("drops punctuation, Latin letters and digits", () => {
    expect(tokenize("שלום, world! 123 — מה?")).toEqual(["שלום", "מה"]);
  });

  it("keeps the final letter forms", () => {
    expect(tokenize("ילדים ארץ מלך כף אין")).toEqual(["ילדים", "ארץ", "מלך", "כף", "אין"]);
  });

  it("keeps a one-letter word", () => {
    expect(tokenize("א ב")).toEqual(["א", "ב"]);
  });

  it("returns nothing for empty, blank or Latin-only input", () => {
    expect(tokenize("")).toEqual([]);
    expect(tokenize("   \n\t ")).toEqual([]);
    expect(tokenize("hello world 42")).toEqual([]);
  });

  it("tokenizes a real corpus page", () => {
    expect(
      tokenize("בכפר על מורדות הר קניה שבמזרח אפריקה עבדה ילדה קטנה בשדות יחד עם אמא שלה."),
    ).toEqual([
      "בכפר",
      "על",
      "מורדות",
      "הר",
      "קניה",
      "שבמזרח",
      "אפריקה",
      "עבדה",
      "ילדה",
      "קטנה",
      "בשדות",
      "יחד",
      "עם",
      "אמא",
      "שלה",
    ]);
  });

  // ---- documented consequences of the "strip U+0591..U+05C7 first" rule ----

  it("KNOWN QUIRK: maqaf is inside the stripped range, so it joins two words", () => {
    // U+05BE sits in the nikud range, so it is removed before the words are
    // split and the two halves weld into one token. Right for the index, wrong
    // for display: the reading view splits words its own way. The corpus
    // figures in docs/ARCHITECTURE.md were produced this way; changing it
    // rebuilds every one of them.
    expect(tokenize("כל־כך")).toEqual(["כלכך"]);
    expect(tokenize("בית־ספר")).toEqual(["ביתספר"]);
  });

  it("KNOWN QUIRK: an apostrophe or geresh splits a word in two", () => {
    // Neither U+0027 nor geresh U+05F3 is a Hebrew letter, so transliterated
    // names break apart. This is where the stray one-letter lemmas come from:
    // ג'ובה and friends are why bare ג is the 96th most frequent "lemma" in
    // the index, and הרשל'ה is why bare ה is the 46th.
    expect(tokenize("ג'ובה")).toEqual(["ג", "ובה"]);
    expect(tokenize("הרשל׳ה")).toEqual(["הרשל", "ה"]);
  });
});
