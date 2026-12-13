/**
 * Normalization of both sides of an aligned pair. Pure — no artifact is read,
 * so the frequency tables here are small literals written for the case.
 *
 * Several of these pin behaviour that is WRONG as linguistics and right for
 * this module, the same way src/lib/vocab/normalize.test.ts does. Where that
 * is so, the test says why.
 */
import { describe, expect, it } from "vitest";

import { LANGUAGES } from "@learn/lib/lang";

import {
  type FrequencyTable,
  fold,
  glossKeyWith,
  prefixesFor,
  stripPrefixes,
  surfaceTokens,
} from "./normalize";

describe("fold", () => {
  it("strips nikud from Hebrew", () => {
    expect(fold("בַּכְּפָר", "he")).toBe("בכפר");
  });

  it("strips the maqaf with the rest of the U+0591..U+05C7 block", () => {
    // Welded, not split. src/lib/vocab/tokenize.ts explains why the corpus
    // index wants that, and this module's keys have to agree with it.
    expect(fold("בית־ספר", "he")).toBe("ביתספר");
  });

  it("strips tashkil, the dagger alif and tatweel from Arabic", () => {
    expect(fold("الْبَذْرَةُ", "ar")).toBe("البذره");
    expect(fold("كـــتاب", "ar")).toBe("كتاب");
  });

  it("folds the hamza carriers on alif together", () => {
    expect(fold("أمي", "ar")).toBe("امي");
    expect(fold("إلى", "ar")).toBe("الي");
    expect(fold("آها", "ar")).toBe("اها");
  });

  it("folds alif maqsura to ya and ta marbuta to ha", () => {
    // Standard Arabic IR folding. It merges مدرسة with مدرسه, which this
    // corpus spells both ways, and it is wrong on individual words — which is
    // why `GlossCandidate.display`, never the key, is what a learner sees.
    expect(fold("على", "ar")).toBe("علي");
    expect(fold("قطة", "ar")).toBe("قطه");
  });

  it("lowercases English and leaves it otherwise alone", () => {
    expect(fold("Mother's", "en")).toBe("mother's");
  });

  it("is idempotent", () => {
    for (const [word, lang] of [["الْبَذْرَةُ", "ar"], ["בַּכְּפָר", "he"], ["Dog", "en"]] as const) {
      expect(fold(fold(word, lang), lang)).toBe(fold(word, lang));
    }
  });
});

describe("prefixesFor", () => {
  it("is the language registry's own list, longest first", () => {
    const arabic = prefixesFor("ar");
    expect(new Set(arabic)).toEqual(new Set(LANGUAGES.ar.prefixes));
    for (let i = 1; i < arabic.length; i++) {
      expect((arabic[i - 1] as string).length).toBeGreaterThanOrEqual((arabic[i] as string).length);
    }
  });

  it("is empty for English, which glues nothing to the front of a word", () => {
    expect(prefixesFor("en")).toEqual([]);
  });
});

describe("stripPrefixes", () => {
  const freq: FrequencyTable = { كتاب: 100, ولد: 80, مدرسه: 60, بذره: 50, لب: 2 };

  it("strips the definite article when the remainder is a frequent word", () => {
    expect(stripPrefixes("الكتاب", prefixesFor("ar"), freq)).toBe("كتاب");
  });

  it("strips a particle glued to the article, longest prefix first", () => {
    expect(stripPrefixes("وبالكتاب", prefixesFor("ar"), freq)).toBe("كتاب");
  });

  it("leaves a word alone when the remainder is not a frequent corpus word", () => {
    expect(stripPrefixes("بيت", prefixesFor("ar"), freq)).toBe("بيت");
  });

  it("leaves a word alone when the remainder is too rare to pass the guard", () => {
    // لب is in the table but far too rare relative to كلب, so ك stays on.
    expect(stripPrefixes("كلب", prefixesFor("ar"), { ...freq, كلب: 90 })).toBe("كلب");
  });

  it("over-strips a word that merely begins with a prefix letter", () => {
    // Pinned on purpose, as the Hebrew heuristic's errors are: with no
    // competing count for كلب the guard has nothing to object to, and ك comes
    // off a word it does not belong to. This is why the build also keys the
    // table by exact spelling.
    expect(stripPrefixes("كلب", prefixesFor("ar"), { ...freq, لب: 50 })).toBe("لب");
  });

  it("does nothing when there are no prefixes to try", () => {
    expect(stripPrefixes("because", prefixesFor("en"), { ecause: 500 })).toBe("because");
  });
});

describe("surfaceTokens", () => {
  it("sends Hebrew through src/lib/vocab, marks and all its artifacts", () => {
    // A geresh is not a Hebrew letter, so it splits the word. The gloss build
    // then discards the one-character half; see MIN_KEY_LENGTH.
    expect(surfaceTokens("ג'ובה גדולה", "he")).toEqual(["ג", "ובה", "גדולה"]);
  });

  it("keeps Arabic marks, because the display form needs them", () => {
    expect(surfaceTokens("الْبَذْرَةُ الْعَجِيبَةُ", "ar")).toEqual(["الْبَذْرَةُ", "الْعَجِيبَةُ"]);
  });

  it("drops punctuation and keeps the English apostrophe", () => {
    expect(surfaceTokens("Mother's day, again!", "en")).toEqual(["Mother's", "day", "again"]);
  });

  it("is empty for empty input and for text with no words of that language", () => {
    expect(surfaceTokens("", "he")).toEqual([]);
    expect(surfaceTokens("12345 ...", "ar")).toEqual([]);
  });

  it("does not leak regex state between calls", () => {
    // LANGUAGES[...].word is a shared global RegExp; a stale lastIndex would
    // make the second call return a different answer from the first.
    expect(surfaceTokens("one two", "en")).toEqual(surfaceTokens("one two", "en"));
  });
});

describe("glossKeyWith", () => {
  it("folds and then strips, in that order", () => {
    // The table is keyed by folded forms, so a pointed spelling has to fold
    // first or the guard would look up a form that is not in it.
    expect(glossKeyWith("الْكِتَابُ", "ar", { كتاب: 100 })).toBe("كتاب");
  });

  it("gives Hebrew exactly what src/lib/vocab's heuristic gives", () => {
    const freq: FrequencyTable = { ילד: 100, הילד: 20 };
    expect(glossKeyWith("הַיֶּלֶד", "he", freq)).toBe("ילד");
  });

  it("only folds English", () => {
    expect(glossKeyWith("Dogs", "en", {})).toBe("dogs");
  });
});
