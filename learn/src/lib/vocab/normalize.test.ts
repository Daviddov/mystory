import { describe, expect, it } from "vitest";

import { protectedWords } from "@learn/lib/lang/protected";
import { normalize } from "./normalize";
import {
  MAX_PASSES,
  MIN_REMAINDER_COUNT,
  MIN_REMAINDER_LENGTH,
  MIN_REMAINDER_SHARE,
  PREFIXES,
  normalizeWith,
} from "./prefix";

/**
 * Two kinds of test here.
 *
 * `normalizeWith` tests feed a hand-written frequency table, so each guard of
 * the heuristic is pinned on its own.
 *
 * `normalize` tests read the prebuilt index in ./data, so they pin the actual
 * shipped behaviour — including the cases where it is plainly wrong. Those are
 * deliberate: rule 2 of docs/ARCHITECTURE.md says normalization is a heuristic,
 * and a limitation written down in a test is one nobody rediscovers in
 * production. They need `npm run vocab:build` to have been run.
 */

describe("the prefix table", () => {
  it("tries every multi-letter prefix before any single letter", () => {
    const firstSingle = PREFIXES.findIndex((prefix) => prefix.length === 1);
    const lastMulti = PREFIXES.map((p) => p.length).lastIndexOf(2);
    expect(lastMulti).toBeLessThan(firstSingle);
  });

  it("tries longer prefixes first", () => {
    const lengths = PREFIXES.map((prefix) => prefix.length);
    expect(lengths).toEqual([...lengths].sort((a, b) => b - a));
  });

  it("has the documented constants", () => {
    expect([MIN_REMAINDER_LENGTH, MIN_REMAINDER_COUNT, MIN_REMAINDER_SHARE, MAX_PASSES]).toEqual([
      2, 3, 0.15, 3,
    ]);
  });
});

describe("normalizeWith — the guards", () => {
  it("strips a single-letter prefix when the remainder is frequent enough", () => {
    expect(normalizeWith("הבית", { הבית: 20, בית: 100 })).toBe("בית");
  });

  it("leaves a word with no attachable prefix alone", () => {
    expect(normalizeWith("ילדה", { ילדה: 50, לדה: 90 })).toBe("ילדה");
  });

  it("refuses a remainder shorter than two letters", () => {
    expect(normalizeWith("הם", { הם: 1, ם: 9999 })).toBe("הם");
  });

  it("refuses a remainder seen fewer than three times", () => {
    expect(normalizeWith("הבית", { הבית: 1, בית: 2 })).toBe("הבית");
    expect(normalizeWith("הבית", { הבית: 1, בית: 3 })).toBe("בית");
  });

  it("refuses a remainder rarer than 15% of the word itself", () => {
    expect(normalizeWith("הבית", { הבית: 100, בית: 14 })).toBe("הבית");
    expect(normalizeWith("הבית", { הבית: 100, בית: 15 })).toBe("בית");
  });

  it("treats an unknown remainder as count zero", () => {
    expect(normalizeWith("הבית", {})).toBe("הבית");
  });

  it("prefers the longer prefix: כשה loses כש, not כ", () => {
    expect(normalizeWith("כשהילד", { הילד: 50, שהילד: 50 })).toBe("הילד");
  });

  it("peels one prefix per pass and keeps going", () => {
    // כש off, then ה off.
    expect(normalizeWith("כשהילד", { הילד: 50, ילד: 50 })).toBe("ילד");
  });

  it("stops after MAX_PASSES prefixes, leaving the rest attached", () => {
    const freq = { ששבית: 10, שבית: 10, בית: 10, "שששבית": 10 };
    expect(normalizeWith("ששששבית", freq)).toBe("שבית");
  });

  it("is a no-op on the empty string", () => {
    expect(normalizeWith("", {})).toBe("");
  });
});

describe("normalize — the shipped index", () => {
  it("strips the prefixes it should", () => {
    expect(normalize("והיא")).toBe("היא"); // ו off, ה kept: היא is a word
    expect(normalize("בבית")).toBe("בית");
    expect(normalize("מהבית")).toBe("בית"); // מה off in one pass
    expect(normalize("ושוב")).toBe("שוב");
    expect(normalize("הילדה")).toBe("ילדה");
    expect(normalize("כשהאורחים")).toBe("אורחים");
  });

  it("leaves a prefix-free word alone", () => {
    expect(normalize("שלום")).toBe("שלום");
    expect(normalize("ילדה")).toBe("ילדה");
  });

  it("is idempotent", () => {
    for (const word of ["והיא", "כשהאורחים", "שלום", "המרק"]) {
      expect(normalize(normalize(word))).toBe(normalize(word));
    }
  });

  // ---- Was KNOWN BAD. Fixed 2026-12-07 by the lexical guard. ----

  it("no longer over-strips a word that merely starts with a prefix letter", () => {
    // These four were pinned as wrong for as long as the guards were purely
    // statistical. The two whose base is vocabulary this course teaches are
    // now right, because src/lib/lang/protected.ts names them.
    expect(normalize("המרק")).toBe("מרק"); // "the soup" -> soup, was רק ("only")
    expect(normalize("הלחם")).toBe("לחם"); // "the bread" -> bread, was חם ("hot")
  });

  it("STILL KNOWN BAD: over-strips a word the lexicon does not name", () => {
    // The guard is a list, not an analyzer, so it only protects what someone
    // wrote down. These two are outside the beginner vocabulary and stay
    // wrong. The honest fix is a real morphological lexicon, not a longer
    // list — but a learner is never taught these, so they cost a coverage
    // count rather than a false claim about what the learner knows.
    expect(normalize("שהכי")).toBe("כי"); // "that the most" -> "because"
    expect(normalize("למשפחות")).toBe("פחות"); // "to families" -> "less"
  });

  it("KNOWN BAD: bare prefix fragments survive as their own lemmas", () => {
    // Fallout of tokenizing: see the apostrophe quirk in tokenize.test.ts.
    // Each of these is a top-100 entry in lemmas.json and none is a word a
    // learner should ever be taught.
    expect(normalize("ה")).toBe("ה");
    expect(normalize("שה")).toBe("שה");
    expect(normalize("ג")).toBe("ג");
  });
});

describe("the lexical guard", () => {
  // 64 of the 617 words this course teaches used to come back as a different
  // word. learner_words.lemma is keyed on this output, so the question-word
  // case made the knowledge model lie outright: למה, כמה and מה shared one row,
  // and a learner who knew "what" was recorded as knowing "why" and
  // "how many". See src/lib/lang/protected.ts.
  const lex = protectedWords("he");
  const none = new Set<string>();

  it("keeps a content word the statistical guards would have eaten", () => {
    const freq = { "לחם": 39, "חם": 120, "כלב": 38, "לב": 150, "לבן": 83, "בן": 300 };

    expect(normalizeWith("לחם", freq, lex)).toBe("לחם");
    expect(normalizeWith("כלב", freq, lex)).toBe("כלב");
    expect(normalizeWith("לבן", freq, lex)).toBe("לבן");
  });

  it("is what changed: the same table without it gives the old wrong answers", () => {
    const freq = { "לחם": 39, "חם": 120, "כלב": 38, "לב": 150 };

    expect(normalizeWith("לחם", freq, none)).toBe("חם");
    expect(normalizeWith("כלב", freq, none)).toBe("לב");
  });

  it("keeps three question words in three rows", () => {
    const freq = { "למה": 170, "כמה": 196, "מה": 795 };
    const lemmas = new Set([
      normalizeWith("למה", freq, lex),
      normalizeWith("כמה", freq, lex),
      normalizeWith("מה", freq, lex),
    ]);

    expect(lemmas.size).toBe(3);
    expect(new Set([
      normalizeWith("למה", freq, none),
      normalizeWith("כמה", freq, none),
      normalizeWith("מה", freq, none),
    ]).size).toBe(1);
  });

  it("still strips INTO a protected word, which is the whole point", () => {
    const freq = { "הכלב": 12, "כלב": 38, "לב": 150, "כשהילד": 4, "הילד": 40, "ילד": 52 };

    expect(normalizeWith("הכלב", freq, lex)).toBe("כלב");
    expect(normalizeWith("כשהילד", freq, lex)).toBe("ילד");
  });

  it("prefers a shorter prefix when a pair prefix would jump over the real word", () => {
    // ולחם matches the pair prefix ול and lands on חם without לחם ever being a
    // candidate. Preferring ו reaches לחם, which is protected and stops.
    const freq = { "ולחם": 3, "לחם": 39, "חם": 120, "ומים": 5, "מים": 171, "ים": 60 };

    expect(normalizeWith("ולחם", freq, lex)).toBe("לחם");
    expect(normalizeWith("ומים", freq, lex)).toBe("מים");
    expect(normalizeWith("ולחם", freq, none)).toBe("חם");
  });

  it("leaves a word the lexicon does not know to the statistical guards", () => {
    const freq = { "השולחן": 9, "שולחן": 30 };

    expect(normalizeWith("השולחן", freq, lex)).toBe("שולחן");
  });

  it("covers Hebrew and Arabic; English has no prefixes, so it needs none", () => {
    expect(protectedWords("he").size).toBeGreaterThan(500);
    expect(protectedWords("ar").size).toBeGreaterThan(500);
    expect(protectedWords("en").size).toBe(0);
    expect(protectedWords("xx").size).toBe(0);
  });

  it("agrees with the shipped corpus, not just a toy table", () => {
    // normalize() uses the real frequency artifact and the default lexicon.
    for (const word of ["לחם", "כלב", "לבן", "כחול", "שחור", "לשון", "למה", "כמה", "מרק", "שאל"]) {
      expect(normalize(word)).toBe(word);
    }
    expect(normalize("הכלב")).toBe("כלב");
    expect(normalize("ולחם")).toBe("לחם");
  });
});
