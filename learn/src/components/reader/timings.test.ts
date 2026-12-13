import { describe, expect, it } from "vitest";
import type { WordTiming } from "@learn/lib/types";
import { speakableWord, spanOfWord, usableWordTimings } from "./timings";

const words = (...display: string[]) => display.map((d) => ({ display: d }));
const timings = (...pairs: [string, number, number][]): WordTiming[] =>
  pairs.map(([word, start, end]) => ({ word, start, end }));

const THREE = timings(["הַכֶּלֶב", 0, 0.5], ["רָץ", 0.5, 0.9], ["בַּגַּן", 0.9, 1.6]);

describe("usableWordTimings", () => {
  it("accepts timings that name the rendered words", () => {
    expect(usableWordTimings({ audio: "a.mp3", wordTimings: THREE }, words("הַכֶּלֶב", "רָץ", "בַּגַּן"))).toBe(THREE);
  });

  it("ignores vowel points, so narration of the pointed text fits a plain or mixed rendering", () => {
    expect(usableWordTimings({ audio: "a.mp3", wordTimings: THREE }, words("הכלב", "רץ", "בגן"))).toBe(THREE);
    expect(usableWordTimings({ audio: "a.mp3", wordTimings: THREE }, words("הַכֶּלֶב", "רץ", "בַּגַּן"))).toBe(THREE);
  });

  it("rejects timings for a different word, even when the count matches", () => {
    expect(usableWordTimings({ audio: "a.mp3", wordTimings: THREE }, words("החתול", "רץ", "בגן"))).toBeNull();
  });

  it("rejects a count mismatch", () => {
    expect(usableWordTimings({ audio: "a.mp3", wordTimings: THREE }, words("הכלב", "רץ"))).toBeNull();
  });

  it("rejects timings without audio to seek into, and an empty set", () => {
    expect(usableWordTimings({ wordTimings: THREE }, words("הכלב", "רץ", "בגן"))).toBeNull();
    expect(usableWordTimings({ audio: "a.mp3", wordTimings: [] }, [])).toBeNull();
    expect(usableWordTimings({ audio: "a.mp3" }, words("הכלב"))).toBeNull();
  });
});

describe("spanOfWord", () => {
  it("returns the span of a word", () => {
    expect(spanOfWord(THREE, 1)).toEqual({ word: "רָץ", start: 0.5, end: 0.9 });
  });

  it("returns null outside the page, with no timings, or for an unplayable span", () => {
    expect(spanOfWord(THREE, 9)).toBeNull();
    expect(spanOfWord(null, 0)).toBeNull();
    expect(spanOfWord(timings(["א", 1, 1]), 0)).toBeNull();
    expect(spanOfWord(timings(["א", 2, 1]), 0)).toBeNull();
    expect(spanOfWord([{ word: "א", start: 0, end: Number.NaN }], 0)).toBeNull();
  });
});

describe("speakableWord", () => {
  it("strips vowel points and surrounding punctuation but keeps the word whole", () => {
    expect(speakableWord("בַּגַּן,")).toBe("בגן");
    expect(speakableWord("«שלום!»")).toBe("שלום");
    expect(speakableWord("בית־ספר.")).toBe("בית־ספר");
  });

  it("returns an empty string when nothing is left to say", () => {
    expect(speakableWord("—")).toBe("");
    expect(speakableWord("  ")).toBe("");
  });
});
