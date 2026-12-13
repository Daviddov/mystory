import { describe, expect, it } from "vitest";

import { DEFAULT_CORE_MIN_BOOKS, buildGroups, headComposition } from "./build";
import type { CorpusIndex } from "./build";
import { FUNCTION_WORDS, isFunctionWord } from "./function-words";
import { AR_SEEDS } from "./seeds/ar";
import { EN_SEEDS } from "./seeds/en";
import { HE_SEEDS } from "./seeds/he";
import type { SeedSet } from "./seeds/set";
import { SEEDS } from "./seeds";
import { STAGE_SIZE, THEMES, stages } from "./themes";

/**
 * Everything here is pure: the corpus is a hand-written map, so each rule of
 * the builder is pinned on its own and none of this needs the 500-book corpus
 * or `npm run groups:build`. The artifacts in ./data are checked by
 * data.test.ts, which skips itself when they have not been built.
 */

/** A tiny corpus. `word: [count, bookCount]`; books are named b0, b1, ... */
function corpusOf(entries: Record<string, [number, number]>): CorpusIndex {
  const map = new Map<string, { count: number; books: Set<string> }>();
  for (const [word, [count, bookCount]] of Object.entries(entries)) {
    const books = new Set<string>();
    for (let i = 0; i < bookCount; i++) books.add(`b${i}`);
    map.set(word, { count, books });
  }
  return map;
}

function seedSet(words: SeedSet["words"], exclude?: readonly string[]): SeedSet {
  return { nativeNames: {}, words, exclude };
}

describe("admission", () => {
  it("drops a seed the corpus does not contain, and says so", () => {
    const report = buildGroups({
      language: "he",
      corpus: corpusOf({ "כלב": [10, 5] }),
      seeds: seedSet({ animals: ["כלב", "היפופוטם"] }),
    });
    const animals = report.groups.find((group) => group.id === "animals");
    expect(animals?.words.map((word) => word.word)).toEqual(["כלב"]);
    expect(report.dropped).toEqual([
      { theme: "animals", word: "היפופוטם", reason: "absent" },
    ]);
  });

  it("counts a word's prefixed spellings towards it, and records them", () => {
    // The Arabic case this exists for: the corpus writes الماء, never ماء.
    const report = buildGroups({
      language: "ar",
      corpus: corpusOf({ "الماء": [98, 38], "وبالماء": [2, 2] }),
      seeds: seedSet({ food: ["ماء"] }),
    });
    const water = report.groups.find((group) => group.id === "food")?.words[0];
    expect(water?.word).toBe("ماء");
    expect(water?.count).toBe(100);
    expect(water?.bookCount).toBe(38);
    expect(water?.forms).toEqual(["ماء", "الماء", "وبالماء"]);
  });

  it("will not hand one seed's spelling to another word", () => {
    // Without this, לב ("heart") swallows כלב ("dog") and the dog is lost.
    const report = buildGroups({
      language: "he",
      corpus: corpusOf({ "לב": [100, 50], "כלב": [80, 40] }),
      seeds: seedSet({ body: ["לב"], animals: ["כלב"] }),
    });
    const heart = report.groups.find((group) => group.id === "body")?.words[0];
    const dog = report.groups.find((group) => group.id === "animals")?.words[0];
    expect(heart?.count).toBe(100);
    expect(heart?.forms).toEqual(["לב"]);
    expect(dog?.count).toBe(80);
    expect(report.dropped).toEqual([]);
  });

  it("refuses a function word even when a seed list asks for it", () => {
    const report = buildGroups({
      language: "he",
      corpus: corpusOf({ "את": [3052, 478] }),
      seeds: seedSet({ pronouns: ["את"] }),
    });
    expect(report.dropped).toEqual([
      { theme: "pronouns", word: "את", reason: "function-word" },
    ]);
  });

  it("refuses an excluded name from a seed list as well as from core", () => {
    const report = buildGroups({
      language: "he",
      corpus: corpusOf({ "משה": [139, 31] }),
      seeds: seedSet({ family: ["משה"] }, ["משה"]),
    });
    expect(report.dropped[0]?.reason).toBe("excluded");
    expect(report.groups.find((group) => group.id === "core")?.words).toEqual([]);
  });

  it("keeps one-letter English words and drops one-letter Hebrew ones", () => {
    // "I" is the pronoun a first sentence needs most; ה and ג are artifacts of
    // the Hebrew tokenizer, not words.
    const english = buildGroups({
      language: "en",
      corpus: corpusOf({ i: [1500, 200] }),
      seeds: seedSet({ pronouns: ["i"] }),
    });
    expect(english.groups.find((group) => group.id === "pronouns")?.words[0]?.word).toBe("i");

    const hebrew = buildGroups({
      language: "he",
      corpus: corpusOf({ "ג": [207, 42] }),
      seeds: seedSet({ objects: ["ג"] }),
    });
    expect(hebrew.dropped[0]?.reason).toBe("too-short");
  });
});

describe("one word, one group", () => {
  it("gives a word to the earliest theme that claims it, and reports the loser", () => {
    const report = buildGroups({
      language: "he",
      // פה is "mouth" and "here". body comes before place in the order.
      corpus: corpusOf({ "פה": [153, 95] }),
      seeds: seedSet({ body: ["פה"], place: ["פה"] }),
    });
    expect(report.groups.find((group) => group.id === "body")?.words).toHaveLength(1);
    expect(report.groups.find((group) => group.id === "place")?.words).toHaveLength(0);
    expect(report.dropped).toEqual([
      { theme: "place", word: "פה", reason: "duplicate", heldBy: "body" },
    ]);
  });
});

describe("ordering", () => {
  it("numbers a group by its place in the catalogue, not by how many were built", () => {
    // A theme with no seeds gets no group, and the numbers of the rest do not
    // shift to close the gap: `order` is the theme's rank, so it stays stable
    // as seed lists grow.
    const report = buildGroups({
      language: "he",
      corpus: corpusOf({ "אני": [1277, 337] }),
      seeds: seedSet({ pronouns: ["אני"] }),
    });
    expect(report.groups.map((group) => group.id)).toEqual(["pronouns", "core"]);
    expect(report.groups.map((group) => group.order)).toEqual([1, THEMES.length]);
    const orders = report.groups.map((group) => group.order);
    expect(orders).toEqual([...orders].sort((a, b) => a - b));
  });

  it("orders words inside a group by corpus frequency, not by seed order", () => {
    const report = buildGroups({
      language: "he",
      corpus: corpusOf({ "חתול": [200, 90], "כלב": [100, 60], "אריה": [300, 40] }),
      seeds: seedSet({ animals: ["כלב", "חתול", "אריה"] }),
    });
    expect(report.groups.find((group) => group.id === "animals")?.words.map((w) => w.word)).toEqual(
      ["אריה", "חתול", "כלב"],
    );
  });

  it("breaks frequency ties on the spelling, so a rebuild is byte-stable", () => {
    const report = buildGroups({
      language: "en",
      corpus: corpusOf({ cat: [10, 5], dog: [10, 5], bird: [10, 5] }),
      seeds: seedSet({ animals: ["dog", "cat", "bird"] }),
    });
    expect(report.groups.find((group) => group.id === "animals")?.words.map((w) => w.word)).toEqual(
      ["bird", "cat", "dog"],
    );
  });

  it("marks curated groups curated and the frequency group frequency", () => {
    const report = buildGroups({
      language: "en",
      corpus: corpusOf({ dog: [10, 9] }),
      seeds: seedSet({ animals: ["dog"] }),
    });
    const methods = new Map(report.groups.map((group) => [group.id, group.method]));
    expect(methods.get("animals")).toBe("curated");
    expect(methods.get("core")).toBe("frequency");
  });
});

describe("the core group", () => {
  const corpus = corpusOf({
    dog: [100, 20], // taught in animals
    bread: [90, 15], // nothing claims it
    the: [5000, 220], // function word
    rare: [80, 2], // too few books
  });

  it("takes the commonest words nobody has claimed", () => {
    const report = buildGroups({
      language: "en",
      corpus,
      seeds: seedSet({ animals: ["dog"] }),
    });
    expect(report.groups.find((group) => group.id === "core")?.words.map((w) => w.word)).toEqual([
      "bread",
    ]);
  });

  it("will not teach a word confined to fewer than the minimum books", () => {
    const report = buildGroups({
      language: "en",
      corpus,
      seeds: seedSet({}),
      coreMinBooks: 1,
    });
    const words = report.groups.find((group) => group.id === "core")?.words.map((w) => w.word);
    expect(words).toContain("rare");
    expect(DEFAULT_CORE_MIN_BOOKS).toBeGreaterThan(2);
  });

  it("obeys its size cap", () => {
    const big: Record<string, [number, number]> = {};
    for (let i = 0; i < 50; i++) big[`word${i}`] = [100 - i, 10];
    const report = buildGroups({
      language: "en",
      corpus: corpusOf(big),
      seeds: seedSet({}),
      coreSize: 7,
    });
    expect(report.groups.find((group) => group.id === "core")?.words).toHaveLength(7);
  });

  it("drops a form that is one particle away from a taught word", () => {
    // השמיים adds nothing once שמיים is taught; ואת adds nothing to את.
    const report = buildGroups({
      language: "he",
      corpus: corpusOf({
        "שמיים": [100, 50],
        "השמיים": [69, 46],
        "ואת": [106, 72],
        "חייך": [133, 75],
      }),
      seeds: seedSet({ nature: ["שמיים"] }),
    });
    expect(report.groups.find((group) => group.id === "core")?.words.map((w) => w.word)).toEqual([
      "חייך",
    ]);
  });

  it("keeps the bare form and drops the particle-ful one when both are new", () => {
    const report = buildGroups({
      language: "he",
      corpus: corpusOf({ "פתאום": [100, 84], "ופתאום": [71, 63] }),
      seeds: seedSet({}),
    });
    expect(report.groups.find((group) => group.id === "core")?.words.map((w) => w.word)).toEqual([
      "פתאום",
    ]);
  });
});

describe("normalization is recorded, not hidden", () => {
  it("keeps the learner's spelling and the coverage key apart", () => {
    // The real case: normalize() turns לחם (bread) into חם (hot).
    const report = buildGroups({
      language: "he",
      corpus: corpusOf({ "לחם": [50, 30] }),
      seeds: seedSet({ food: ["לחם"] }),
      normalize: (word) => (word === "לחם" ? "חם" : word),
    });
    const bread = report.groups.find((group) => group.id === "food")?.words[0];
    expect(bread).toMatchObject({ word: "לחם", lemma: "חם", lemmaDiffers: true });
    expect(report.mangled).toEqual([{ word: "לחם", lemma: "חם" }]);
  });

  it("sets no flag where the lemma is the word", () => {
    const report = buildGroups({
      language: "he",
      corpus: corpusOf({ "חתול": [50, 30] }),
      seeds: seedSet({ animals: ["חתול"] }),
    });
    const cat = report.groups.find((group) => group.id === "animals")?.words[0];
    expect(cat?.lemma).toBe("חתול");
    expect(cat?.lemmaDiffers).toBeUndefined();
  });
});

describe("headComposition", () => {
  it("splits a frequency head into glue, grammar, picturable and other", () => {
    const report = buildGroups({
      language: "he",
      corpus: corpusOf({ "אמא": [470, 159], "אני": [1277, 337], "אמר": [705, 238] }),
      seeds: seedSet({ pronouns: ["אני"], family: ["אמא"], "core-verbs": ["אמר"] }),
    });
    const composition = headComposition(
      "he",
      ["את", "של", "אני", "אמא", "אמר"],
      5,
      report.groups,
    );
    expect(composition).toEqual({
      head: 5,
      functionWords: 2,
      grammarTaught: 1,
      concrete: 1,
      other: 1,
    });
  });

  it("does not run off the end of a short ranking", () => {
    expect(headComposition("en", ["the"], 100, []).head).toBe(1);
  });
});

describe("the seed lists themselves", () => {
  const sets: [string, SeedSet][] = [
    ["he", HE_SEEDS],
    ["ar", AR_SEEDS],
    ["en", EN_SEEDS],
  ];

  it("has one for every language the engine indexes", () => {
    expect(Object.keys(SEEDS).sort()).toEqual(["ar", "en", "he"]);
  });

  it.each(sets)("%s names every theme it has words for", (_code, seeds) => {
    for (const id of Object.keys(seeds.words)) {
      expect(seeds.nativeNames).toHaveProperty(id);
    }
  });

  it.each(sets)("%s uses only theme ids from the catalogue", (_code, seeds) => {
    const known = new Set(THEMES.map((theme) => theme.id));
    for (const id of Object.keys(seeds.words)) expect(known).toContain(id);
  });

  it.each(sets)("%s repeats no word inside one theme", (_code, seeds) => {
    for (const [id, list] of Object.entries(seeds.words)) {
      const words = list ?? [];
      expect(new Set(words).size, `${id} has a repeat`).toBe(words.length);
    }
  });

  it.each(sets)("%s has no seed with a space or a mark in it", (_code, seeds) => {
    for (const list of Object.values(seeds.words)) {
      for (const word of list ?? []) {
        expect(word).not.toMatch(/\s/);
        // The corpus is keyed with nikud and tashkil stripped.
        expect(word).not.toMatch(/[֑-ׇً-ْٰـ]/);
      }
    }
  });

  it.each(sets)("%s does not curate a word it also calls glue", (code, seeds) => {
    const language = code as "he" | "ar" | "en";
    const clashes: string[] = [];
    for (const list of Object.values(seeds.words)) {
      for (const word of list ?? []) if (isFunctionWord(language, word)) clashes.push(word);
    }
    // One left on purpose in Hebrew: שום is "garlic" and "any", אף is "nose"
    // and "not even". Both are far commoner as the particle, so the particle
    // wins and the noun is not taught. Everything else must be clean.
    expect(clashes.sort()).toEqual(language === "he" ? ["אף", "שום"] : []);
  });
});

describe("the function-word lists", () => {
  it("is sorted and deduplicated for every language", () => {
    for (const [code, words] of Object.entries(FUNCTION_WORDS)) {
      expect([...words], code).toEqual([...new Set(words)].sort());
    }
  });

  it("holds the words the premise of this module names", () => {
    for (const word of ["את", "של", "לו", "לה"]) expect(isFunctionWord("he", word)).toBe(true);
    for (const word of ["في", "من", "أن"]) expect(isFunctionWord("ar", word)).toBe(true);
    for (const word of ["the", "and", "a", "to"]) expect(isFunctionWord("en", word)).toBe(true);
  });

  it("leaves out what the groups teach instead", () => {
    // Pronouns, question words, picturable prepositions and yes.
    for (const word of ["אני", "איפה", "על", "כן"]) expect(isFunctionWord("he", word)).toBe(false);
    for (const word of ["أنا", "كيف", "تحت", "نعم"]) expect(isFunctionWord("ar", word)).toBe(false);
    for (const word of ["i", "where", "under", "yes"]) expect(isFunctionWord("en", word)).toBe(false);
  });

  it("compares English without case and Hebrew as written", () => {
    expect(isFunctionWord("en", "The")).toBe(true);
    expect(isFunctionWord("en", "AND")).toBe(true);
    expect(isFunctionWord("he", "את")).toBe(true);
  });
});

describe("stages", () => {
  it("chunks an ordered list and keeps the order", () => {
    expect(stages([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it("returns nothing for nothing", () => {
    expect(stages([], 8)).toEqual([]);
  });

  it("defaults to the documented stage size", () => {
    expect(STAGE_SIZE).toBe(8);
    expect(stages(Array.from({ length: 17 }, (_, i) => i)).map((s) => s.length)).toEqual([8, 8, 1]);
  });

  it("refuses a nonsensical size rather than looping forever", () => {
    expect(() => stages([1, 2], 0)).toThrow(/at least 1/);
  });
});

describe("the theme catalogue", () => {
  it("has unique ids", () => {
    const ids = THEMES.map((theme) => theme.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("teaches pronouns and verbs before colours and numbers, and core last", () => {
    const at = (id: string) => THEMES.findIndex((theme) => theme.id === id);
    expect(at("pronouns")).toBeLessThan(at("core-verbs"));
    expect(at("core-verbs")).toBeLessThan(at("colours"));
    expect(at("family")).toBeLessThan(at("numbers"));
    expect(at("core")).toBe(THEMES.length - 1);
  });

  it("explains every theme", () => {
    for (const theme of THEMES) {
      expect(theme.why.length, theme.id).toBeGreaterThan(20);
      expect(theme.name.length, theme.id).toBeGreaterThan(2);
    }
  });

  it("marks only picturable themes concrete, and core is not one", () => {
    const concrete = THEMES.filter((theme) => theme.concrete).map((theme) => theme.id);
    expect(concrete).toContain("animals");
    expect(concrete).toContain("body");
    expect(concrete).not.toContain("core");
    expect(concrete).not.toContain("core-verbs");
  });
});
