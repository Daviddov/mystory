import { describe, expect, it } from "vitest";
import {
  groupIntoLines,
  hasNikudMarks,
  pointedTextOf,
  resolveNikud,
  splitDisplayWords,
  stripNikudMarks,
  wordKey,
} from "./nikud";

const PLAIN = "הכלב רץ בגן";
const POINTED = "הַכֶּלֶב רָץ בַּגַּן";

const displays = (level: "full" | "partial" | "none", known: string[] = [], textNikud: string | undefined = POINTED) =>
  resolveNikud({ level, text: PLAIN, textNikud, isKnown: (word) => known.includes(word) }).words.map((w) => w.display);

describe("splitDisplayWords", () => {
  it("splits on whitespace and keeps attached punctuation", () => {
    expect(splitDisplayWords("שלום, עולם!")).toEqual(["שלום,", "עולם!"]);
  });

  it("counts a maqaf-joined pair as one word", () => {
    expect(splitDisplayWords("בית־ספר גדול")).toEqual(["בית־ספר", "גדול"]);
  });

  it("ignores empty lines and runs of whitespace", () => {
    expect(splitDisplayWords("  א \n\n  ב  ")).toEqual(["א", "ב"]);
  });
});

describe("nikud marks", () => {
  it("finds vowel points but not plain letters", () => {
    expect(hasNikudMarks(POINTED)).toBe(true);
    expect(hasNikudMarks(PLAIN)).toBe(false);
  });

  it("strips vowel points and keeps the maqaf", () => {
    expect(stripNikudMarks(POINTED)).toBe(PLAIN);
    expect(stripNikudMarks("בֵּית־סֵפֶר")).toBe("בית־ספר");
  });

  it("treats a textNikud without vowel points as absent", () => {
    expect(pointedTextOf({ textNikud: PLAIN })).toBeNull();
    expect(pointedTextOf({ textNikud: "   " })).toBeNull();
    expect(pointedTextOf({ textNikud: undefined })).toBeNull();
    expect(pointedTextOf({ textNikud: POINTED })).toBe(POINTED);
  });
});

describe("wordKey", () => {
  it("is the same for a word with and without vowels or attached punctuation", () => {
    expect(wordKey("בַּגַּן,")).toBe("בגן");
    expect(wordKey("בגן")).toBe("בגן");
    expect(wordKey("«שלום!»")).toBe("שלום");
  });

  it("keeps the maqaf inside a joined pair", () => {
    expect(wordKey("בֵּית־סֵפֶר.")).toBe("בית־ספר");
  });

  it("is empty when the token is only punctuation", () => {
    expect(wordKey("—")).toBe("");
  });
});

describe("resolveNikud", () => {
  it("renders the plain text at level none, even when vowels exist", () => {
    expect(displays("none")).toEqual(["הכלב", "רץ", "בגן"]);
  });

  it("renders the pointed text at level full", () => {
    expect(displays("full")).toEqual(["הַכֶּלֶב", "רָץ", "בַּגַּן"]);
  });

  it("renders the plain text at level full when the page has no vowels, and calls it no fallback", () => {
    const resolved = resolveNikud({ level: "full", text: PLAIN });
    expect(resolved.words.map((w) => w.display)).toEqual(["הכלב", "רץ", "בגן"]);
    expect(resolved.level).toBe("full");
    expect(resolved.fellBack).toBe(false);
  });

  it("keeps nikud only on the words the learner does not know", () => {
    expect(displays("partial", ["רץ"])).toEqual(["הַכֶּלֶב", "רץ", "בַּגַּן"]);
    expect(displays("partial", ["הכלב", "רץ", "בגן"])).toEqual(["הכלב", "רץ", "בגן"]);
    expect(displays("partial", [])).toEqual(["הַכֶּלֶב", "רָץ", "בַּגַּן"]);
  });

  it("matches isKnown on the unpointed form of the word", () => {
    const seen: string[] = [];
    resolveNikud({
      level: "partial",
      text: PLAIN,
      textNikud: POINTED,
      isKnown: (word) => {
        seen.push(word);
        return false;
      },
    });
    expect(seen).toEqual(["הכלב", "רץ", "בגן"]);
  });

  it("reports partial as partial and leaves the level alone", () => {
    const resolved = resolveNikud({ level: "partial", text: PLAIN, textNikud: POINTED, isKnown: () => true });
    expect(resolved.level).toBe("partial");
    expect(resolved.fellBack).toBe(false);
    expect(resolved.reason).toBeUndefined();
  });

  it("falls back to full rather than garbling the page when the sequences differ in length", () => {
    const resolved = resolveNikud({
      level: "partial",
      text: PLAIN,
      // Four pointed words against three plain ones: no positional alignment.
      textNikud: "הַכֶּלֶב הַקָּטָן רָץ בַּגַּן",
      isKnown: () => true,
    });
    expect(resolved.level).toBe("full");
    expect(resolved.fellBack).toBe(true);
    expect(resolved.reason).toBe("length-mismatch");
    expect(resolved.words.map((w) => w.display)).toEqual(["הַכֶּלֶב", "הַקָּטָן", "רָץ", "בַּגַּן"]);
    // Still usable for audio and lemma lookup: every word carries its plain form.
    expect(resolved.words.map((w) => w.plain)).toEqual(["הכלב", "הקטן", "רץ", "בגן"]);
  });

  it("falls back to the plain text when partial is asked for a page with no vowels", () => {
    const resolved = resolveNikud({ level: "partial", text: PLAIN, isKnown: () => false });
    expect(resolved.level).toBe("none");
    expect(resolved.fellBack).toBe(true);
    expect(resolved.reason).toBe("no-pointed-text");
    expect(resolved.words.map((w) => w.display)).toEqual(["הכלב", "רץ", "בגן"]);
  });

  it("numbers the words from zero so wordTimings indexes stay valid at every level", () => {
    for (const level of ["full", "partial", "none"] as const) {
      const resolved = resolveNikud({ level, text: PLAIN, textNikud: POINTED, isKnown: (w) => w === "רץ" });
      expect(resolved.words.map((w) => w.index)).toEqual([0, 1, 2]);
      expect(resolved.words.map((w) => w.plain)).toEqual(["הכלב", "רץ", "בגן"]);
      expect(resolved.words.every((w) => !hasNikudMarks(w.plain))).toBe(true);
    }
  });

  it("keeps the line breaks of the page", () => {
    const resolved = resolveNikud({ level: "none", text: "הכלב רץ\n\nבגן" });
    expect(resolved.lines.map((line) => line.map((w) => w.display))).toEqual([["הכלב", "רץ"], ["בגן"]]);
    expect(resolved.lines[1][0].index).toBe(2);
  });

  it("handles an empty page without throwing", () => {
    const resolved = resolveNikud({ level: "partial", text: "", textNikud: "" });
    expect(resolved.words).toEqual([]);
    expect(resolved.lines).toEqual([]);
  });
});

describe("groupIntoLines", () => {
  it("shows trailing words even when the source and the word list disagree", () => {
    const words = resolveNikud({ level: "none", text: "א ב ג" }).words;
    expect(groupIntoLines("א ב", words).flat()).toHaveLength(3);
  });
});
