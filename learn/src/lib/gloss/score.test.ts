/**
 * The scoring core and the lookup rule. Pure — no artifact is read here, so
 * these pass on a fresh clone before `npm run gloss:build` has ever run.
 *
 * The threshold cases are the ones that matter: the module's whole claim is
 * that it refuses rather than guesses, and a regression there ships a wrong
 * meaning to a learner rather than failing a build.
 */
import { describe, expect, it } from "vitest";

import {
  type Evidence,
  type GlossCandidate,
  type GlossTable,
  EMIT_FLOOR,
  MAX_CANDIDATES,
  MIN_KEY_LENGTH,
  MIN_PAIRS,
  clearing,
  confidence,
  dice,
  lookup,
  rankCandidates,
} from "./score";

function evidence(overrides: Partial<Evidence> = {}): Evidence {
  return { cooc: 20, dfSource: 40, dfTarget: 40, forward: 0.8, backward: 0.8, ...overrides };
}

function candidate(overrides: Partial<GlossCandidate> = {}): GlossCandidate {
  return { word: "x", display: "x", confidence: 0.9, pairs: 10, ...overrides };
}

describe("dice", () => {
  it("is 1 when the two forms occur in exactly the same segments", () => {
    expect(dice(evidence({ cooc: 30, dfSource: 30, dfTarget: 30 }))).toBe(1);
  });

  it("falls as the target form spreads over segments the source is not in", () => {
    const tight = dice(evidence({ cooc: 30, dfSource: 30, dfTarget: 40 }));
    const loose = dice(evidence({ cooc: 30, dfSource: 30, dfTarget: 400 }));
    expect(tight).toBeGreaterThan(loose);
  });

  it("is what punishes a function word", () => {
    // A target word in nearly every segment: Arabic ال, English "the".
    expect(dice(evidence({ cooc: 25, dfSource: 25, dfTarget: 2400 }))).toBeLessThan(0.03);
  });

  it("is 0 rather than NaN when neither form was ever seen", () => {
    expect(dice(evidence({ cooc: 0, dfSource: 0, dfTarget: 0 }))).toBe(0);
  });
});

describe("confidence", () => {
  it("is the geometric mean of the three signals", () => {
    const score = confidence(evidence({ cooc: 20, dfSource: 20, dfTarget: 20, forward: 0.5, backward: 0.25 }));
    // dice is 1 here, so the mean is cbrt(1 * 0.5 * 0.25).
    expect(score).toBeCloseTo(Math.cbrt(0.125), 10);
  });

  it("refuses evidence from fewer than MIN_PAIRS segments, however perfect", () => {
    const perfect = { cooc: MIN_PAIRS - 1, dfSource: MIN_PAIRS - 1, dfTarget: MIN_PAIRS - 1, forward: 1, backward: 1 };
    expect(dice(perfect)).toBe(1);
    expect(confidence(perfect)).toBe(0);
  });

  it("accepts the same evidence at exactly MIN_PAIRS", () => {
    expect(
      confidence({ cooc: MIN_PAIRS, dfSource: MIN_PAIRS, dfTarget: MIN_PAIRS, forward: 1, backward: 1 }),
    ).toBe(1);
  });

  it("lets any one signal veto the pair, which a weighted sum would not", () => {
    expect(confidence(evidence({ forward: 0 }))).toBe(0);
    expect(confidence(evidence({ backward: 0 }))).toBe(0);
    expect(confidence(evidence({ cooc: 20, dfSource: 1e9, dfTarget: 1e9 }))).toBeLessThan(0.01);
  });

  it("is monotone in every signal", () => {
    const base = confidence(evidence());
    expect(confidence(evidence({ forward: 0.9 }))).toBeGreaterThan(base);
    expect(confidence(evidence({ backward: 0.9 }))).toBeGreaterThan(base);
    expect(confidence(evidence({ cooc: 30 }))).toBeGreaterThan(base);
  });

  it("never exceeds 1", () => {
    expect(confidence(evidence({ cooc: 40, dfSource: 40, dfTarget: 40, forward: 1, backward: 1 }))).toBe(1);
  });
});

describe("rankCandidates", () => {
  it("orders by confidence and caps at MAX_CANDIDATES", () => {
    const ranked = rankCandidates([
      candidate({ word: "a", confidence: 0.2 }),
      candidate({ word: "b", confidence: 0.9 }),
      candidate({ word: "c", confidence: 0.5 }),
      candidate({ word: "d", confidence: 0.7 }),
    ]);
    expect(ranked).toHaveLength(MAX_CANDIDATES);
    expect(ranked.map((entry) => entry.word)).toEqual(["b", "d", "c"]);
  });

  it("breaks ties on the form, so a rebuild is byte-identical", () => {
    const ranked = rankCandidates([
      candidate({ word: "zebra", confidence: 0.5 }),
      candidate({ word: "apple", confidence: 0.5 }),
    ]);
    expect(ranked.map((entry) => entry.word)).toEqual(["apple", "zebra"]);
  });

  it("drops everything below the emit floor", () => {
    expect(rankCandidates([candidate({ confidence: EMIT_FLOOR - 0.001 })])).toEqual([]);
    expect(rankCandidates([candidate({ confidence: EMIT_FLOOR })])).toHaveLength(1);
  });
});

describe("clearing", () => {
  it("is undefined for no candidates and for none that clear", () => {
    expect(clearing(undefined, 0.5)).toBeUndefined();
    expect(clearing([], 0.5)).toBeUndefined();
    expect(clearing([candidate({ confidence: 0.49 })], 0.5)).toBeUndefined();
  });

  it("keeps only the candidates at or above the floor, not just the best one", () => {
    const kept = clearing(
      [candidate({ word: "a", confidence: 0.9 }), candidate({ word: "b", confidence: 0.2 })],
      0.5,
    );
    expect(kept?.map((entry) => entry.word)).toEqual(["a"]);
  });
});

describe("lookup", () => {
  /**
   * The shape of the real failure this rule exists for: `normalize` maps both
   * לב ("heart") and כלב ("dog") to the lemma לב, the corpus says כלב far more
   * often, so the lemma's gloss is "dog" — and לב's own evidence is not.
   */
  const table: Pick<GlossTable, "entries" | "forms"> = {
    entries: {
      "לב": [candidate({ word: "dog", display: "dog", confidence: 0.74 })],
      "שמש": [candidate({ word: "sun", display: "the sun", confidence: 0.92 })],
    },
    forms: {
      "כלב": [candidate({ word: "dog", display: "dog", confidence: 0.31 })],
      "לב": [
        candidate({ word: "attention", display: "attention", confidence: 0.25 }),
        candidate({ word: "heart", display: "heart", confidence: 0.18 }),
      ],
      "שמש": [candidate({ word: "sun", display: "the sun", confidence: 0.1 })],
    },
  };

  it("answers from the exact spelling when it clears the floor", () => {
    expect(lookup(table, "כלב", "לב", 0.3)?.[0]?.display).toBe("dog");
  });

  it("refuses the lemma when the spelling's own evidence disagrees with it", () => {
    // This is the whole point: לב must not be glossed "dog".
    expect(lookup(table, "לב", "לב", 0.5)).toBeUndefined();
  });

  it("lets the lemma amplify an answer the spelling already points at", () => {
    // שמש has three aligned pages of its own and scores 0.1; its lemma, which
    // also carries השמש and בשמש, scores 0.92 on the same word.
    expect(lookup(table, "שמש", "שמש", 0.5)?.[0]?.confidence).toBe(0.92);
  });

  it("amplifies only up to the lemma's own number, not past it", () => {
    expect(lookup(table, "שמש", "שמש", 0.95)).toBeUndefined();
  });

  it("refuses the lemma for a spelling with no direct evidence at all", () => {
    // No forms entry means fewer than MIN_PAIRS aligned pages under that
    // spelling, so nothing says the lemma's gloss is about this word.
    expect(lookup(table, "כלבים", "לב", 0.3)).toBeUndefined();
  });

  it("refuses a one-character key, which is a tokenizer fragment and not a word", () => {
    const fragments = {
      entries: { "א": [candidate({ confidence: 1 })] },
      forms: { "א": [candidate({ confidence: 1 })] },
    };
    expect(MIN_KEY_LENGTH).toBe(2);
    expect(lookup(fragments, "א", "א", 0.5)).toBeUndefined();
  });

  it("refuses a word the table has never seen", () => {
    expect(lookup(table, "מטוס", "מטוס", 0.5)).toBeUndefined();
  });

  it("refuses everything at a floor nothing can clear", () => {
    expect(lookup(table, "כלב", "לב", 1.01)).toBeUndefined();
    expect(lookup(table, "שמש", "שמש", 1.01)).toBeUndefined();
  });
});
