import { describe, expect, it } from "vitest";
import { COVERAGE_FLUENT, COVERAGE_MIN, KNOWN_THRESHOLD, type BookVocab, type Lemma, type WordState } from "@learn/lib/types";
import { coverageOf, knownLemmas, rankBooks, rankReadiness, readinessOf } from "./coverage";

/** A BookVocab whose `tokens` is the sum of its lemma counts, as the real build produces. */
function book(bookId: string, lemmas: Record<Lemma, number>, tokens?: number): BookVocab {
  const summed = Object.values(lemmas).reduce((total, count) => total + count, 0);
  return { bookId, tokens: tokens ?? summed, lemmas };
}

/** A synthetic frequency-ranked base list: `base1` is the commonest word. */
function base(n: number): Set<Lemma> {
  const known = new Set<Lemma>();
  for (let i = 1; i <= n; i += 1) known.add(`base${i}`);
  return known;
}

function state(lemma: Lemma, strength: number): WordState {
  return { lemma, strength, dueAt: "2026-01-01T00:00:00.000Z", seenAt: "2026-01-01T00:00:00.000Z" };
}

describe("knownLemmas", () => {
  it("keeps only lemmas at or above KNOWN_THRESHOLD", () => {
    const known = knownLemmas([
      state("never", 0),
      state("met", 1),
      state("pretaught", KNOWN_THRESHOLD),
      state("recalled", 3),
      state("solid", 9),
    ]);

    expect([...known].sort()).toEqual(["pretaught", "recalled", "solid"]);
    expect(known.has("never")).toBe(false);
    expect(known.has("met")).toBe(false);
  });

  it("is empty for a learner with no history", () => {
    expect(knownLemmas([]).size).toBe(0);
  });

  it("deduplicates and takes the strongest reading of a repeated lemma", () => {
    const known = knownLemmas([state("שלי", 1), state("שלי", 4)]);
    expect(known.size).toBe(1);
    expect(known.has("שלי")).toBe(true);
  });
});

describe("coverageOf — running words, not distinct lemmas", () => {
  it("weights each lemma by how often it appears in the book", () => {
    // 2 distinct lemmas, 10 running words. Distinct-lemma coverage would say
    // 0.5; the number that matters is 0.9.
    const vocab = book("b", { common: 9, rare: 1 });
    const cover = coverageOf(vocab, new Set(["common"]));

    expect(cover.ratio).toBeCloseTo(0.9, 12);
    expect(cover.unknown).toEqual(["rare"]);
  });

  it("returns the book id it was asked about", () => {
    expect(coverageOf(book("the-red-ball", { a: 1 }), new Set()).bookId).toBe("the-red-ball");
  });

  it("sorts unknown lemmas by in-book frequency, descending, ties by lemma", () => {
    const vocab = book("b", { rare: 1, commonest: 9, middling: 4, alsoRare: 1 });
    expect(coverageOf(vocab, new Set()).unknown).toEqual(["commonest", "middling", "alsoRare", "rare"]);
  });
});

describe("coverageOf — preTeachCount", () => {
  it("is 0 when the learner is already at target", () => {
    const cover = coverageOf(book("b", { known: 19, new: 1 }), new Set(["known"]));
    expect(cover.ratio).toBeCloseTo(0.95, 12);
    expect(cover.preTeachCount).toBe(0);
  });

  it("treats a coverage of exactly the target as clearing it (no float-boundary miss)", () => {
    // 19/20 = 0.95 exactly at the target; 0.95 is not representable in binary,
    // so a naive >= can fail here.
    for (const [tokens, knownRunning] of [[20, 19], [100, 95], [40, 38], [60, 57], [80, 76]]) {
      const vocab = book(`t${tokens}`, { known: knownRunning, new: tokens - knownRunning });
      expect(coverageOf(vocab, new Set(["known"])).preTeachCount).toBe(0);
    }
  });

  it("counts one word when the learner is a single word short", () => {
    // 18/20 = 0.90. Target needs >= 19 running words, the one unknown buys 2.
    const cover = coverageOf(book("b", { known: 18, new: 2 }), new Set(["known"]));
    expect(cover.preTeachCount).toBe(1);
  });

  it("takes the most frequent unknowns first, so the count is the smallest possible", () => {
    // 80 known of 100. Needs 15 more running words. Greedy: 9 + 6 = 15 -> 2.
    const vocab = book("b", { known: 80, big: 9, mid: 6, small: 3, tiny: 2 });
    const cover = coverageOf(vocab, new Set(["known"]));

    expect(cover.unknown).toEqual(["big", "mid", "small", "tiny"]);
    expect(cover.preTeachCount).toBe(2);
  });

  it("rises as the target rises", () => {
    const vocab = book("b", { known: 80, a: 5, b: 5, c: 5, d: 5 });
    const known = new Set(["known"]);

    expect(coverageOf(vocab, known, 0.8).preTeachCount).toBe(0);
    expect(coverageOf(vocab, known, COVERAGE_MIN).preTeachCount).toBe(3);
    expect(coverageOf(vocab, known, COVERAGE_FLUENT).preTeachCount).toBe(4);
  });
});

describe("coverageOf — the measured corpus cases", () => {
  // Two real books from the 505-book library, read against a 500-word base.
  // These are the numbers the product's claim rests on: with a 500-word base a
  // handful of books open with a single new word.
  const base500 = base(500);

  it('"הכדור האדום שלי" (59 running words) needs exactly 1 new word to clear 95%', () => {
    const redBall = book("my-red-ball", {
      // 55 of the 59 running words come from the 500-word base.
      base1: 8, base2: 7, base3: 6, base4: 5, base5: 5,
      base6: 4, base7: 4, base8: 4, base9: 3, base10: 3,
      base11: 2, base12: 2, base13: 1, base14: 1,
      // 4 running words do not.
      אדום: 3,
      התגלגל: 1,
    });

    expect(redBall.tokens).toBe(59);

    const cover = coverageOf(redBall, base500);

    // 55/59 = 0.932. 0.95 x 59 = 56.05, so 57 running words must be covered.
    // Pre-teaching "אדום" buys 3 -> 58. One word.
    expect(cover.ratio).toBeCloseTo(55 / 59, 12);
    expect(cover.unknown).toEqual(["אדום", "התגלגל"]);
    expect(cover.preTeachCount).toBe(1);
  });

  it('"החברים שלי" (50 running words) needs 3', () => {
    const friends = book("my-friends", {
      // 44 of the 50 running words come from the 500-word base.
      base1: 7, base2: 6, base3: 5, base4: 5, base5: 4,
      base6: 4, base7: 3, base8: 3, base9: 2, base10: 2,
      base11: 1, base12: 1, base13: 1,
      // 6 running words do not.
      חברים: 2,
      משחקים: 1,
      ביחד: 1,
      צוחקים: 1,
      מתחבאים: 1,
    });

    expect(friends.tokens).toBe(50);

    const cover = coverageOf(friends, base500);

    // 44/50 = 0.88. 0.95 x 50 = 47.5, so 48 running words must be covered.
    // Greedy: 2 -> 46, 1 -> 47, 1 -> 48. Three words.
    expect(cover.ratio).toBeCloseTo(0.88, 12);
    expect(cover.unknown[0]).toBe("חברים");
    expect(cover.preTeachCount).toBe(3);
  });

  it("neither book is readable from the base list alone — pre-teaching is the product", () => {
    const redBall = book("my-red-ball", { base1: 55, אדום: 3, התגלגל: 1 });
    const friends = book("my-friends", { base1: 44, חברים: 2, משחקים: 1, ביחד: 1, צוחקים: 1, מתחבאים: 1 });

    for (const vocab of [redBall, friends]) {
      expect(coverageOf(vocab, base500).ratio).toBeLessThan(COVERAGE_MIN);
    }
  });
});

describe("coverageOf — edge cases", () => {
  it("does not divide by zero on a book with no tokens", () => {
    const cover = coverageOf({ bookId: "empty", tokens: 0, lemmas: {} }, new Set(["anything"]));

    expect(Number.isNaN(cover.ratio)).toBe(false);
    expect(cover.ratio).toBe(1);
    expect(cover.unknown).toEqual([]);
    expect(cover.preTeachCount).toBe(0);
  });

  it("reports a zero-token book that still lists lemmas without NaN or Infinity", () => {
    const cover = coverageOf({ bookId: "broken", tokens: 0, lemmas: { a: 2 } }, new Set());

    expect(Number.isFinite(cover.ratio)).toBe(true);
    expect(cover.ratio).toBe(1);
    expect(cover.unknown).toEqual(["a"]);
    expect(cover.preTeachCount).toBe(0);
  });

  it("handles a learner who knows nothing", () => {
    const cover = coverageOf(book("b", { a: 5, b: 3, c: 2 }), new Set());

    expect(cover.ratio).toBe(0);
    expect(cover.unknown).toEqual(["a", "b", "c"]);
    expect(cover.preTeachCount).toBe(3);
  });

  it("handles a learner who knows everything", () => {
    const cover = coverageOf(book("b", { a: 5, b: 3, c: 2 }), new Set(["a", "b", "c"]));

    expect(cover.ratio).toBe(1);
    expect(cover.unknown).toEqual([]);
    expect(cover.preTeachCount).toBe(0);
  });

  it("requires every unknown lemma at a target of 1.0", () => {
    const vocab = book("b", { known: 90, a: 5, b: 3, c: 2 });
    const cover = coverageOf(vocab, new Set(["known"]), 1);

    expect(cover.preTeachCount).toBe(3);
    expect(cover.preTeachCount).toBe(cover.unknown.length);
  });

  it("asks for nothing at a target of 1.0 when the learner already knows the whole book", () => {
    expect(coverageOf(book("b", { a: 5, b: 5 }), new Set(["a", "b"]), 1).preTeachCount).toBe(0);
  });

  it("ignores lemmas the learner knows that are not in the book", () => {
    const vocab = book("b", { a: 9, b: 1 });
    const bare = coverageOf(vocab, new Set(["a"]));
    const padded = coverageOf(vocab, new Set(["a", "notInBook", "alsoNotInBook"]));

    expect(padded).toEqual(bare);
    expect(padded.ratio).toBeCloseTo(0.9, 12);
  });

  it("caps preTeachCount at the number of unknowns when the target is unreachable", () => {
    // Lemma counts sum to 90 but the book is 100 running words: 10 tokens were
    // dropped by normalization, so even every unknown cannot reach 1.0.
    const vocab = book("lossy", { known: 50, a: 30, b: 10 }, 100);
    const cover = coverageOf(vocab, new Set(["known"]), 1);

    expect(cover.preTeachCount).toBe(2);
    expect(cover.unknown).toHaveLength(2);
  });

  it("clamps ratio to 1 when the lemma counts exceed the token total", () => {
    const cover = coverageOf(book("inconsistent", { a: 60, b: 60 }, 100), new Set(["a", "b"]));
    expect(cover.ratio).toBe(1);
  });

  it("falls back to COVERAGE_MIN on a NaN target and clamps an out-of-range one", () => {
    const vocab = book("b", { known: 80, a: 5, b: 5, c: 5, d: 5 });
    const known = new Set(["known"]);

    expect(coverageOf(vocab, known, Number.NaN).preTeachCount).toBe(coverageOf(vocab, known).preTeachCount);
    expect(coverageOf(vocab, known, 2).preTeachCount).toBe(coverageOf(vocab, known, 1).preTeachCount);
    expect(coverageOf(vocab, known, -1).preTeachCount).toBe(0);
  });

  it("mutates neither the book nor the known set", () => {
    const lemmas = { a: 9, b: 1 };
    const vocab = book("b", lemmas);
    const known = new Set(["a"]);

    coverageOf(vocab, known, COVERAGE_FLUENT);

    expect(vocab.lemmas).toEqual({ a: 9, b: 1 });
    expect(vocab.tokens).toBe(10);
    expect([...known]).toEqual(["a"]);
  });
});

describe("rankBooks", () => {
  it("puts the smallest pre-teach first", () => {
    const known = new Set(["known"]);
    const books = [
      book("needs-three", { known: 80, a: 5, b: 5, c: 5, d: 5 }),
      book("needs-none", { known: 19, a: 1 }),
      book("needs-one", { known: 18, a: 2 }),
    ];

    expect(rankBooks(books, known).map((c) => c.bookId)).toEqual(["needs-none", "needs-one", "needs-three"]);
  });

  it("breaks a tie on pre-teach with the shorter book, then the book id", () => {
    const known = new Set(["known"]);
    const books = [
      book("long", { known: 190, a: 10 }),
      book("short-z", { known: 19, a: 1 }),
      book("short-a", { known: 19, a: 1 }),
    ];

    const ranked = rankBooks(books, known);

    expect(ranked.map((c) => c.preTeachCount)).toEqual([0, 0, 0]);
    expect(ranked.map((c) => c.bookId)).toEqual(["short-a", "short-z", "long"]);
  });

  it("returns one Coverage per book and keeps them all", () => {
    const books = [book("a", { x: 1 }), book("b", { y: 1 }), book("c", { z: 1 })];
    const ranked = rankBooks(books, new Set());

    expect(ranked).toHaveLength(3);
    expect(new Set(ranked.map((c) => c.bookId))).toEqual(new Set(["a", "b", "c"]));
  });

  it("honours the target: the best next book at 0.95 is not the best at 0.98", () => {
    const known = new Set(["known"]);
    // Already at 0.95, but its five remaining words are all singletons, so
    // reaching 0.98 costs three of them.
    const flat = book("flat-tail", { known: 95, a: 1, b: 1, c: 1, d: 1, e: 1 });
    // A word short of 0.95, but its one unknown word is worth six tokens, so
    // that single word clears 0.98 too.
    const oneFatWord = book("one-fat-word", { known: 94, big: 6 });

    expect(flat.tokens).toBe(100);
    expect(oneFatWord.tokens).toBe(100);

    const at95 = rankBooks([flat, oneFatWord], known, COVERAGE_MIN);
    expect(at95.map((c) => c.bookId)).toEqual(["flat-tail", "one-fat-word"]);
    expect(at95.map((c) => c.preTeachCount)).toEqual([0, 1]);

    const at98 = rankBooks([flat, oneFatWord], known, COVERAGE_FLUENT);
    expect(at98.map((c) => c.bookId)).toEqual(["one-fat-word", "flat-tail"]);
    expect(at98.map((c) => c.preTeachCount)).toEqual([1, 3]);
  });

  it("orders the two corpus books by pre-teach cost", () => {
    const base500 = base(500);
    const redBall = book("my-red-ball", { base1: 55, אדום: 3, התגלגל: 1 });
    const friends = book("my-friends", { base1: 44, חברים: 2, משחקים: 1, ביחד: 1, צוחקים: 1, מתחבאים: 1 });

    const ranked = rankBooks([friends, redBall], base500);

    expect(ranked.map((c) => c.bookId)).toEqual(["my-red-ball", "my-friends"]);
    expect(ranked.map((c) => c.preTeachCount)).toEqual([1, 3]);
  });

  it("handles an empty library and a learner who knows nothing", () => {
    expect(rankBooks([], new Set())).toEqual([]);
    expect(rankBooks([book("a", { x: 1, y: 1 })], new Set())[0].preTeachCount).toBe(2);
  });

  it("does not reorder the caller's array", () => {
    const books = [book("z", { known: 1, a: 99 }), book("a", { known: 20 })];
    const ids = books.map((b) => b.bookId);

    rankBooks(books, new Set(["known"]));

    expect(books.map((b) => b.bookId)).toEqual(ids);
  });
});

/**
 * Gap 14: the shelf ranks the whole library and renders a few dozen cards, so
 * it asks for the figures without the pre-teach word list. These are the tests
 * that make that safe — every one of them says "the same as coverageOf",
 * because the moment the two disagree a learner is sorted onto the wrong shelf.
 */
describe("readinessOf — coverageOf without the word list", () => {
  /** Everything Coverage says except which words are missing. */
  function figures(cover: ReturnType<typeof coverageOf>) {
    return {
      bookId: cover.bookId,
      tokens: cover.tokens,
      target: cover.target,
      ratio: cover.ratio,
      preTeachCount: cover.preTeachCount,
    };
  }

  const shapes: Array<[string, BookVocab, Set<Lemma>]> = [
    ["a learner who knows nothing", book("none", { a: 3, b: 2, c: 1 }), new Set()],
    ["a learner who knows every word", book("all", { a: 3, b: 2 }), new Set(["a", "b"])],
    ["one unknown word in ten", book("nine-of-ten", { common: 9, rare: 1 }), new Set(["common"])],
    ["a long tail of singletons", book("tail", { base1: 40, x: 1, y: 1, z: 1, w: 1 }), base(1)],
    ["ties on in-book frequency", book("ties", { base1: 20, p: 2, q: 2, r: 2 }), base(1)],
    // The no-divide-by-zero branch: a vocab-build bug, reported as covered.
    ["a book with no running words", { bookId: "empty", tokens: 0, lemmas: {} }, new Set()],
    ["a zero-token book that still lists lemmas", { bookId: "odd", tokens: 0, lemmas: { a: 1 } }, new Set()],
    // tokens deliberately disagreeing with the lemma counts, as the two can.
    ["more tokens than the lemma counts explain", book("short-counts", { base1: 5 }, 100), base(1)],
  ];

  for (const [name, vocab, known] of shapes) {
    it(`agrees with coverageOf: ${name}`, () => {
      expect(figures(readinessOf(vocab, known) as ReturnType<typeof coverageOf>)).toEqual(
        figures(coverageOf(vocab, known)),
      );
    });
  }

  it("agrees at every target, including the boundary cases EPSILON exists for", () => {
    const vocab = book("twenty", { base1: 19, odd: 1 });
    for (const target of [0, 0.5, COVERAGE_MIN, COVERAGE_FLUENT, 1, Number.NaN, -1, 2]) {
      const cover = coverageOf(vocab, base(1), target);
      const readiness = readinessOf(vocab, base(1), target);
      expect(readiness.preTeachCount).toBe(cover.preTeachCount);
      expect(readiness.ratio).toBe(cover.ratio);
      expect(readiness.target).toBe(cover.target);
    }
  });

  it("counts the same pre-teach when equal-frequency words could be taught in any order", () => {
    // Three unknown words of 2 running words each: whichever two are taught
    // first, the sum is the same, which is why sorting bare counts is enough.
    const vocab = book("ties", { base1: 14, p: 2, q: 2, r: 2 });
    expect(readinessOf(vocab, base(1)).preTeachCount).toBe(coverageOf(vocab, base(1)).preTeachCount);
  });

  it("does not carry an `unknown` field at all", () => {
    expect("unknown" in readinessOf(book("b", { a: 1 }), new Set())).toBe(false);
  });
});

describe("rankReadiness", () => {
  const library = [
    book("my-friends", { base1: 44, חברים: 2, משחקים: 1, ביחד: 1, צוחקים: 1, מתחבאים: 1 }),
    book("my-red-ball", { base1: 55, אדום: 3, התגלגל: 1 }),
    book("all-known", { base1: 10 }),
    book("also-all-known", { base1: 10 }),
    { bookId: "empty", tokens: 0, lemmas: {} } satisfies BookVocab,
  ];

  it("returns exactly the order rankBooks returns", () => {
    const known = base(500);
    expect(rankReadiness(library, known).map((r) => r.bookId)).toEqual(
      rankBooks([...library], known).map((c) => c.bookId),
    );
  });

  it("returns exactly the figures rankBooks returns", () => {
    const known = base(500);
    const ranked = rankReadiness(library, known);
    const reference = rankBooks([...library], known);

    expect(ranked.map((r) => r.preTeachCount)).toEqual(reference.map((c) => c.preTeachCount));
    expect(ranked.map((r) => r.ratio)).toEqual(reference.map((c) => c.ratio));
    expect(ranked.map((r) => r.tokens)).toEqual(reference.map((c) => c.tokens));
  });

  it("breaks a tie on the shorter book and then on the book id", () => {
    // Same pre-teach (0) and same length: the id decides, so a re-render of
    // the same library puts the same card in the same place.
    const ranked = rankReadiness(library, base(500));
    const allKnown = ranked.filter((r) => r.preTeachCount === 0).map((r) => r.bookId);
    expect(allKnown).toEqual(["empty", "all-known", "also-all-known"]);
  });

  it("does not reorder the caller's array", () => {
    const ids = library.map((b) => b.bookId);
    rankReadiness(library, base(500));
    expect(library.map((b) => b.bookId)).toEqual(ids);
  });

  it("handles an empty library", () => {
    expect(rankReadiness([], new Set())).toEqual([]);
  });
});
